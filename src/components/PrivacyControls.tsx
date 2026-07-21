import { motion } from "framer-motion";
import { ShieldCheck, Pause, Play, Trash2, Gauge } from "lucide-react";

interface Props {
  sensingPaused: boolean;
  onTogglePause: () => void;
 fpsCap: 1 | 2 | 4 | 6;
 onChangeFps: (n: 1 | 2 | 4 | 6) => void;
  onWipeData: () => void;
  framesIngested: number;
}

/**
 * Privacy & performance controls. Everything stays on-device — these toggles
 * just make that visible and give the user real switches to pull.
 */
export function PrivacyControls({
  sensingPaused,
  onTogglePause,
  fpsCap,
  onChangeFps,
  onWipeData,
  framesIngested,
}: Props) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass relative overflow-hidden rounded-2xl p-5"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-3.5 w-3.5 text-cyan" />
          <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
            Privacy & Performance
          </p>
        </div>
        <span className="font-mono text-[10px] text-muted-foreground">on-device</span>
      </div>

      <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
        Every frame is processed locally in your browser. Nothing is uploaded, recorded, or shared.
      </p>

      <div className="mt-4 grid gap-2">
        <button
          onClick={onTogglePause}
          className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs transition ${
            sensingPaused
              ? "border-amber-300/40 bg-amber-500/10 text-amber-200"
              : "border-white/10 bg-white/[0.03] text-foreground/85 hover:bg-white/[0.06]"
          }`}
        >
          <span className="flex items-center gap-2">
            {sensingPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            <span className="font-medium">
              {sensingPaused ? "Resume cognitive sensing" : "Pause cognitive sensing"}
            </span>
          </span>
          <span className="text-[10px] uppercase tracking-[0.18em] opacity-70">
            {sensingPaused ? "paused" : "active"}
          </span>
        </button>

        <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs text-foreground/85">
              <Gauge className="h-3.5 w-3.5 text-cyan" />
              <span className="font-medium">Inference rate</span>
            </span>
            <div className="flex items-center gap-1">
              {([1, 2, 4] as const).map((n) => (
                <button
                  key={n}
                  onClick={() => onChangeFps(n)}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-mono transition ${
                    fpsCap === n
                      ? "bg-cyan/15 text-cyan"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {n}fps
                </button>
              ))}
            </div>
          </div>
          <p className="mt-1.5 text-[10px] leading-snug text-muted-foreground/80">
            Lower rate = less CPU + battery, slower reactions. 4fps is default.
          </p>
        </div>

        <button
          onClick={onWipeData}
          className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-left text-xs text-foreground/85 transition hover:border-amber-300/40 hover:bg-amber-500/5 hover:text-amber-200"
        >
          <span className="flex items-center gap-2">
            <Trash2 className="h-3.5 w-3.5" />
            <span className="font-medium">Wipe session data</span>
          </span>
          <span className="font-mono text-[10px] text-muted-foreground">
            {framesIngested} frames
          </span>
        </button>
      </div>
    </motion.div>
  );
}
