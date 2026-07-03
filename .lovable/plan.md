## Goal
Make the student lesson player automatically know which video segment is being watched, continuously log cognitive state samples against that exact segment, and surface useful automatic reports in the teacher profile/dashboard.

## What I’ll fix

1. **Remove manual segment selection for videos**
   - Replace the current “click the window you’re watching” YouTube controls with automatic playback-time tracking.
   - Use the YouTube iframe API to read the current playback time and map it to the matching `segments.start_sec/end_sec` row.
   - Uploaded videos already have `onTimeUpdate`; I’ll harden it so segment detection works consistently and falls back to the nearest segment when needed.

2. **Make attention samples trustworthy**
   - Every second, log: current segment, second index, stable cognitive state, confidence, and raw scores when available.
   - Keep flushing samples automatically while video plays/study session is active.
   - Ensure the current segment updates without user clicks, so teacher reports are tied to the correct video moment.

3. **Auto-generate teacher-facing reports**
   - On session end, summarize focus rate, total study time, segments seen, and hard moments.
   - Teacher views will show which lesson segments caused confusion/overload/stress, not just generic percentages.
   - Add per-student session report details: recent sessions, weak segments, state breakdown, and lesson progress.

4. **Improve live teacher visibility**
   - Live classroom cards will show the student’s current lesson segment/time window, current state, and latest activity.
   - This makes it obvious whether cognitive detection is syncing to the teacher view while the student is studying.

5. **Fix existing teacher data issues found in the code**
   - The student drilldown currently has a broken dummy `.in("lesson_id", [])` query before fetching real sessions. I’ll remove that bad query path.
   - Check teacher dashboard queries for relationship/schema-cache assumptions and avoid nested relationship selects where they have already caused errors.

## Technical implementation

- Edit `src/routes/_authenticated/learn/lessons.$lessonId.tsx`:
  - add a YouTube iframe API-backed player component;
  - poll player time during playback;
  - set `currentSegmentId` automatically;
  - remove the manual segment grid requirement.

- Edit `src/lib/samples.functions.ts`:
  - preserve existing session rollup behavior;
  - strengthen session-end aggregation so teacher reports are generated from real samples.

- Edit `src/lib/teacher.functions.ts`:
  - return segment/time-window details in `getLiveClassroom`;
  - return weak-segment/session report data in `getStudentProgress`;
  - remove the broken empty `lesson_id` query.

- Edit teacher UI routes:
  - `src/routes/_authenticated/teacher/live.$courseId.tsx` for live segment/state cards;
  - `src/routes/_authenticated/teacher/students.$courseId.$studentId.tsx` for automatic student reports;
  - possibly `src/routes/_authenticated/teacher/courses.$courseId.tsx` for clearer hotspot/report summaries.

## Validation

- Verify the lesson page no longer asks students to manually pick a YouTube time window.
- Verify current segment changes as video playback time changes.
- Verify samples insert with segment IDs.
- Verify teacher live view and student drilldown can display synced cognitive/report data without schema-cache relationship errors.