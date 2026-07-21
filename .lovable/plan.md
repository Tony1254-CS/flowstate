## Goal
Verify the full student journey on the Vercel deployment and fix anything broken along the way: login, searching classrooms, joining via transaction ID, opening a classroom, watching a lesson (video + text), and live attention sync to the teacher.

## Approach

### 1. Run the existing Vercel smoke test against production
Execute `tests/vercel-e2e-smoke.spec.ts` against `https://flowstate12.vercel.app` (via `SMOKE_BASE_URL`). This already covers:
- Teacher signup → classroom create → publish → lesson upload → transaction ID add
- Student signup → search → join with transaction ID → auto-enroll → teacher sees student

Capture failures with screenshots/trace to pinpoint exact break points.

### 2. Add a dedicated student-focused smoke test
New file `tests/vercel-student-smoke.spec.ts` covering surfaces the current suite skips:
- Login as an EXISTING student (not just signup) — hits the "remember role, skip onboarding" path
- Learner dashboard renders enrolled classrooms (no stuck "Loading…")
- Open an enrolled classroom → lesson list visible
- Open a text lesson → content renders, webcam privacy prompt appears
- Open a video lesson → video element mounts, plays, and pausing halts attention sampling
- Review tab loads without error
- Sign out returns to `/auth`

### 3. Manual Playwright investigation for anything the specs flag
For each failure: read the relevant route/component, check console + network in a scripted Playwright run against the live Vercel URL, and isolate whether it's:
- A missing server env var on Vercel (server fn 500s) → migrate that path to the client RLS helpers already used elsewhere (`client-classroom.ts`, `client-courses.ts`, `client-dashboards.ts`)
- An RLS/grant gap → migration
- A client bug (hydration, undefined guard, dynamic import) → targeted fix

### 4. Verify fixes
Re-run both smoke suites against Vercel until green. Report exact pass/fail list back.

## Technical notes
- Base URL override: `SMOKE_BASE_URL=https://flowstate12.vercel.app bunx playwright test tests/vercel-*.spec.ts`
- Student login path exercises `getMyRoleResilient` → `goToStoredRole` in `client-auth-role.ts`; if that's the failure surface we harden it the same way teacher flows were moved to client RLS.
- Attention sampling during video pause is already gated; the student smoke test will assert no samples flush while paused by watching network requests to the samples endpoint.
- No changes to teacher flows unless a shared helper is at fault.

## Out of scope
- Teacher-only features (already covered by the existing suite)
- New product features; this is verification + regression fixes only
