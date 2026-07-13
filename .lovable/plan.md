## What is actually broken

The screenshots show the role redirect is working now:

- Student reaches `/learn`
- Teacher reaches `/teacher`
- The authenticated navbar renders with the correct role tab

So the remaining bug is **not onboarding**. The bug is that the dashboard body crashes after the protected layout renders.

I also checked published server logs and found a production server error:

```text
ReferenceError: require is not defined
```

That means one of the server-side/dashboard paths is pulling code that is not compatible with the Vercel/TanStack runtime, and the current UI hides the actual crash behind the generic “Something went wrong” screen.

## Plan to fix it

1. **Stop dashboard body crashes for fresh accounts**
   - Harden both dashboard pages:
     - `src/routes/_authenticated/learn/index.tsx`
     - `src/routes/_authenticated/teacher/index.tsx`
   - Normalize dashboard data before rendering so missing arrays/objects become safe defaults.
   - A brand-new student/teacher with no courses, lessons, sessions, or analytics must show an empty dashboard state, not crash.

2. **Make resilient dashboard loaders truly resilient**
   - Update `src/lib/client-dashboards.ts` so every dashboard query checks errors safely and returns a complete fallback shape.
   - If analytics tables/views like `segment_attention_stats`, `study_sessions`, `attention_samples`, `lesson_progress`, `achievements`, or `review_items` are unavailable/denied/empty for a new user, the dashboard still renders with zeros and empty lists.

3. **Fix the production `require is not defined` source**
   - Search the codebase for CommonJS `require(...)` or dependencies imported in dashboard/server-function paths that compile to `require`.
   - Replace with ESM-compatible imports or move browser-only/runtime-incompatible code out of server execution.
   - Keep `createServerFn` modules client-safe and server-runtime-safe.

4. **Expose useful production errors temporarily/safely**
   - Update `src/router.tsx` so the error boundary displays the actual `error.message` in production.
   - This prevents wasting time on hidden generic errors if Vercel still has an environment/runtime issue.

5. **Run the Vercel-style smoke test again**
   - Extend the smoke test so it checks not just redirect URL, but also verifies:
     - no `Something went wrong`
     - no `/onboarding`
     - student dashboard content appears on `/learn`
     - teacher dashboard content appears on `/teacher`

## Files likely touched

- `src/routes/_authenticated/learn/index.tsx`
- `src/routes/_authenticated/teacher/index.tsx`
- `src/lib/client-dashboards.ts`
- `src/router.tsx`
- Potentially one server-function/import file if it contains the `require is not defined` source

## Expected result

After signup:

- Student goes directly to `/learn` and sees the learner dashboard empty state.
- Teacher goes directly to `/teacher` and sees the teacher dashboard empty state plus “New classroom”.
- No onboarding page appears.
- No generic crash page appears.
