## Plan

Fix the sync gap so student viewing activity appears in the teacher profile immediately and reliably.

### Confirmed problems
- Student samples exist in the database, but `lesson_progress` is only written when a session is explicitly ended. If the student just watches, navigates away, closes the tab, or the end call fails, the teacher sees “not watched”.
- The heatmap reads from `segment_attention_stats`, and that view currently hides every segment until at least 3 distinct students watched it. With 1 student testing, the teacher heatmap stays empty even though samples exist.
- The teacher live page still depends on a server function, while several Vercel issues in this app have already required client-side authenticated database reads.

### What I will change
1. **Persist progress while the student watches**
   - Add a client-safe progress sync path that periodically upserts `lesson_progress` from the active video session.
   - Trigger it after sample flushes and on pause/page-hide so teacher dashboards do not wait for “End session”.
   - Count only active playback/tracking time, not paused video time.

2. **Make heatmap show real data for the teacher immediately**
   - Stop relying only on the aggregate view that requires 3 students.
   - Build the teacher heatmap from raw `attention_samples` for the teacher’s own classroom when aggregate stats are empty or too sparse.
   - Keep privacy-safe aggregate language for larger classes, but for the classroom owner show the actual classroom signal.

3. **Make teacher overview/list stats reflect watched data**
   - Update `getClassroomOverviewFromClient` and lesson stats to count students from both `lesson_progress` and raw sessions/samples.
   - Ensure “viewers”, “minutes watched”, “active students”, engagement grid, and heatmap all use the same synced source.

4. **Harden live teacher sync on Vercel**
   - Add a client-side live classroom reader using authenticated RLS reads for `study_sessions`, `attention_samples`, `segments`, `lessons`, and `profiles`.
   - Switch `/teacher/live/$courseId` to that client reader so Vercel does not depend on server-function environment behavior.
   - Keep 2-second polling plus realtime nudges.

5. **Database adjustment**
   - Add/replace a safer teacher-facing heatmap stats view or query path if needed, without exposing data publicly.
   - Preserve existing RLS: students can write/read their own tracking data; teachers can read tracking data only for their own classrooms.

6. **Smoke test coverage**
   - Extend the Vercel student/teacher smoke test to verify:
     - student joins classroom,
     - student opens and plays a video lesson,
     - samples/progress sync during playback,
     - teacher classroom overview shows watched minutes/viewer count,
     - teacher video heatmap shows watched windows,
     - live classroom page shows the active student and current video window.

### Expected result
After a student watches a video, the teacher profile will show watched activity, active students, lesson viewer stats, and heatmap windows without requiring 3 students or a manually ended session.