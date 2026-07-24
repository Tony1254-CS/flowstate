# Fix "Failed to execute 'removeChild' on 'Node'" on lesson page

## What's actually wrong

The crash is a React reconciliation error, not a data/auth error. It comes from the `YouTubeView` I just rewrote in `src/routes/_authenticated/learn/lessons.$lessonId.tsx`.

Current broken shape:
```tsx
{useApi ? (
  <div id={playerHostId} className="absolute inset-0 h-full w-full" />
) : (
  <iframe ... />
)}
{!useApi && <div id={playerHostId} className="hidden" />}
```

Sequence that blows up:
1. First render: `useApi=false` → the fallback `<iframe>` renders, plus a hidden `<div id={playerHostId}>`.
2. `YT.Player` mounts into that hidden div and **replaces the div's DOM node with an `<iframe>` it owns**.
3. `setUseApi(true)` triggers a rerender. React tries to unmount the "hidden host div" branch, but the underlying DOM node was already swapped by YouTube, so `parent.removeChild(oldChild)` throws `The node to be removed is not a child of this node`.
4. Error bubbles to the root error boundary → "Something went wrong / Failed to execute 'removeChild' on 'Node'".

The same class of bug also fires when the lesson unmounts (navigating away) or when the video URL changes: YT's own destroy path removes the iframe first, then React's unmount tries again.

## Fix

Stop conditionally swapping the YT host node. Keep exactly one stable host, mount it always, and let YouTube own it.

Changes in `src/routes/_authenticated/learn/lessons.$lessonId.tsx` → `YouTubeView`:

1. Render a single always-present wrapper:
   ```tsx
   <div className="relative aspect-video ...">
     {/* stable YT host — never conditionally removed */}
     <div ref={hostRef} className="absolute inset-0 h-full w-full" />
     {/* fallback iframe shown ONLY while API not ready, absolutely positioned above host */}
     {!useApi && videoId && (
       <iframe key={`fallback-${videoId}-${fallbackAutoplay}`} ... className="absolute inset-0 h-full w-full" />
     )}
     {showStartOverlay && <button ...>Start video</button>}
   </div>
   ```
   - Use `useRef` + a generated id assigned via `ref` callback (`el.id = playerHostId`) instead of putting the id in JSX and re-rendering the same div in two branches.
   - The host div is mounted once for the component's lifetime and never re-keyed.

2. On cleanup, guard `player.destroy()`:
   ```tsx
   try { playerRef.current?.destroy?.(); } catch {}
   playerRef.current = null;
   ```
   Also clear the host's innerHTML in the cleanup so a subsequent remount starts from an empty node, but do it inside the `try` and only if the ref is still attached.

3. Remove the duplicate `<div id={playerHostId} className="hidden" />` entirely — that's the node React tries to removeChild after YT has swapped it.

4. When the video URL/ID changes, don't unmount the host; just call `player.loadVideoById(newId)` if the player exists, else re-run the mount effect against the same host.

5. Wrap the whole `YouTubeView` return in a local error boundary component (small class component or a `try` inside effects) so a stray DOM error from the YT script never nukes the entire lesson page — user still sees the segments/sidebar and a "Video failed to load, reload" button.

No other files change. No DB or server change.

## Verification

- Reload `/learn/lessons/<id>` for a YouTube lesson → no "removeChild" crash, video area shows either the fallback iframe or the API-driven player.
- Click Play → status flips to `playing`, segment auto-syncs.
- Navigate away mid-play → no console error, no error boundary.
- Toggle sensor pause / cover the camera 3s → video pauses, "we couldn't see you" notice appears.
- Run `bunx tsgo --noEmit` — must stay clean.
