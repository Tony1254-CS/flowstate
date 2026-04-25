import { motion, AnimatePresence } from "framer-motion";
import { ThumbsUp, ThumbsDown } from "lucide-react";
import { useState } from "react";
import { STATE_META, type CognitiveState } from "@/lib/cognitive";
import { SUGGESTIONS, type SuggestionAction } from "@/lib/suggestions";

interface Props {
  state: CognitiveState;
  confidence: number;
  onAction: (action: SuggestionAction, state: CognitiveState) => void;
  onFeedback?: (helpful: boolean, state: CognitiveState) => void;
}

export function SuggestionBanner({ state, confidence, onAction, onFeedback }: Props) {
  const s = SUGGESTIONS[state];
  const meta = STATE_META[state];
  const [voted, setVoted] = useState<null | "up" | "down">(null);
  // reset vote when state changes
  const key = state;

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={key}
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        onAnimationStart={() => setVoted(null)}
        className="glass relative flex flex-col gap-3 overflow-hidden rounded-2xl px-5 py-4 md:flex-row md:items-center md:justify-between md:gap-4"
        style={{
          borderColor: `color-mix(in oklab, ${meta.color} 35%, transparent)`,
          boxShadow: `0 0 0 1px color-mix(in oklab, ${meta.color} 25%, transparent), 0 8px 40px -12px color-mix(in oklab, ${meta.color} 30%, transparent)`,
        }}
      >
        <div
          className="pointer-events-none absolute inset-y-0 left-0 w-24"
          style={{ background: `linear-gradient(90deg, color-mix(in oklab, ${meta.color} 22%, transparent), transparent)` }}
        />
        <div className="relative flex items-start gap-4">
          <div
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
            style={{ background: `color-mix(in oklab, ${meta.color} 18%, transparent)`, color: meta.color }}
          >
            <span className="text-base">{meta.emoji}</span>
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[10px] uppercase tracking-[0.22em]" style={{ color: meta.color }}>
                {meta.label} detected
              </p>
              <span className="h-1 w-1 rounded-full bg-muted-foreground/50" />
              <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">FlowState suggests</p>
              <span className="ml-1 rounded-full border border-white/10 bg-white/[0.03] px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground">
                conf {(confidence * 100).toFixed(0)}%
              </span>
            </div>
            <p className="mt-1 text-sm font-medium text-foreground">{s.headline}</p>
            <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-muted-foreground">{s.detail}</p>
          </div>
        </div>

        <div className="relative flex shrink-0 items-center gap-2">
          {s.secondary && (
            <button
              onClick={() => onAction(s.secondary!.action, state)}
              className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] font-medium text-foreground/80 transition hover:bg-white/[0.07]"
            >
              {s.secondary.label}
            </button>
          )}
          <button
            onClick={() => onAction(s.primary.action, state)}
            className="rounded-full border px-4 py-2 text-xs font-medium transition hover:brightness-110"
            style={{
              borderColor: `color-mix(in oklab, ${meta.color} 50%, transparent)`,
              background: `color-mix(in oklab, ${meta.color} 14%, transparent)`,
              color: meta.color,
            }}
          >
            {s.primary.label}
          </button>
          {onFeedback && (
            <div className="ml-1 flex items-center gap-1 border-l border-white/5 pl-2">
              <button
                aria-label="Helpful"
                onClick={() => { setVoted("up"); onFeedback(true, state); }}
                className={`rounded-md p-1.5 transition ${voted === "up" ? "bg-cyan/15 text-cyan" : "text-muted-foreground hover:text-foreground"}`}
              >
                <ThumbsUp className="h-3.5 w-3.5" />
              </button>
              <button
                aria-label="Not helpful"
                onClick={() => { setVoted("down"); onFeedback(false, state); }}
                className={`rounded-md p-1.5 transition ${voted === "down" ? "bg-amber-500/15 text-amber-300" : "text-muted-foreground hover:text-foreground"}`}
              >
                <ThumbsDown className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
