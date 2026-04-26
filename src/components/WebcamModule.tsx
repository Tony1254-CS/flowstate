import { useEffect, useRef, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import * as faceapi from "face-api.js";
import type { Emotion } from "@/lib/cognitive";

const MODEL_URL = "https://justadudewhohacks.github.io/face-api.js/models";
const CALIBRATION_MS = 4000;

interface Props {
  enabled: boolean;
  demoMode: boolean;
  paused?: boolean;
  fpsCap?: 1 | 2 | 4;
  onScores: (scores: Partial<Record<Emotion, number>>) => void;
  onBaseline?: (baseline: Partial<Record<Emotion, number>> | null) => void;
  onMetrics?: (m: { fps: number; latency: number; faceFound: boolean }) => void;
}

type Status = "idle" | "loading-models" | "requesting-camera" | "ready" | "denied" | "error";

export function WebcamModule({ enabled, demoMode, paused = false, fpsCap = 4, onScores, onBaseline, onMetrics }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [pinging, setPinging] = useState(false);
  const [lastEmotion, setLastEmotion] = useState<string>("—");
  const [faceFound, setFaceFound] = useState(false);
  const [fps, setFps] = useState(0);
  const [latency, setLatency] = useState(0);
  const [calibrating, setCalibrating] = useState(false);
  const [calibrated, setCalibrated] = useState(false);
  const [calibProgress, setCalibProgress] = useState(0);
  const calibSamples = useRef<Record<Emotion, number>[]>([]);
  const baselineRef = useRef<Partial<Record<Emotion, number>> | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const intervalRef = useRef<number | null>(null);
  const frameCountRef = useRef(0);
  const fpsTimerRef = useRef<number | null>(null);
  const onScoresRef = useRef(onScores);
  onScoresRef.current = onScores;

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
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 480, height: 360, facingMode: "user" },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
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
    return () => {
      cancelled = true;
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, demoMode]);

  function cleanup() {
    if (intervalRef.current) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (fpsTimerRef.current) {
      window.clearInterval(fpsTimerRef.current);
      fpsTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }

  // FPS aggregator
  useEffect(() => {
    if (status !== "ready") return;
    fpsTimerRef.current = window.setInterval(() => {
      setFps(frameCountRef.current);
      frameCountRef.current = 0;
    }, 1000);
    return () => {
      if (fpsTimerRef.current) window.clearInterval(fpsTimerRef.current);
    };
  }, [status]);

  // Bubble metrics up
  useEffect(() => {
    onMetrics?.({ fps, latency, faceFound });
  }, [fps, latency, faceFound, onMetrics]);

  // Inference loop or demo loop
  useEffect(() => {
    if (intervalRef.current) window.clearInterval(intervalRef.current);
    if (status !== "ready") return;
    if (paused) return;

    const tickMs = Math.max(120, Math.round(1000 / fpsCap));

    const tick = async () => {
      setPinging(true);
      window.setTimeout(() => setPinging(false), 500);

      if (demoMode) {
        const t = Date.now() / 1000;
        const cycle = Math.floor((t / 6) % 4);
        const fakes: Partial<Record<Emotion, number>>[] = [
          { neutral: 0.85, happy: 0.1 },
          { surprised: 0.55, neutral: 0.2, disgusted: 0.15 },
          { sad: 0.5, disgusted: 0.25, neutral: 0.15 },
          { fearful: 0.55, angry: 0.25, neutral: 0.1 },
        ];
        const s = fakes[cycle];
        onScoresRef.current(s);
        setFaceFound(true);
        const top = Object.entries(s).sort((a, b) => (b[1] as number) - (a[1] as number))[0];
        setLastEmotion(top?.[0] ?? "—");
        frameCountRef.current += 1;
        setLatency(8);
        return;
      }

      const v = videoRef.current;
      if (!v || v.readyState < 2) return;
      const t0 = performance.now();
      try {
        const result = await faceapi
          .detectSingleFace(v, new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.25 }))
          .withFaceExpressions();
        const ms = performance.now() - t0;
        setLatency(Math.round(ms));
        frameCountRef.current += 1;

        if (result?.expressions) {
          setFaceFound(true);
          const exp = result.expressions as unknown as Record<Emotion, number>;

          // Calibration capture
          if (calibrating) {
            calibSamples.current.push(exp);
          }

          // Apply baseline subtraction → re-normalize
          let toEmit: Partial<Record<Emotion, number>> = exp;
          if (baselineRef.current) {
            const adj: Record<string, number> = {};
            let sum = 0;
            for (const [k, val] of Object.entries(exp)) {
              const b = (baselineRef.current as Record<string, number>)[k] ?? 0;
              // Lighter subtraction (0.5x) — only damp the dominant baseline neutral
              const v2 = Math.max(0, val - b * 0.5);
              adj[k] = v2;
              sum += v2;
            }
            if (sum > 0) {
              for (const k in adj) adj[k] = adj[k] / sum;
              toEmit = adj as Partial<Record<Emotion, number>>;
            }
          }
          onScoresRef.current(toEmit);
          const top = Object.entries(toEmit).sort((a, b) => (b[1] as number) - (a[1] as number))[0];
          setLastEmotion(top?.[0] ?? "—");
        } else {
          setFaceFound(false);
        }
      } catch (e) {
        console.warn("inference error", e);
      }
    };

    intervalRef.current = window.setInterval(tick, tickMs);
    tick();
    return () => {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
    };
  }, [status, demoMode, calibrating, paused, fpsCap]);

  // Calibration progress + completion
  useEffect(() => {
    if (!calibrating) return;
    const start = performance.now();
    const id = window.setInterval(() => {
      const p = Math.min(1, (performance.now() - start) / CALIBRATION_MS);
      setCalibProgress(p);
      if (p >= 1) {
        window.clearInterval(id);
        // average samples
        const samples = calibSamples.current;
        if (samples.length >= 2) {
          const avg: Record<string, number> = {};
          for (const s of samples) {
            for (const [k, v] of Object.entries(s)) avg[k] = (avg[k] ?? 0) + v;
          }
          for (const k in avg) avg[k] = avg[k] / samples.length;
          baselineRef.current = avg as Partial<Record<Emotion, number>>;
          setCalibrated(true);
          onBaseline?.(avg as Partial<Record<Emotion, number>>);
        }
        calibSamples.current = [];
        setCalibrating(false);
      }
    }, 80);
    return () => window.clearInterval(id);
  }, [calibrating, onBaseline]);

  const startCalibration = useCallback(() => {
    if (status !== "ready" || demoMode) return;
    calibSamples.current = [];
    setCalibProgress(0);
    setCalibrating(true);
  }, [status, demoMode]);

  const resetCalibration = useCallback(() => {
    baselineRef.current = null;
    setCalibrated(false);
    onBaseline?.(null);
  }, [onBaseline]);

  const statusLabel: Record<Status, string> = {
    idle: "Camera off",
    "loading-models": "Loading neural models…",
    "requesting-camera": "Requesting camera…",
    ready: demoMode ? "Demo simulation" : faceFound ? "Live cognitive feed" : "Searching for face…",
    denied: "Camera permission blocked",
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

        {/* face-found reticle */}
        {!demoMode && status === "ready" && faceFound && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="pointer-events-none absolute left-1/2 top-1/2 h-[55%] w-[40%] -translate-x-1/2 -translate-y-1/2 rounded-[40%] border border-cyan/60"
            style={{ boxShadow: "0 0 24px color-mix(in oklab, var(--cyan) 40%, transparent)" }}
          />
        )}

        {/* "no face" hint */}
        {!demoMode && status === "ready" && !faceFound && !calibrating && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 text-center">
            <p className="inline-block rounded-full border border-amber-300/40 bg-amber-500/10 px-3 py-1 text-[10px] uppercase tracking-[0.2em] text-amber-200">
              Look into the camera
            </p>
          </div>
        )}

        {/* Calibration overlay */}
        <AnimatePresence>
          {calibrating && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/70 backdrop-blur-md"
            >
              <p className="text-[10px] uppercase tracking-[0.28em] text-cyan">Calibrating baseline</p>
              <p className="text-xs text-muted-foreground">Hold a neutral expression…</p>
              <div className="h-1.5 w-40 overflow-hidden rounded-full bg-white/10">
                <motion.div
                  className="h-full rounded-full bg-cyan"
                  style={{ boxShadow: "0 0 12px var(--cyan)" }}
                  animate={{ width: `${Math.round(calibProgress * 100)}%` }}
                  transition={{ duration: 0.1 }}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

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
              transition={{ duration: 0.6 }}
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

      {/* Status row */}
      <div className="mt-3 flex items-center justify-between px-1">
        <div>
          <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">{statusLabel[status]}</p>
          <p className="mt-0.5 text-xs font-medium text-foreground/90">
            {status === "ready" ? (
              <>
                Reading: <span className="text-cyan">{lastEmotion}</span>
                {calibrated && <span className="ml-2 text-[10px] text-muted-foreground">· calibrated</span>}
              </>
            ) : status === "denied" ? (
              "Allow camera in browser settings or use Demo Mode"
            ) : (
              "—"
            )}
          </p>
        </div>
        <div
          className={`h-2 w-2 rounded-full ${
            status === "ready" && faceFound ? "bg-cyan animate-glow-pulse" : "bg-muted-foreground/40"
          }`}
        />
      </div>

      {/* Performance monitor + calibration controls */}
      {status === "ready" && (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2">
          <div className="flex items-center gap-3 text-[10px] font-mono text-muted-foreground">
            <span title="Frames per second">
              <span className="text-cyan/80">FPS</span> {fps.toString().padStart(2, "0")}
            </span>
            <span className="h-3 w-px bg-white/10" />
            <span title="Inference latency">
              <span className="text-cyan/80">INF</span> {latency}ms
            </span>
            <span className="h-3 w-px bg-white/10" />
            <span title="Detection">
              <span className={faceFound ? "text-cyan/80" : "text-amber-300/80"}>FACE</span>{" "}
              {faceFound ? "ok" : "—"}
            </span>
          </div>
          {!demoMode && (
            <div className="flex items-center gap-1.5">
              {calibrated ? (
                <button
                  onClick={resetCalibration}
                  className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[10px] uppercase tracking-[0.18em] text-muted-foreground hover:text-foreground"
                >
                  Reset
                </button>
              ) : null}
              <button
                onClick={startCalibration}
                disabled={calibrating || !faceFound}
                className="rounded-full border border-cyan/40 bg-cyan/10 px-2.5 py-1 text-[10px] uppercase tracking-[0.18em] text-cyan transition hover:bg-cyan/20 disabled:opacity-40"
              >
                {calibrating ? "Calibrating…" : calibrated ? "Recalibrate" : "Calibrate"}
              </button>
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}
