
## Why it feels "trash"

I traced the video → detection → teacher pipeline end-to-end. Four concrete causes:

1. **Gaze detection is too permissive.** In `WebcamModule.tsx` the head-yaw proxy only flips `lookingAway` when `|gazeOffset| > 0.28` (roughly a big head turn). A student glancing sideways at their phone stays classified as "on-screen". `headDown` needs `pitch > 0.95` — also too extreme. `attentionScore` isn't penalized by `restless` and doesn't require the face to actually be found. So the sensor can stay green while the student is disengaged.
2. **Inference is slow.** `fpsCap = 4` (~250 ms) plus `tinyFaceDetector` `inputSize: 224` and 3-frame `smoothStates` history means one bad frame gets averaged in for ~750 ms before state flips. This is why the on-screen chip lags what the student is actually doing.
3. **Samples don't carry video time.** `bufferRef.current.push({ second_index: secondRef.current++ })` writes a monotonic session counter, not the video timestamp. Teacher live board therefore can't say "student lost focus at 2:14 of the lesson video" — only "current segment id".
4. **Teacher live board is on a 5 s poll.** Realtime "nudge" exists but its debounce is 500 ms and the refetch is still the same 5 s interval; combined with sample flush every 1.5 s, the teacher sees state 2–7 s behind reality, and the "Current window" text is whatever segment the last sample happened to reference — not the student's live video position.

## What I'll change

### 1. Sharper on-device detection (`src/components/WebcamModule.tsx`, `src/lib/cognitive.ts`)
- Tighten thresholds: `lookingAway` at `|gazeOffset| > 0.18`, `headDown` at `pitch > 0.7`, `eyesClosed` sustained ≥ 2 frames (avoid blink false-positive), `restless` uses eye-distance-normalized jitter with hysteresis.
- Recompute `attentionScore`: force to 0 when no face found, when `eyesClosed` sustained, or when `lookingAway` for ≥ 500 ms; subtract `restless`; require `attentionScore ≥ 0.55` for focused.
- Raise inference to 6 fps (`fpsCap = 6`) and drop `smoothStates` history to 2 frames so state reacts in ~350 ms.
- In `emotionToState`, make `lookingAway` / `headDown` / `eyesClosed` **hard overrides** to `overloaded` / `stressed` instead of additive weights — no more "surprised score outweighs eyes-off-screen".
- In lesson page, when `perf.faceFound === false` while camera is on, emit `overloaded` immediately (already done) but also decay `session.state` faster.

### 2. Samples carry video time + finer cadence (`src/routes/_authenticated/learn/lessons.$lessonId.tsx`, `src/lib/samples.functions.ts`, migration)
- Sample cadence 500 ms (2 Hz) — twice the resolution, same flush budget.
- Pass `playback.currentTime` into `captureRef` and store it as `video_time_sec` on each sample row.
- Migration adds `attention_samples.video_time_sec int` (nullable). Update `flushSamples` validator + insert.

### 3. Real-time teacher live board (`src/routes/_authenticated/teacher/live.$courseId.tsx`, `src/lib/teacher.functions.ts`)
- Drop polling from 5 s → 2 s, and on realtime `INSERT` nudge trigger an immediate refetch (remove the 500 ms debounce guard for the first event in a burst).
- `getLiveClassroom`: return `videoTimeSec`, `lastState` age, and the last 30 s per-state histogram per student so the card shows a mini strip (green/red/amber/violet) rather than a single dot.
- Show `mm:ss` of student's exact video position next to the segment label.

### 4. Teacher "where students lose focus" (`src/lib/teacher.functions.ts`, `src/routes/_authenticated/teacher/courses.$courseId.tsx`)
- New server fn `getLessonAttentionHeatmap({ lessonId })` returning per-segment aggregates: `focused_pct`, `confused_pct`, `overloaded_pct`, `stressed_pct`, `n_students`, `avg_video_time_at_drop`. Uses existing `attention_samples` and (once migration lands) `video_time_sec`.
- Render a heatmap strip below each lesson in the teacher classroom page: one bar per segment colored by dominant non-focused state, with a tooltip showing "N students dropped focus here".

### 5. Verify
Run `tests/vercel-e2e-smoke.spec.ts` end-to-end plus a new Playwright check that:
- Loads a lesson in demo mode, forces `lookingAway`, and asserts the live board card flips to `overloaded` within 3 s.
- Confirms `video_time_sec` is populated in `attention_samples`.

## Files touched

- `src/components/WebcamModule.tsx` — thresholds, hysteresis, fps, attentionScore rules
- `src/lib/cognitive.ts` — hard overrides in `emotionToState`, shorter smoothing
- `src/routes/_authenticated/learn/lessons.$lessonId.tsx` — 500 ms sample tick, capture `videoTime`
- `src/lib/samples.functions.ts` — accept + persist `video_time_sec`
- `src/lib/teacher.functions.ts` — extend `getLiveClassroom`, add `getLessonAttentionHeatmap`
- `src/routes/_authenticated/teacher/live.$courseId.tsx` — 2 s poll + immediate realtime refetch, show video time + mini strip
- `src/routes/_authenticated/teacher/courses.$courseId.tsx` — heatmap strip per lesson
- New migration: `attention_samples.video_time_sec int null`
- `tests/vercel-e2e-smoke.spec.ts` — attention flip + video_time assertions

## Out of scope

- Not swapping face-api.js for a heavier gaze model — thresholds + hysteresis get us most of the accuracy gain at zero bundle cost.
- Not changing storage bucket / RLS policies.
