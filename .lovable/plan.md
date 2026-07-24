
## What's broken

Looking at `src/routes/_authenticated/learn/lessons.$lessonId.tsx` (`YouTubeView`, ~lines 521-724) three problems compound into what the screenshot shows:

1. **Black frame + audio only.** The YT IFrame API player is mounted into a host div that starts with `opacity-0 pointer-events-none` (fallback mode). When the API's `onReady` fires we set `fallbackMode=false`, but YT has already *replaced* that host div with its own iframe — React's className update never reaches the real iframe, so the player often stays invisible while the audio plays. The two players (fallback iframe + native YT player) also race each other.
2. **No visible Pause.** There is only a "Start / Resume video" overlay that appears when status is `ready` / `paused`. Once the video is `playing` there is no pause button anywhere on the page.
3. **Sync only goes one way.** `shouldTrack` already stops face tracking when the video is paused, but the reverse is missing: if the user toggles the sensor off, or the webcam loses the face, the video keeps playing. That's exactly what the user is complaining about.

## Fix

### 1. Rewrite the YouTube player mount (fix the black frame)

In `YouTubeView`:
- Drop the invisible-host / fallback-iframe dual mount. Always render one visible container and mount the YT IFrame API player into it. Keep a plain `<iframe src="youtube-nocookie/embed/…">` **only** as a hard fallback shown when the API fails to load after ~3s or `onError` fires — never both at once.
- Give the host a real `key={videoId}` and mount it inside a normal visible div (no `opacity-0`), so YT's replacement iframe inherits the correct box.
- Poll `getCurrentTime` / `getPlayerState` every 500 ms while playing (already close) and mirror state into `onPlayback`.

### 2. Real Play / Pause / Resume control

- Add a persistent control bar directly under the video with **Play**, **Pause**, and current time (`mm:ss`).
- The center overlay "Start video" button stays for the initial gesture (browsers require it for autoplay-with-sound), but once `status === "playing"` it hides and the bar shows **Pause**.
- Both controls call `player.playVideo()` / `player.pauseVideo()` and immediately push the new status through `onPlayback` so `shouldTrack` reacts within one frame.
- Same treatment for `VideoUploadView`: expose an explicit Pause/Resume button in addition to the native `<video controls>` (native controls stay).

### 3. Two-way sync between video and face detection

Currently only video → sensor works. Add sensor → video:

- In `LessonPage`, expose a `videoControlRef` (`{ pause(): void; play(): void }`) that `YouTubeView` / `VideoUploadView` populate via a `onReady`-style callback prop.
- Effect: when `sensingPaused` becomes true, or `cameraOn` becomes false (and not in `demoMode`), call `videoControlRef.pause()`. When the user re-enables sensing/camera, do **not** auto-resume — require an explicit Resume click so it's intentional (matches the user's mental model: "if detection is paused, video stays paused").
- Effect: if the video is playing but `perf.faceFound` has been false for ≥ 3 s (camera on, not demo), call `videoControlRef.pause()` and surface a small inline notice: *"Paused — we can't see you. Resume when you're back."* No auto-resume.
- Keep the existing video → sensor path: `shouldTrack` already gates on `playback.playing`, so pausing the video (from any source above) stops sample capture and tracking within the same tick.

### 4. Smooth the perceived sync

- Reduce the YT poll interval from 750 ms → 400 ms so the segment indicator and `playback.playing` update feels immediate.
- On every `onStateChange` from YT, dispatch `onPlayback` synchronously (already there) *and* clear the "no face" pause countdown so quick blinks don't kill playback.
- Add a tiny status pill next to the pause button: `SYNCED` (green) when both `playback.playing` and `perf.faceFound`, `WAITING` (amber) otherwise. Makes the two-way lock visible to the user and to the teacher demo.

## Files touched

- `src/routes/_authenticated/learn/lessons.$lessonId.tsx` — rewrite `YouTubeView`, tweak `VideoUploadView`, add control-bar UI, wire `videoControlRef` + the two-way pause effects.

No database, RLS, server function, or teacher-side changes. No new dependencies.

## Verification

- Manual: load a YT lesson → video renders (not black), Pause button hides the overlay and stops audio, Resume plays. Toggle sensor off → video pauses within ~200 ms; toggle back on → video stays paused until Resume clicked. Cover the camera for 3 s → video auto-pauses with the "can't see you" notice.
- Update `tests/vercel-e2e-smoke.spec.ts` student leg: after `Start video`, assert a Pause button appears; click it; assert `PAUSED` status; toggle sensor off while playing and assert `PAUSED`.
