import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import * as faceapi from "face-api.js";
import type { Emotion } from "@/lib/cognitive";

const MODEL_URL = "https://justadudewhohacks.github.io/face-api.js/models";

interface Props {
  enabled: boolean;
  demoMode: boolean;
  onScores: (scores: Partial<Record<Emotion, number>>) => void;
}

export function WebcamModule({ enabled, demoMode, onScores }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<"idle" | "loading-models" | "requesting-camera" | "ready" | "denied" | "error">("idle");
  const [pinging, setPinging] = useState(false);
  const [lastEmotion, setLastEmotion] = useState<string>("—");
  const streamRef = useRef<MediaStream | null>(null);
  const intervalRef = useRef<number | null>(null);

  // Load + start
  useEffect(() => {
    let cancelled = false;
    async function start() {
      if (demoMode) {
        setStatus("ready");
        return;
      }
      if (!enabled) {
        cleanup();
        setStatus("idle");
        return;
      }
      try {
        setStatus("loading-models");
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
          faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL),
        ]);
        if (cancelled) return;
        setStatus("requesting-camera");
        const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240 }, audio: false });
        if (cancelled) { stream.getTracks().forEach(t => t.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setStatus("ready");
      } catch (e) {
        console.error(e);
        setStatus((e as Error)?.name === "NotAllowedError" ? "denied" : "error");
      }
    }
    start();
    return () => { cancelled = true; cleanup(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, demoMode]);

  function cleanup() {
    if (intervalRef.current) { window.clearInterval(intervalRef.current); intervalRef.current = null; }
    if (streamRef.current) { streamRef.current.getTracks().forEach(t => t.stop()); streamRef.current = null; }
  }

  // Inference loop or demo loop
  useEffect(() => {
    if (intervalRef.current) window.clearInterval(intervalRef.current);
    if (status !== "ready") return;

    const tick = async () => {
      setPinging(true);
      window.setTimeout(() => setPinging(false), 900);
      if (demoMode) {
        // simulated scores cycling through states
        const t = Date.now() / 1000;
        const cycle = Math.floor((t / 8) % 4);
        const fakes: Partial<Record<Emotion, number>>[] = [
          { neutral: 0.85, happy: 0.1 },                    // focused
          { surprised: 0.55, neutral: 0.2, disgusted: 0.15 }, // confused
          { sad: 0.5, disgusted: 0.25, neutral: 0.15 },     // overloaded
          { fearful: 0.55, angry: 0.25, neutral: 0.1 },     // stressed
        ];
        const s = fakes[cycle];
        onScores(s);
        const top = Object.entries(s).sort((a, b) => (b[1] as number) - (a[1] as number))[0];
        setLastEmotion(top?.[0] ?? "—");
        return;
      }
      const v = videoRef.current;
      if (!v || v.readyState < 2) return;
      try {
        const result = await faceapi
          .detectSingleFace(v, new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.4 }))
          .withFaceExpressions();
        if (result?.expressions) {
          const exp = result.expressions as unknown as Record<Emotion, number>;
          onScores(exp);
          const top = Object.entries(exp).sort((a, b) => b[1] - a[1])[0];
          setLastEmotion(top?.[0] ?? "—");
        }
      } catch (e) {
        console.warn("inference error", e);
      }
    };

    intervalRef.current = window.setInterval(tick, 2000);
    tick();
    return () => { if (intervalRef.current) window.clearInterval(intervalRef.current); };
  }, [status, demoMode, onScores]);

  const statusLabel: Record<typeof status, string> = {
    idle: "Camera off",
    "loading-models": "Loading neural models…",
    "requesting-camera": "Requesting camera…",
    ready: demoMode ? "Demo simulation" : "Live cognitive feed",
    denied: "Camera permission denied",
    error: "Camera unavailable",
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      className="glass-strong relative overflow-hidden rounded-2xl p-3"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-black/60">
        {!demoMode && (
          <video ref={videoRef} playsInline muted className="h-full w-full -scale-x-100 object-cover" />
        )}
        {demoMode && (
          <div className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(ellipse_at_center,_color-mix(in_oklab,_var(--cyan)_18%,_transparent),_transparent_60%)]">
            <div className="text-center">
              <div className="mx-auto h-16 w-16 rounded-full border border-cyan/30 bg-cyan/10 ring-glow animate-glow-pulse" />
              <p className="mt-3 text-xs uppercase tracking-[0.2em] text-muted-foreground">Simulated feed</p>
            </div>
          </div>
        )}

        {/* scanline + corner brackets */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent_0%,transparent_calc(50%-1px),rgba(45,212,191,0.18)_50%,transparent_calc(50%+1px),transparent_100%)] bg-[length:100%_8px] opacity-30" />
          <span className="absolute left-2 top-2 h-3 w-3 border-l border-t border-cyan/70" />
          <span className="absolute right-2 top-2 h-3 w-3 border-r border-t border-cyan/70" />
          <span className="absolute bottom-2 left-2 h-3 w-3 border-b border-l border-cyan/70" />
          <span className="absolute bottom-2 right-2 h-3 w-3 border-b border-r border-cyan/70" />
        </div>

        <AnimatePresence>
          {pinging && status === "ready" && (
            <motion.div
              key={Date.now()}
              initial={{ opacity: 1 }}
              animate={{ opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.2 }}
              className="pointer-events-none absolute right-3 top-3 flex items-center gap-1.5"
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-cognitive-ping rounded-full bg-cyan" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-cyan" />
              </span>
              <span className="text-[10px] uppercase tracking-[0.2em] text-cyan/90">ping</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="mt-3 flex items-center justify-between px-1">
        <div>
          <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">{statusLabel[status]}</p>
          <p className="mt-0.5 text-xs font-medium text-foreground/90">
            {status === "ready" ? <>Reading: <span className="text-cyan">{lastEmotion}</span></> : status === "denied" ? "Enable camera or use Demo Mode" : "—"}
          </p>
        </div>
        <div className={`h-2 w-2 rounded-full ${status === "ready" ? "bg-cyan animate-glow-pulse" : "bg-muted-foreground/40"}`} />
      </div>
    </motion.div>
  );
}
