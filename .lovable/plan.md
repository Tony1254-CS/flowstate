## Goal
Fix the Vercel-only student lesson access failure where video/YouTube lessons show “Lesson unavailable,” and add smoke-test coverage so this path is checked going forward.

## Confirmed current state
- The student lesson page `src/routes/_authenticated/learn/lessons.$lessonId.tsx` calls `getLessonForStudent` from `src/lib/courses.functions.ts`.
- `getLessonForStudent` is a protected server function.
- Existing RLS policies already allow authenticated enrolled students to read lessons and segments, and teachers to manage/read their own lesson rows.
- The existing Vercel smoke test only creates and opens a text lesson; it does not verify YouTube/video lesson access.

## Plan
1. Add a browser-authenticated lesson fetcher in `src/lib/client-classroom.ts`:
   - Read the lesson through the existing browser auth session and RLS.
   - Confirm the signed-in user is either enrolled in the lesson’s classroom or is the teacher owner previewing their own lesson.
   - Read the lesson segments through RLS.
   - Return the same shape currently expected by the lesson page.

2. Add a browser-authenticated media signed URL helper in `src/lib/client-classroom.ts`:
   - Use the existing browser storage client and current auth session.
   - Keep the storage RLS policy as the access control.
   - Use it for uploaded videos, PDFs, and image previews on the lesson page.

3. Update `src/routes/_authenticated/learn/lessons.$lessonId.tsx`:
   - Replace `getLessonForStudent` with the new client fetcher.
   - Replace `getMediaSignedUrl` usages with the new client signed URL helper.
   - Keep attention tracking, video pause gating, and sample flushing unchanged.

4. Fix teacher lesson preview routing:
   - The teacher “Preview” link currently goes to the student lesson route.
   - Since the auth gate redirects teachers away from `/learn`, update the gate to allow `/learn/lessons/:lessonId` as a teacher-owned preview path, or adjust preview navigation so teachers can actually open their own lesson preview.

5. Extend `tests/vercel-e2e-smoke.spec.ts`:
   - Create a YouTube lesson in addition to the text lesson.
   - After student enrollment, open the classroom lesson list and open the YouTube lesson.
   - Assert the lesson page shows the lesson title and does not show “Lesson unavailable” or the fatal error screen.

6. Verify locally against the preview after implementation:
   - Run the targeted smoke test flow where possible.
   - Report whether Vercel is verified immediately or whether it needs redeploy before the Vercel test can pass.

## Out of scope
- No unrelated security finding changes.
- No redesign of the lesson UI.
- No changes to attention detection thresholds unless a test directly shows this lesson-access fix broke tracking.