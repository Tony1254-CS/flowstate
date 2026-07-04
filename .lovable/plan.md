## Goal
Make the core FlowState loop reliable:

1. When a student plays any video, the camera sensing engine runs at the same time.
2. The app automatically maps each cognitive sample to the exact video window being watched.
3. Confused / overloaded / stressed moments are stored and rolled into student reports, class heatmaps, live teacher cards, and per-student drilldowns.
4. Students can no longer join a classroom just by sharing a join code. They must request access and prove payment with a transaction ID that the teacher has approved.

## What I found
- The lesson page has a camera component, video segment syncing, sample buffering, and teacher report code already, but the sensing loop is too easy to leave inactive because the camera defaults off and reports only form after samples are written.
- The stable cognitive state currently waits 12 seconds before changing, which makes attention drops feel delayed and can hide short confused/overloaded periods during video playback.
- Student enrollment is currently immediate through `joinByCode` / `enrollInCourse`, so anyone with a shared code or link can join.
- Teacher reports read `attention_samples`, `study_sessions`, `lesson_progress`, and aggregate hotspot data, so fixing sample capture + enrollment security will feed the teacher dashboard naturally.

## Plan

### 1. Make video sensing start and stay synchronized
- On the lesson player, treat video playback as the driver for sensing.
- Add playback state for YouTube and uploaded videos: playing, paused, ended, current time.
- When video starts, automatically prompt/start camera sensing if it is not already active.
- Only write attention samples while:
  - a study session exists,
  - a video segment is known,
  - the video is playing,
  - sensing is not paused,
  - and either real camera or demo sensing is producing state.
- Keep segment detection automatic:
  - YouTube: poll `getCurrentTime()` and map to `segments.start_sec/end_sec`.
  - Uploaded video: use `onTimeUpdate` and map to the same segment window.
- Add clear in-player status indicators: camera ready/searching face, current synced segment, samples captured, last flush, and report readiness.

### 2. Make the cognitive engine responsive enough for real reports
- Reduce the lesson-page stable-state dwell time from the current long delay to a shorter video/reporting dwell so confused/overloaded/stressed moments are captured quickly but not jittery.
- Keep UI smoothing separate from database sampling if needed: raw state can feed reports faster while UI labels remain stable.
- Improve the webcam module behavior:
  - surface “face found / searching / permission blocked” clearly,
  - record a no-face/low-confidence condition instead of silently looking broken,
  - keep inference running while the video plays unless the user explicitly pauses sensing.

### 3. Guarantee attention samples are saved before session reports are generated
- Before ending a session, flush any remaining local attention samples.
- Make `endStudySession` compute reports only after pending samples are saved.
- Strengthen rollups:
  - per-session focus rate,
  - per-segment state distribution,
  - trouble percentage = confused + overloaded + stressed,
  - hardest watched windows,
  - watched coverage based on actual synced segments.
- Include stressed samples in “hard segment” review/report logic, not only confused/overloaded.

### 4. Add teacher-facing heatmap/report views for the main feature
- In teacher classroom overview, add a “Video attention heatmap” section that shows each lesson’s time windows with color intensity by trouble percentage.
- In live classroom, show:
  - current video timestamp/window,
  - current cognitive state,
  - face/camera freshness if available from recent samples,
  - last sample time.
- In student drilldown, expand the automatic report with:
  - per-session heatmap rows,
  - focus/confused/overloaded/stressed split per video window,
  - sample count and watched time per window,
  - “needs help here” ranking.

### 5. Replace public join codes with request + transaction matching
- Add backend tables for enrollment requests and teacher-approved transaction IDs.
- Teacher flow:
  - a new tab in the classroom, e.g. “Payments / Requests”.
  - teacher enters allowed transaction IDs for a classroom.
  - teacher sees pending student requests and their submitted transaction IDs.
- Student flow:
  - instead of joining by code, student searches classroom/teacher username.
  - student opens the classroom result and submits a join request with transaction ID.
  - if the transaction ID matches an unused teacher-entered ID for that course, the student is automatically enrolled.
  - if it does not match, the request stays pending/rejected with a clear message.
- Prevent code sharing abuse:
  - hide/remove the “copy join code/link” join path from teacher UI.
  - disable immediate `joinByCode` and direct `enrollInCourse` for students.
  - keep access to lessons restricted to approved enrollments.

### 6. Database/security changes
- Create `course_transaction_ids`:
  - course, teacher, transaction ID hash/plain normalized ID, status/used_by/used_at.
  - teacher can manage only their own course transaction IDs.
  - students cannot read the teacher’s full list.
- Create `enrollment_requests`:
  - course, student, transaction ID submitted, status, matched transaction, timestamps.
  - student can create/read their own requests.
  - teacher can read/manage requests for their own courses.
- Add secure server functions:
  - search classrooms by teacher/display name/course title.
  - submit join request with transaction ID.
  - teacher add/remove transaction IDs.
  - teacher list pending/approved requests.
  - matching function that enrolls the student only when transaction ID matches the teacher’s stored ID for that course.
- Keep RLS enabled and add explicit database grants for every new public table.

### 7. Frontend changes
- Student dashboard:
  - replace join-code form with classroom search and transaction-ID request form.
  - show request status: pending, approved/joined, rejected, already used.
- Teacher classroom:
  - remove/share less reliance on join code.
  - add payment/requests tab for transaction IDs and join requests.
- Lesson player:
  - make the camera/sync panel impossible to miss during video playback.
  - show if reports are not being generated because camera permission is blocked or no face is detected.

### 8. Validation
- Use browser testing to verify:
  - video playback changes current segment automatically,
  - camera/demo state creates samples while video plays,
  - ending session generates summary and teacher-visible report data,
  - teacher live view updates from recent samples,
  - classroom heatmap appears after samples exist,
  - a student cannot join via copied code/link,
  - a student can join only when their transaction ID matches a teacher-entered ID.

## Technical files likely to change
- `src/routes/_authenticated/learn/lessons.$lessonId.tsx`
- `src/components/WebcamModule.tsx`
- `src/lib/cognitive-store.ts`
- `src/lib/use-stable-state.ts`
- `src/lib/samples.functions.ts`
- `src/lib/teacher.functions.ts`
- `src/lib/courses.functions.ts`
- `src/lib/learner.functions.ts`
- `src/routes/_authenticated/learn/index.tsx`
- `src/routes/_authenticated/teacher/courses.$courseId.tsx`
- `src/routes/_authenticated/teacher/live.$courseId.tsx`
- `src/routes/_authenticated/teacher/students.$courseId.$studentId.tsx`
- New database migration for request/transaction tables, policies, grants, indexes, and matching logic.