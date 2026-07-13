## Plan: stop blind fixes and verify the real failure

### Goal
Make a fresh **student** signup land on `/learn` and a fresh **teacher** signup land on `/teacher`, with **no onboarding page** and **no dashboard error boundary**.

### What I will do
1. **Reproduce the exact failure first**
   - Run the existing signup smoke test against the live preview flow.
   - Capture the final URL, visible page text, console errors, and screenshots for both student and teacher signup.
   - Confirm whether the failure is redirect, role assignment, onboarding logic, dashboard render crash, or backend permission/data shape.

2. **Inspect the actual failing code path**
   - Review the signup/auth callback flow.
   - Review role detection from signup metadata.
   - Review protected-route redirect logic.
   - Review `/learn` and `/teacher` dashboard render paths for fresh users.
   - Check backend role/profile creation assumptions and RLS only if the repro shows role or data visibility failure.

3. **Fix only the verified cause**
   - If users are sent to onboarding: remove/bypass that branch for role-selected signups and route directly by assigned role.
   - If role rows are missing: fix role creation/lookup so signup metadata immediately creates the correct role.
   - If dashboards crash for new users: normalize fresh-account dashboard data before render so empty data does not throw.
   - If production/runtime errors appear: remove the exact incompatible import or server/client boundary issue causing it.

4. **Add/repair smoke test coverage**
   - Ensure the Vercel/preview smoke test creates one student and one teacher.
   - Assert final route is `/learn` for student and `/teacher` for teacher.
   - Assert `/onboarding` never appears.
   - Assert no `Something went wrong` page appears.
   - Assert each dashboard shell renders visible role-appropriate content.

5. **Verify before claiming done**
   - Re-run the smoke test after the fix.
   - Use browser verification screenshots/logs to confirm the actual UI works.
   - Report the precise failing cause and the exact verification result.

### Files likely involved
- `src/routes/auth.tsx`
- `src/routes/_authenticated.tsx` or managed authenticated layout
- `src/routes/_authenticated/learn/index.tsx`
- `src/routes/_authenticated/teacher/index.tsx`
- `src/lib/client-auth-role.ts`
- `src/lib/client-dashboards.ts`
- existing smoke test files, if present
- backend migration only if role creation/RLS is proven to be the failure

### Acceptance criteria
- Fresh student signup never sees onboarding and lands on `/learn`.
- Fresh teacher signup never sees onboarding and lands on `/teacher`.
- Neither flow shows `Something went wrong`.
- Smoke test fails before the fix or reproduces the issue, then passes after the fix.
- I do not mark this solved without browser/test evidence.