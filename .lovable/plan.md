## Root causes

### 1. Student "search classroom" returns nothing
- The `classroom_search` view is defined `WITH (security_invoker=on)`, so queries run with the caller's `authenticated` role permissions against the underlying `courses` and `profiles` tables.
- `public.courses` has **no SELECT policy for the `authenticated` role on other teachers' published courses** — only `anon` can read published rows; `authenticated` can only read rows where `teacher_id = auth.uid()`. So when a signed-in student searches, PostgREST filters every row out → empty result, no error surfaced.
- Additionally, the `classroom_search` view has **no GRANTs at all** in the current DB (`role_table_grants` returns 0 rows), so even fixing the policy would still block access.

### 2. Teacher "create classroom" navigates to `/teacher/courses/undefined`
- `createCourse` runs `.insert({...}).select("id, slug").single()`. The row inserts fine (confirmed — "bye", "hello", etc. exist in DB), but the returning SELECT is gated by the same table's SELECT policy. In edge cases (e.g. Postgres executes the RETURNING check before the row is visible to the SELECT policy, or supabase-js turns a 0-row RETURNING into `data: null` without an error), `row` becomes `null`, `{ ...row, join_code }` becomes `{ join_code }`, and `c.id` is `undefined` — hence the `/undefined` URL.
- Making createCourse robust to a null returning row eliminates the class of bug regardless of which corner-case triggers it.

## Fix plan

### A. Migration (single migration, in the required order)

1. Add a SELECT policy on `public.courses` so any signed-in user can read **published** courses (needed by search view, catalog, etc.):
   ```sql
   CREATE POLICY "Authenticated reads published courses"
     ON public.courses FOR SELECT TO authenticated
     USING (is_published = true);
   ```
2. Grant Data-API SELECT on the `classroom_search` view (also re-grant `service_role`):
   ```sql
   GRANT SELECT ON public.classroom_search TO authenticated;
   GRANT SELECT ON public.classroom_search TO anon;
   GRANT ALL    ON public.classroom_search TO service_role;
   ```

### B. `src/lib/courses.functions.ts` — harden `createCourse`

- After a successful insert, if the returning row is missing an `id`, refetch via `supabaseAdmin` using `teacher_id + join_code` (unique enough because we just generated it) to guarantee we return a real UUID. Keep the current retry-on-join_code-collision behavior.
- Continue to `throw` a clear error if we still can't resolve an id, so the UI shows a real message instead of silently navigating to `/undefined`.

### C. Verification

- Run the search flow: sign in as a student, open Join classroom → type a teacher's name → results appear.
- Run the create flow: sign in as a teacher, click "+ New classroom" → after submit, URL becomes `/teacher/courses/<uuid>` (not `/undefined`) and the classroom detail page loads.
- Quick smoke via `supabase--read_query` post-migration to confirm the policy exists and grants are in place.

## Files touched

- `supabase/migrations/<new>.sql` (new)
- `src/lib/courses.functions.ts` (harden `createCourse` only)

No frontend UI changes, no auth changes, no schema shape changes.
