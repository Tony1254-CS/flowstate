## Plan

1. **Fix the stuck classroom page**
   - Remove the server-function-first classroom load on the teacher course page and make it use the browser-session/RLS-safe `getTeacherCourseFromClient` path directly.
   - Add a visible timeout/error state with a “Back to classrooms” action so it never sits on `Loading…` forever.

2. **Make classroom creation/opening resilient**
   - Keep creation on the existing client-side course insert path.
   - After create, verify the returned course id is a valid UUID before navigating.
   - If navigation/opening fails, show the real backend error instead of silently loading.

3. **Audit Vercel-sensitive teacher/student flows**
   - Check and adjust the teacher course page for any remaining server actions that block core management features on Vercel: publish, lesson upload, students/access listing, payment transaction IDs.
   - Keep AI-only features allowed to fail gracefully if Vercel lacks optional server configuration; do not let them break classroom management.

4. **Add/strengthen automated smoke tests**
   - Update the Vercel Playwright smoke test to fail on a stuck `Loading…` state and on `/teacher/courses/undefined`.
   - Cover: teacher signup → classroom create → classroom opens → text lesson upload → transaction ID add → student signup → classroom search/join → teacher access list shows student.

5. **Verify before reporting done**
   - Run the targeted local smoke test against the preview.
   - Provide the exact command to run the same test against Vercel using `SMOKE_BASE_URL` after redeploy.