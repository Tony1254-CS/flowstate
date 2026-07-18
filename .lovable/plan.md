## Goal

Make "+ New classroom" reliably create a course on both the Lovable preview and Vercel, and surface any real error clearly instead of failing silently.

## What I've verified so far

- The most recent user signed up on 2026-07-18 as `teacher` and does have a row in `user_roles` — so the account is set up correctly.
- The most recent successful course row is from 2026-07-16. No courses have been inserted since — so the failure is downstream of signup, at the actual create call.
- Schema is intact: `courses.slug` is UNIQUE, `courses.join_code` is UNIQUE and NOT NULL, RLS `Teacher writes own courses` requires both `teacher_id = auth.uid()` and `has_role(auth.uid(),'teacher')`.
- `createCourse` in `src/lib/courses.functions.ts` uses `supabaseAdmin` for the insert (bypasses RLS) after `assertRole(...)` on the user client.
- Playwright reproduction attempts against localhost hit unrelated selector timeouts on the auth page (couldn't get past sign-up); I need a scripted repro that matches the current auth UI (Sign-in default, "Create an account" toggle, Student/Teacher tiles by button text).

## Likely root causes to confirm (in order)

1. **`assertRole` failing on production** — silent because the error string reads "Teacher profile required.", which the UI shows as-is but the user's screenshot showed a rendering crash instead. Possible if the row exists but `context.supabase` (bearer-attached client) can't read `user_roles` due to a stale bearer.
2. **Vercel missing `SUPABASE_SERVICE_ROLE_KEY`** — `supabaseAdmin` proxy throws only when first used. This would surface as "Missing Supabase server environment variables" from the server fn.
3. **`slug` collision** — `slugify` appends a 5-char random suffix, so extremely unlikely, but not retried on collision (only join_code is retried). Would show as a UNIQUE-violation error from Postgres.
4. **Server-fn transport error on Vercel** — bearer middleware not attached, so `requireSupabaseAuth` returns 401 → client throws "Unauthorized". The current AuthGate would still keep the user in `/teacher`, but the create button surfaces the raw error.

## Plan

### Step 1 — Reproduce end-to-end locally with real logging

Write a Playwright script under `/tmp/browser/create-class/` that:
- goes to `/auth`, clicks "Create an account", selects the **Teacher** tile, submits email+password,
- waits for `/teacher`,
- opens the "+ New classroom" form and submits,
- intercepts the `_serverFn` POST response, prints status + body,
- screenshots the final state.

Use the correct selectors from `src/routes/auth.tsx` (buttons contain text "Teacher", "Create classroom", "New here? Create an account"). Capture `console.error` and `pageerror` and the full server-fn response body — the body is the truth about which of the four causes above is triggering.

### Step 2 — Fix the identified cause

Based on the response body observed in Step 1:

- If the body says "Teacher profile required." → replace `assertRole` in `createCourse` with a direct check against `user_roles` using `supabaseAdmin` after we've already confirmed `context.userId`, since we've already trusted the middleware to identify the user. Keep the role check but make it robust to bearer/RLS quirks by falling back to admin-scoped read when the invoker read returns zero rows.
- If the body says "Missing Supabase server environment variables" → the fix is a config note (Vercel env vars). Also add a clearer error message in `client.server.ts` that names which variable is missing, and short-circuit `createCourse` to a friendly "Server is not configured — contact admin." message.
- If the body is a Postgres unique-violation on `courses_slug_key` → widen the retry loop in `createCourse` to also handle `slug` collisions (regenerate slug on `23505` for either `slug` or `join_code`).
- If the body is 401 Unauthorized → verify `src/start.ts` still registers a bearer `functionMiddleware`; if it does not, restore `attachSupabaseAuth`. This has regressed before.

Whichever it is, also:
- Surface the real server error text in the teacher home create form (it already does; verify no `String(e)` masking).
- Prevent `nav({ to: "/teacher/courses/$courseId", params: { courseId: c.id } })` from ever running with a non-UUID `c.id` (already guarded — keep).

### Step 3 — Verify

- Re-run the Playwright script; expect the network response to be `200` with `{id, slug, join_code}`, URL to end up at `/teacher/courses/<uuid>`, and the detail page to render without the "subject undefined" crash.
- Run once more with a *second* signup to make sure two teachers can each create a classroom back-to-back without slug/join_code collisions.
- Query `SELECT id, teacher_id, created_at FROM courses ORDER BY created_at DESC LIMIT 3` and confirm the new rows appear.

### Step 4 — Cross-check adjacent flows the user has flagged repeatedly

Only touch these if Step 1 shows they are broken; do not preemptively rewrite:
- Student "join a classroom" search: hit `/learn`, submit a search that matches a published course, assert results render.
- Enrollment request → transaction id match → auto-approve path via `rematchPending`.

### Non-goals

- No schema/RLS changes unless Step 1's evidence points there.
- No touching webcam / attention sampling / dashboards.
- No changes to auth signup UX — it works per the latest smoke tests.

## Technical notes

- `createCourse` is at `src/lib/courses.functions.ts:53`. Insert uses `supabaseAdmin.from("courses").insert({...}).select("id,slug").maybeSingle()`.
- `assertRole` at `src/lib/course-utils.ts` queries `user_roles` via the invoker client and throws "Teacher profile required." on no row.
- `supabaseAdmin` is a lazy Proxy in `src/integrations/supabase/client.server.ts` — throws "Missing Supabase server environment variables" on first property access when `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` are not set on the deployment.
- Bearer attach lives in `src/start.ts` (referenced by the runtime docs); a regression there produces "Unauthorized" on every protected server fn.

Approve this plan and I'll run Step 1 immediately, then apply the narrowest matching fix from Step 2.
