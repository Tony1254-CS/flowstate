## Problem
When a teacher opens a lesson from their own classroom, the app routes them to `/learn/lessons/$lessonId` — the student player. That page mounts the webcam, cognitive tracking, sample flushing, progress sync, and auto-pause-on-no-face logic. For the lesson owner this is useless and confusing (their face is being scored against their own video).

## Fix
Detect the teacher/owner context on the lesson page and render a **preview mode** instead of the student tracking experience.

### Changes in `src/routes/_authenticated/learn/lessons.$lessonId.tsx`
1. Read the current user's role via `useAuth()` and the lesson's course ownership (already fetched via `getLessonForStudentFromClient`; extend it or reuse existing course/teacher lookup to return `ownerId`, or add a light client check against `courses.teacher_id`).
2. Compute `isPreview = role === "teacher" && (course.teacher_id === userId)` (fallback: any teacher visiting `/learn/lessons/...` from teacher UI — treat all teachers as preview to be safe).
3. When `isPreview` is true:
   - Do NOT mount `WebcamModule`, cognitive session, sample buffer, `syncLessonProgressFromClient`, auto-pause-on-no-face, or the "Paused — we couldn't see you" notice.
   - Do NOT create a `study_sessions` row or write `attention_samples` / `lesson_progress`.
   - Render only: lesson title, description, video player (YouTube or uploaded) with normal Play/Pause controls, and a small "Teacher preview — no tracking" badge.
   - Hide the sensing side panel and session summary modal.
4. Keep the same route so existing teacher links (`/learn/lessons/$lessonId`) still work; no routing changes needed.

### Entry point audit
- Verify teacher course/live pages link to `/learn/lessons/$lessonId` (they do). The `_authenticated` gate already allows teachers to visit `/learn/lessons/...` as a preview exception — keep that.

## Out of scope
- No DB migrations, no RLS changes, no new routes.
- Student experience unchanged.

## Verification
- Manual: teacher opens a lesson from their classroom → sees video + controls, no webcam prompt, no sensing panel, no rows written to `attention_samples` for that user/lesson.
- Student flow on same lesson still tracks normally.
