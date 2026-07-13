## Plan

1. **Fix video/status synchronization at the source**
   - Gate all attention sampling on real lesson activity, not just camera state.
   - For video lessons, samples will be recorded only while the video is actually `playing`.
   - On `pause`, `ended`, `loading`, `error`, or buffering/ready states, immediately stop sampling and flush any pending samples.
   - Keep the current segment visible in the UI, but do not count time or focus while playback is paused.

2. **Fix the student session timer and cognitive metrics**
   - Change the session timer from wall-clock time to active-study time.
   - `focusedTime`, `confusedTime`, `overloadedTime`, `stressedTime`, `totalSeconds`, streaks, timeline, samples, and progress minutes will advance only when the learner is actively studying.
   - For video: active means video is playing.
   - For text/PDF/image lessons: active means a segment is visible and sensing is not manually paused.

3. **Prevent false teacher reports**
   - Ensure `attention_samples` represent only active watched/read seconds.
   - Teacher live view and student drilldown will use sample counts as real active time, so paused video cannot inflate “focused” or any other status.
   - Session summary, weak segments, heatmaps, and lesson progress will continue to calculate from samples, but those samples will now be clean.

4. **Harden video player event handling**
   - For uploaded videos, handle `play`, `pause`, `timeupdate`, `seeking`, `seeked`, `ended`, and `error` consistently.
   - For YouTube videos, treat only the YouTube `PLAYING` state as active; `PAUSED`, `ENDED`, `BUFFERING`, `CUED`, and fallback iframe mode will not emit attention samples unless reliable play state is available.
   - Add a visible sensor state such as `tracking` / `paused` so it is obvious whether the system is currently counting.

5. **Re-check classroom flows while fixing**
   - Verify teacher can:
     - create a classroom,
     - open the classroom detail route without `/undefined`,
     - publish/unpublish,
     - add lessons,
     - add/import transaction IDs,
     - view students and live attention.
   - Verify student can:
     - search classrooms by classroom name, subject, level, and teacher name,
     - see payment info for published classrooms,
     - submit a transaction ID,
     - get approved when the transaction ID matches,
     - see the enrolled classroom and open lessons.

6. **Backend/RLS scan for classroom and tracking tables**
   - Re-check policies/grants for `courses`, `lessons`, `segments`, `enrollments`, `enrollment_requests`, `course_transaction_ids`, `course_payment_methods`, `study_sessions`, `attention_samples`, and `lesson_progress`.
   - Fix only issues that block the requested teacher/student workflows or tracking correctness.
   - Keep sensitive values like join codes and transaction IDs protected from unrelated users.

7. **Smoke tests before reporting done**
   - Run targeted browser smoke checks for teacher dashboard, classroom creation UI, student join modal, lesson page, video pause/play behavior, and teacher live/student report screens.
   - Run focused code checks for changed files.
   - Confirm paused video does not increase samples/time/status counts before saying it is fixed.

## Technical changes expected

- Update `src/lib/cognitive-store.ts` to support an `active` gate so metrics only tick while studying.
- Update `src/lib/session-context.tsx` to expose active-tracking controls/state.
- Update `src/routes/_authenticated/learn/lessons.$lessonId.tsx` to derive active tracking from lesson kind + playback state + sensing state, and flush samples on pause/end.
- Update video player handlers in the same route so uploaded and YouTube videos report reliable playback state.
- Add a backend migration only if the scan shows a policy/grant is still blocking classroom creation, search, enrollment, transaction matching, or teacher reporting.