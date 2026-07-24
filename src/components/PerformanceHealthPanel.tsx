import { motion } from "framer-motion";
import { Activity, Gauge, Cpu, ScanFace, Heart } from "lucide-react";
import type { CognitiveSession } from "@/lib/cognitive-store";
import { STATE_META } from "@/lib/cognitive";

interface Props {
  session: CognitiveSession;
  fps: number;
  latency: number;
  faceFound: boolean;
  sensitivity: number;
  setSensitivity: (n: number) => void;
  feedback: { up: number; down: number };
}

/**
 * Computes a 0..100 "cognitive health" score from session metrics.
 * Higher = more time in flow, fewer stress/overload incidents.
 */
function healthScore(s: CognitiveSession): number {
  const total = Math.max(1, s.totalSeconds);
  const focusRatio = s.metrics.focusedTime / total;
  const stressRatio = (s.metrics.stressedTime + s.metrics.overloadedTime * 0.6) / total;
  const raw = focusRatio * 100 - stressRatio * 60;
  return Math.max(0, Math.min(100, Math.round(raw + 40))); // baseline 40
}

export function PerformanceHealthPanel({ session, fps, latency, faceFound, sensitivity, setSensitivity, feedback }: Props) {
  const score = healthScore(session);
  const meta = STATE_META[session.state];
  const faceRate = session.metrics.framesIngested > 0
    ? Math.min(100, Math.round((session.metrics.framesIngested / Math.max(1, session.totalSeconds * 2)) * 100))
    : 0;

  // health color
  const healthColor = score > 70 ? "var(--state-focused)" : score > 45 ? "var(--state-confused)" : "var(--state-stressed)";

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass relative overflow-hidden rounded-2xl p-5"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity className="h-3.5 w-3.5 text-cyan" />
          <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Performance & Health</p>
        </div>
        <span className="font-mono text-[10px] text-muted-foreground">live</span>
      </div>

      {/* Health score ring */}
      <div className="mt-4 flex items-center gap-4">
        <div className="relative h-20 w-20 shrink-0">
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
            <circle cx="50" cy="50" r="42" stroke="rgba(255,255,255,0.06)" strokeWidth="8" fill="none" />
            <motion.circle
              cx="50"
              cy="50"
              r="42"
              stroke={healthColor}
              strokeWidth="8"
              strokeLinecap="round"
              fill="none"
              strokeDasharray={2 * Math.PI * 42}
              initial={{ strokeDashoffset: 2 * Math.PI * 42 }}
              animate={{ strokeDashoffset: 2 * Math.PI * 42 * (1 - score / 100) }}
              transition={{ duration: 0.8, ease: "easeOut" }}
              style={{ filter: `drop-shadow(0 0 6px ${healthColor})` }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <Heart className="h-3 w-3" style={{ color: healthColor }} />
            <p className="mt-0.5 font-mono text-lg font-semibold" style={{ color: healthColor }}>{score}</p>
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Cognitive health</p>
          <p className="mt-0.5 text-sm font-medium" style={{ color: meta.color }}>
            {meta.label}
          </p>
          <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
            Confidence{" "}
            <span className="font-mono text-foreground/80">{(session.confidence * 100).toFixed(0)}%</span> · Frames{" "}
            <span className="font-mono text-foreground/80">{session.metrics.framesIngested}</span>
          </p>
        </div>
      </div>

      {/* Live metrics row */}
      <div className="mt-4 grid grid-cols-3 gap-2">
        <Metric icon={<Gauge className="h-3 w-3" />} label="FPS" value={fps.toString().padStart(2, "0")} good={fps >= 2} />
        <Metric icon={<Cpu className="h-3 w-3" />} label="INF" value={`${latency}ms`} good={latency > 0 && latency < 250} />
        <Metric icon={<ScanFace className="h-3 w-3" />} label="FACE" value={faceFound ? `${faceRate}%` : "—"} good={faceFound} />
      </div>

      {/* Sensitivity control */}
      <div className="mt-4">
        <div className="flex items-center justify-between">
          <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Sensitivity</p>
          <span className="font-mono text-[10px] text-cyan">{sensitivity.toFixed(2)}×</span>
        </div>
        <input
          type="range"
          min="0.5"
          max="2.5"
          step="0.05"
          value={sensitivity}
          onChange={(e) => setSensitivity(parseFloat(e.target.value))}
          className="mt-2 h-1 w-full cursor-pointer appearance-none rounded-full bg-foreground/10 accent-cyan"
        />
        <div className="mt-1 flex justify-between text-[9px] uppercase tracking-[0.18em] text-muted-foreground/70">
          <span>steady</span>
          <span>reactive</span>
        </div>
      </div>

      {/* Suggestion feedback summary */}
      <div className="mt-4 flex items-center justify-between rounded-xl border border-border/60 bg-foreground/5 px-3 py-2">
        <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Suggestion feedback</p>
        <div className="flex items-center gap-3 font-mono text-[11px]">
          <span className="text-cyan">▲ {feedback.up}</span>
          <span className="text-amber-300/80">▼ {feedback.down}</span>
        </div>
      </div>
    </motion.div>
  );
}

function Metric({ icon, label, value, good }: { icon: React.ReactNode; label: string; value: string; good: boolean }) {
  return (
    <div className="rounded-xl border border-border/60 bg-foreground/5 p-2.5">
      <div className={`flex items-center gap-1 text-[9px] uppercase tracking-[0.18em] ${good ? "text-cyan/80" : "text-amber-300/80"}`}>
        {icon}
        <span>{label}</span>
      </div>
      <p className="mt-1 font-mono text-sm text-foreground/95">{value}</p>
    </div>
  );
}
