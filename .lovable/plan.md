## Plan: make the student lesson video drive real synchronization

I will fix the **student lesson watch page** at `/learn/lessons/:lessonId`, because that is where students watch YouTube/uploaded videos and where attention samples must be generated.

### 1. Make the video always visibly render
- Replace the fragile YouTube API-only mount with a safer player flow:
  - keep the SSR-safe `useId()` container
  - add a **direct YouTube iframe fallback** so the lesson does not stay as an empty black box if the YouTube JS API fails
  - support `watch`, `youtu.be`, `embed`, and `shorts` links
  - show a clear error if the link is invalid/private/not embeddable
- For uploaded videos:
  - keep signed URL loading
  - show loading/error/ready state clearly
  - handle video source load failures instead of silently leaving the panel blank

### 2. Keep synchronization tied to real playback time
- YouTube: poll the player time when the API is available; if fallback iframe is used, still initialize the first 15-second window so the system can start tracking immediately.
- Uploaded video: update playback telemetry on `loadedmetadata`, `play`, `pause`, `seeked`, `timeupdate`, and `ended`.
- Always set Window 1 immediately when a video is ready so the synced segment card is not stuck.

### 3. Ensure cognitive samples actually flow
- Keep sampling on the student page even when the video is paused, because a paused/confused student is still meaningful.
- Keep important gates only:
  - active study session exists
  - current synced window exists
  - sensing is not paused
  - demo mode is on, or camera is on and face is detected
- Keep sample flush at about every 2 seconds so the teacher dashboard receives updates quickly.

### 4. Make live teacher sync respond faster
- Keep the teacher live page as receiver-only.
- Refresh on new attention samples/study sessions with a light debounce and keep polling fallback.
- Do not change classroom ownership or student/teacher access rules.

### 5. Improve the visible student feedback
- Add a compact status strip in the video panel:
  - loading
  - ready
  - playing
  - paused
  - ended
  - error
- Keep the auto-synced segment card visible directly below the video.
- Make the sensor panel clearly show video state, face/camera state, samples captured, and last sync time.

### Better fallback alternative I recommend
If YouTube’s player API fails or is blocked, render the video through a standard YouTube `iframe` immediately instead of showing a blank box. This guarantees students can watch the lesson. The tradeoff is that exact playback-time tracking is limited in fallback mode, but the first segment and camera sampling still work instead of the whole system failing.