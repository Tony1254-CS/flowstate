import { AnimatePresence, motion } from "framer-motion";
import { X, ExternalLink, SkipForward, ListMusic, Pause, Play } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { VideoResource } from "@/lib/resources";
import type { CognitiveState } from "@/lib/cognitive";

interface Props {
  video: VideoResource | null;
  queue: VideoResource[];
  state: CognitiveState;
  autopause: boolean;
  onAutopauseChange: (v: boolean) => void;
  autoplayNext: boolean;
  onAutoplayNextChange: (v: boolean) => void;
  onClose: () => void;
  onNext: () => void;
}

/**
 * Player with:
 *  - Play Next (manual skip + autoplay-next-on-end via YT IFrame API)
 *  - Autopause when state turns "stressed" or "overloaded"
 *  - Queue list shown alongside the player
 */
export function VideoModal({
  video,
  queue,
  state,
  autopause,
  onAutopauseChange,
  autoplayNext,
  onAutoplayNextChange,
  onClose,
  onNext,
}: Props) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [paused, setPaused] = useState(false);
  // Whether autopause already fired for the current "bad" state, so resuming
  // and going stressed again will pause again, but staying stressed won't fight us.
  const lastAutopausedFor = useRef<CognitiveState | null>(null);

  const embedSrc = useMemo(() => {
    if (!video) return "";
    return `${video.embed}?enablejsapi=1&autoplay=1&rel=0&modestbranding=1&playsinline=1`;
  }, [video]);

  // Reset on video change
  useEffect(() => {
    setPaused(false);
    lastAutopausedFor.current = null;
  }, [video?.embed]);

  // YT IFrame postMessage helpers
  const sendCommand = (func: "pauseVideo" | "playVideo") => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(JSON.stringify({ event: "command", func, args: [] }), "*");
  };

  // Listen for "video ended" → trigger Play Next
  useEffect(() => {
    if (!video) return;
    const handler = (e: MessageEvent) => {
      if (e.source !== iframeRef.current?.contentWindow) return;
      try {
        const data = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
        // YT IFrame API sends infoDelivery with playerState 0 = ended
        if (data?.event === "infoDelivery" && data?.info?.playerState === 0) {
          if (autoplayNext) onNext();
        }
        if (data?.event === "infoDelivery" && typeof data?.info?.playerState === "number") {
          // 1 = playing, 2 = paused
          if (data.info.playerState === 2) setPaused(true);
          if (data.info.playerState === 1) setPaused(false);
        }
      } catch {
        // not JSON, ignore
      }
    };
    window.addEventListener("message", handler);

    // Subscribe to playback events from the iframe
    const iframe = iframeRef.current;
    const subscribe = () => {
      iframe?.contentWindow?.postMessage(
        JSON.stringify({ event: "listening", id: video.embed }),
        "*",
      );
    };
    const t = window.setTimeout(subscribe, 600);

    return () => {
      window.removeEventListener("message", handler);
      window.clearTimeout(t);
    };
  }, [video, autoplayNext, onNext]);

  // Autopause on stressed/overloaded
  useEffect(() => {
    if (!video || !autopause) return;
    const shouldPause = state === "stressed" || state === "overloaded";
    if (shouldPause && lastAutopausedFor.current !== state) {
      sendCommand("pauseVideo");
      setPaused(true);
      lastAutopausedFor.current = state;
    }
    if (!shouldPause) {
      lastAutopausedFor.current = null;
    }
  }, [state, autopause, video]);

  const togglePause = () => {
    if (paused) {
      sendCommand("playVideo");
      setPaused(false);
    } else {
      sendCommand("pauseVideo");
      setPaused(true);
    }
  };

  return (
    <AnimatePresence>
      {video && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 px-4 backdrop-blur-xl"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 20, opacity: 0, scale: 0.97 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 10, opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="glass-strong relative w-full max-w-5xl overflow-hidden rounded-3xl p-3"
          >
            <button
              onClick={onClose}
              className="absolute right-4 top-4 z-10 rounded-full border border-white/10 bg-background/60 p-2 text-foreground/80 backdrop-blur transition hover:bg-background/80"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="grid gap-3 md:grid-cols-[1fr_240px]">
              {/* Player */}
              <div className="flex flex-col">
                <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-black">
                  <iframe
                    ref={iframeRef}
                    key={video.embed}
                    src={embedSrc}
                    title={video.title}
                    frameBorder={0}
                    referrerPolicy="strict-origin-when-cross-origin"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                    className="h-full w-full"
                  />

                  {/* Autopause veil */}
                  {paused && autopause && (state === "stressed" || state === "overloaded") && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background/60 backdrop-blur-md">
                      <div className="rounded-2xl border border-white/10 bg-background/80 px-4 py-3 text-center">
                        <p className="text-[10px] uppercase tracking-[0.22em] text-amber-300">
                          Autopaused
                        </p>
                        <p className="mt-1 text-xs text-foreground/90">
                          Detected {state}. Take a breath — resumes when you press play.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-start justify-between gap-3 px-1 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{video.title}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {video.channel} · {video.duration}
                    </p>
                  </div>
                  <a
                    href={video.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[10px] uppercase tracking-[0.18em] text-muted-foreground transition hover:text-foreground"
                    title="Open on YouTube if it doesn't play here"
                  >
                    YouTube <ExternalLink className="h-3 w-3" />
                  </a>
                </div>

                {/* Controls */}
                <div className="flex flex-wrap items-center gap-2 px-1">
                  <button
                    onClick={togglePause}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-foreground/85 transition hover:bg-white/[0.07]"
                  >
                    {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                    {paused ? "Resume" : "Pause"}
                  </button>
                  <button
                    onClick={onNext}
                    disabled={queue.length === 0}
                    className="inline-flex items-center gap-1.5 rounded-full border border-cyan/40 bg-cyan/10 px-3 py-1.5 text-xs text-cyan transition hover:bg-cyan/20 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                    Play next
                  </button>

                  <label className="ml-2 inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={autopause}
                      onChange={(e) => onAutopauseChange(e.target.checked)}
                      className="h-3 w-3 accent-cyan"
                    />
                    Autopause if stressed
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={autoplayNext}
                      onChange={(e) => onAutoplayNextChange(e.target.checked)}
                      className="h-3 w-3 accent-cyan"
                    />
                    Autoplay next
                  </label>
                </div>
              </div>

              {/* Queue */}
              <div className="flex flex-col rounded-2xl border border-white/5 bg-white/[0.02] p-3">
                <div className="flex items-center gap-2 px-1 pb-2">
                  <ListMusic className="h-3.5 w-3.5 text-cyan" />
                  <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
                    Up next · {queue.length}
                  </p>
                </div>
                <div className="flex max-h-[360px] flex-col gap-1.5 overflow-y-auto pr-1">
                  {queue.length === 0 && (
                    <p className="px-2 py-3 text-[11px] text-muted-foreground/80">
                      Queue is empty. Tap "Add to queue" on a recommended video.
                    </p>
                  )}
                  {queue.map((q, i) => (
                    <div
                      key={q.url + i}
                      className="flex items-center gap-2 rounded-xl bg-white/[0.02] p-1.5 text-left"
                    >
                      <div className="relative h-9 w-14 shrink-0 overflow-hidden rounded-md bg-black/40">
                        <img src={q.thumb} alt="" className="h-full w-full object-cover" loading="lazy" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11px] font-medium text-foreground/90">{q.title}</p>
                        <p className="truncate text-[10px] text-muted-foreground">
                          {q.channel} · {q.duration}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
