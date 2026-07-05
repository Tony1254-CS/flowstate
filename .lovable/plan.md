## Correct target

This fix is for the **student lesson watch page**: `/learn/lessons/:lessonId`.

Students watch uploaded videos or YouTube lessons there. The teacher dashboard only receives data after the student page successfully renders the video, tracks the current video window, captures cognitive samples, and flushes them to the backend.

## Problem to fix

On the student page, the video area can render as a blank black box, so:

- YouTube lessons do not visibly appear.
- Uploaded video lessons may not produce reliable telemetry.
- `playback.playing` stays false.
- Cognitive samples are not buffered.
- Teacher live dashboard has nothing meaningful to show.

The biggest code issue is in the YouTube player container:

```tsx
const playerHostId = useRef(`yt-player-${Math.random().toString(36).slice(2)}`);
```

That random id is not SSR-safe. The server and browser can generate different ids, which causes hydration mismatch and makes the YouTube API mount into a missing element.

## Implementation plan

### 1. Fix YouTube rendering on the student page
File: `src/routes/_authenticated/learn/lessons.$lessonId.tsx`

- Import and use React `useId()` instead of `Math.random()` for the YouTube host element id.
- Make the DOM id safe for YouTube player creation.
- Add a guard that confirms the host element exists before `new window.YT.Player(...)` runs.
- Add YouTube `onError` handling so a bad/private/unembeddable link shows a clear message instead of a silent black box.
- Improve YouTube URL parsing to support:
  - `youtube.com/watch?v=...`
  - `youtu.be/...`
  - `youtube.com/embed/...`
  - `youtube.com/shorts/...`

### 2. Fix uploaded video telemetry on the student page
File: `src/routes/_authenticated/learn/lessons.$lessonId.tsx`

- Keep the signed URL loading path.
- Add clearer error UI if the signed media URL fails.
- Ensure `onPlayback` updates on play, pause, seek, time update, and ended.
- Set the first segment immediately when the uploaded video loads, so sync starts at window 1 before the first timeupdate event.

### 3. Make cognitive sampling run during student video lessons
File: `src/routes/_authenticated/learn/lessons.$lessonId.tsx`

- Remove the hard requirement that video must be actively playing before samples are captured.
- Keep the important gates:
  - study session exists
  - current segment exists
  - sensing is not paused
  - camera/demo mode is available
  - face is detected unless demo mode is on
- This means if a student pauses because they are confused or overloaded, the system still captures that state and syncs it.

### 4. Make synchronization smoother
File: `src/routes/_authenticated/learn/lessons.$lessonId.tsx`

- Reduce sample flush interval from 5 seconds to about 2 seconds.
- Keep batching so it does not spam the backend.
- Continue ending/flushing the session when the student leaves.

### 5. Improve the student UI feedback
File: `src/routes/_authenticated/learn/lessons.$lessonId.tsx`

- Show a clear status in the video panel:
  - video loading
  - ready
  - playing
  - paused
  - ended
  - YouTube link invalid/unavailable
- Keep the auto-synced segment card visible so the student sees which 15-second window is being tracked.

### 6. Tighten teacher live updates from student samples
File: `src/routes/_authenticated/teacher/live.$courseId.tsx`

- Keep the teacher page as a receiver only.
- Reduce realtime debounce so newly flushed student samples update faster.
- Keep the existing polling fallback.
- Do not change classroom ownership rules; the `Not your classroom` error only happens when a student account opens a teacher-only course URL, and that is separate from the student video page.

## Technical details

Files to edit:

- `src/routes/_authenticated/learn/lessons.$lessonId.tsx`
- `src/routes/_authenticated/teacher/live.$courseId.tsx`

No database migration is needed.

The key fix is replacing this unstable id:

```tsx
Math.random()
```

with an SSR-safe id:

```tsx
useId()
```

Then the YouTube API can reliably find the actual mounted div and render the iframe.

## Validation

After implementation:

1. Open a student lesson with a YouTube URL.
2. Confirm the YouTube player appears instead of a blank black box.
3. Press play and confirm the synced segment time changes.
4. Pause the video and confirm cognitive samples can still increase when a face is detected.
5. Open the teacher live classroom page and confirm the student's current state/window updates within a few seconds.
6. Test an uploaded video lesson and confirm it renders with the same synced segment behavior.