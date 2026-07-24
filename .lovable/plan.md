
## Problem

Right now the lesson player samples attention every ~1.5s and writes `attention_samples` with `video_time_sec` (the YouTube/uploaded video's `currentTime`). If a student drags the scrubber forward, no sample is written for the skipped seconds — the teacher's heatmap simply has a gap, and `lesson_progress.segments_seen` can jump to segments the student never watched. Nothing flags the skip, nothing penalizes it, and completion/streak logic still counts the lesson as covered.

## Measurement (how we detect a skip)

In `src/routes/_authenticated/learn/lessons.$lessonId.tsx`, in the same 400ms polling loop that already reads `currentTime`:

- Track `lastVideoTime` and `lastWallClock` between ticks.
- Compute `delta = currentTime - lastVideoTime` and `wall = now - lastWallClock`.
- Classify:
  - `delta ≈ wall` (±0.5s) → normal playback.
  - `delta > wall + 1.5s` → **forward skip** of `(delta - wall)` seconds.
  - `delta < -1.5s` → **rewind** of `|delta|` seconds (not penalized, useful signal).
  - `|delta| < 0.3s` while state is playing for >2s → **stalled/buffering** (ignored).

Record every skip as a row in a new `video_skip_events` table (session_id, lesson_id, segment_id at from/to, from_sec, to_sec, skipped_sec, kind: forward|rewind, created_at). Playback-rate > 1.5× counted as "fast-forward" via the same table with `kind='fast_forward'` and `skipped_sec = extra_time_saved`.

## Action (what we do about it)

1. **Do not credit skipped segments.** In `syncLessonProgressFromClient` and the `endStudySession` server function, derive `segments_seen` from segments that have ≥ N attention samples (already true), not from max scrubber position — so a jump forward doesn't inflate progress. Add a `segments_skipped` count to `lesson_progress`.
2. **Completion gate.** A lesson is marked `completed_at` only when `segments_seen / segments_total ≥ 0.9` AND total forward-skipped seconds < 25% of lesson duration. Otherwise it stays "in progress" even if the scrubber reached the end.
3. **Streak / achievements.** In `endStudySession`, exclude sessions whose forward-skip ratio > 40% from the streak "active-study minutes" tally and from `laser_focus` / `deep_work_*` unlocks.
4. **Live nudge to the student.** On a forward skip > 20s, show a small toast in the player: "Skipped 34s — jump back?" with a "Rewind" button that calls `player.seekTo(from_sec)`. Non-blocking; dismissible.
5. **Teacher visibility.**
   - Add a "Skipped" stripe under the existing focus heatmap on `teacher/courses/$courseId` and on `students/$courseId/$studentId`, colored gray, showing seconds each segment was skipped by that student (or class-aggregated).
   - Add a "Skipped %" column next to "Focus %" in the class roster.
   - On the live board (`teacher/live/$courseId`), when a student's most recent event is a skip, show a small `⇥ skipped 42s` chip next to their state.

## Technical section

- **DB migration**: create `public.video_skip_events` with `GRANT` for `authenticated` + `service_role` and RLS: student can INSERT/SELECT own rows; teacher can SELECT rows for lessons in courses they own (mirror the `attention_samples` policy). Add `segments_skipped int not null default 0` to `lesson_progress`.
- **Client writer**: add `flushSkipEventsFromClient` in `src/lib/client-classroom.ts` batching every 1.5s like samples.
- **Detector**: extend the polling effect in `lessons.$lessonId.tsx`; also hook YouTube API `onStateChange` (state 3 = buffering) so buffering isn't misread as a skip.
- **Progress rules**: update `syncLessonProgressFromClient` (client path) and `endStudySession` (`src/lib/samples.functions.ts`) with the completion + streak gates above.
- **Teacher reads**: extend `getLiveClassroomFromClient` and the insights query used by `courses.$courseId.tsx` to join `video_skip_events` and return per-segment skipped-seconds.
- **Tests**: add a case in `tests/vercel-e2e-smoke.spec.ts` that seeks the video from 5s → 60s and asserts (a) a skip event is written, (b) `segments_seen` does not include the skipped segments, (c) teacher view shows a skipped stripe.

## Out of scope

- Blocking skips entirely (bad UX, and doesn't work for uploaded video with native controls).
- Retroactively recomputing historical `lesson_progress` rows.
