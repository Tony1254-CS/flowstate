## Plan: Instant expression + facial-landmark gaze tracking during video lessons

Add face landmark points on top of the existing expression detector so we can tell in real time whether the student is looking at the screen, looking away, head-turned, eyes closed / drowsy — not just their emotion. This makes attention detection much stronger and the reports much more accurate.

### 1. Upgrade the face pipeline (landmarks + expression)

- In `src/components/WebcamModule.tsx`:
  - Load `faceLandmark68Net` alongside `tinyFaceDetector` and `faceExpressionNet`.
  - Run `.withFaceLandmarks().withFaceExpressions()` per frame.
  - Draw the 68 landmark points as small cyan dots overlaid on the video (canvas over the video element) so the user visibly sees the tracker locked on their face.
  - From landmarks, compute per frame:
    - **Gaze / head yaw** (nose-tip position relative to eye midpoints) → “looking at screen” vs “looking away”.
    - **Head pitch** (nose vs eye line) → “head down / distracted”.
    - **Eye Aspect Ratio (EAR)** for both eyes → “eyes closed / drowsy”.
    - **Face stability** (movement over last N frames) → “fidgeting / restless”.
  - Emit a new `onAttention` callback with `{ lookingAway, eyesClosed, headTurned, restless, gazeScore }` in addition to the existing `onScores` emotions.

### 2. Fuse attention signals with expression → cognitive state (instant)

- In `src/lib/cognitive.ts`:
  - Extend `emotionToState` to also accept optional attention signals.
  - Rules (applied instantly, no long smoothing):
    - `lookingAway` or `headTurned` sustained > ~1s → **overloaded / distracted** (mapped to `overloaded` in current schema).
    - `eyesClosed` sustained > ~1.5s → **stressed** (drowsy) with low confidence.
    - `restless` + fearful/angry → **stressed**.
    - Surprised/disgusted spike while gaze on screen → **confused**.
    - Neutral + gaze on screen + stable head → **focused**.
    - Sad/disgusted while on screen → **overloaded**.
  - Reduce smoothing window to 1–2 frames so the state UI reacts in ~1 second.

- In `src/lib/cognitive-store.ts`:
  - Add `ingestAttention(attention)` and merge into the same reactive state pipeline as `ingestScores`.
  - Expose `instantState` (raw current) separately from `state` (smoothed for reports).

### 3. Real-time student UI

- In `src/routes/_authenticated/learn/lessons.$lessonId.tsx`:
  - Use `instantState` (not the 4s stable state) to drive:
    - the cognitive sensor label,
    - the sample buffer written to `attention_samples`,
    - the intervention banner trigger (shortened from 25s to ~8s of sustained trouble).
  - Add a small live badge next to the video showing:
    - GAZE: on screen / away
    - EYES: open / closed
    - HEAD: forward / turned
    - top emotion + confidence
  - Sample every 1s and flush every 1.5s so the teacher live board updates fast.

### 4. Reports use real state including landmark-derived signals

- In `src/lib/samples.functions.ts` (`endStudySession`) and `src/lib/learner.functions.ts` (`getSessionSummary`):
  - Ensure `stressed`, `confused`, `overloaded` all count toward hard-segment detection (currently `getSessionSummary` only counts confused + overloaded — add stressed).
  - The stored `stable_state` already comes from the fused pipeline, so “looked away / eyes closed” moments naturally show up as non-focused samples in the report and the teacher live view.

### 5. Safety / no-error guarantees

- Landmark model loads in parallel with the existing models; if it fails, the module falls back to expression-only detection instead of crashing.
- Landmark overlay canvas is optional — hidden if drawing errors occur.
- All new logic is client-side, no schema change required.

### Files touched

- `src/components/WebcamModule.tsx` — landmarks, overlay, attention signals.
- `src/lib/cognitive.ts` — fused classifier + faster response.
- `src/lib/cognitive-store.ts` — instant state + attention ingestion.
- `src/routes/_authenticated/learn/lessons.$lessonId.tsx` — use instant state, show gaze/eye/head badges, faster sampling.
- `src/lib/samples.functions.ts`, `src/lib/learner.functions.ts` — include stressed in hard-segment logic.

### Result

While the student watches the video, cyan dots track their face in real time. If they look away, turn their head, close their eyes, or their expression shifts to confusion/stress, the state changes within about 1 second, samples flow to the database every second, the teacher live view reflects it immediately, and the final report accurately shows focused/confused/overloaded/stressed segments driven by both expression and gaze.