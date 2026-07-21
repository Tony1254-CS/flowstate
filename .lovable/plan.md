## Goal
Fix the Vercel deployment by making the core classroom system work without relying on server-only secrets that are available on the Lovable domain but missing on Vercel.

## What I verified
- The teacher UI still calls many authenticated server functions for core actions: publish/update classroom, add/delete lessons, payment methods, transaction IDs, students, overview, and insights.
- Several classroom/enrollment functions still import the admin backend client, which will fail on Vercel when that secret is not available.
- Classroom creation was moved partly to a browser/RLS path, but the rest of the teacher classroom page still has server-function dependencies that can make Vercel feel broken.
- Database policies already allow many teacher-owned actions, but enrollment auto-approval and transaction matching still need policy/RPC cleanup so they can work safely without admin access.

## Implementation plan

1. **Make classroom creation fully visible and debuggable**
   - Keep creation on the browser-session path.
   - Show the exact create error inside the teacher form instead of appearing to do nothing.
   - After successful creation, reload/open the new classroom using a browser-session fetch, not a server-only route.

2. **Replace Vercel-breaking teacher actions with browser-session/RLS helpers**
   - Add client-safe helpers for:
     - publish/unpublish classroom
     - edit classroom settings
     - regenerate/read teacher-only join code if still needed
     - add/delete text, YouTube, PDF, image, and uploaded-video lessons
     - delete lessons
     - list students
     - list/add/edit/delete payment methods
     - list/add/delete/import transaction IDs
   - Update the teacher classroom page and upload modal to use these helpers first.
   - Keep AI indexing/rewrite as optional background work so AI failures do not block lesson or classroom creation.

3. **Fix payment / transaction / enrollment flows without admin secrets**
   - Add database access rules so teachers can safely approve/enroll students for their own classrooms.
   - Add a safe backend database function for student transaction-ID submission that:
     - accepts only the current signed-in student
     - checks the selected classroom is published
     - matches the transaction ID without exposing the teacher’s full transaction-ID list
     - reserves the ID atomically
     - creates the enrollment when valid
     - records rejected/already-used/pending status correctly
   - Update the student join modal to call the Vercel-safe path.

4. **Make search work on Vercel**
   - Replace the current admin-backed classroom search with direct reads from the safe public classroom-search view.
   - Keep search results limited to safe fields only: classroom title, teacher name, subject, level, description/cover.
   - Do not expose join codes or raw transaction IDs.

5. **Harden teacher overview tabs**
   - Add client fallbacks for overview, students, access/payment, and insights tabs so server-function failure cannot blank the page.
   - Render partial data where possible instead of a full “Something went wrong” screen.

6. **Add Vercel-focused smoke tests**
   - Add Playwright smoke tests that can run against `SMOKE_BASE_URL` pointing at Vercel.
   - Cover:
     - teacher signup/login reaches teacher dashboard
     - teacher creates classroom and opens it
     - teacher adds a payment method
     - teacher adds a transaction ID
     - student searches for classroom
     - student submits matching transaction ID and joins
     - teacher sees the enrolled student
   - Add checks that `/onboarding` is not shown for accounts that already have a role.

7. **Verify after implementation**
   - Run local smoke checks.
   - Run the smoke test against the published Lovable domain.
   - Leave the test ready for the Vercel URL so the same flow can be checked there after deployment.