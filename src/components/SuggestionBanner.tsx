import { motion, AnimatePresence } from "framer-motion";
import { STATE_META, type CognitiveState } from "@/lib/cognitive";
import { SUGGESTIONS } from "@/lib/suggestions";

interface Props {
  state: CognitiveState;
  onAction: (state: CognitiveState) => void;
}

export function SuggestionBanner({ state, onAction }: Props) {
  const s = SUGGESTIONS[state];
  const meta = STATE_META[state];
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={state}
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="glass relative flex items-center justify-between gap-4 overflow-hidden rounded-2xl px-5 py-4"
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
          <div className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-full" style={{ background: `color-mix(in oklab, ${meta.color} 18%, transparent)`, color: meta.color }}>
            <span className="text-base">{meta.emoji}</span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <p className="text-[10px] uppercase tracking-[0.22em]" style={{ color: meta.color }}>
                {meta.label} detected
              </p>
              <span className="h-1 w-1 rounded-full bg-muted-foreground/50" />
              <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">FlowState suggests</p>
            </div>
            <p className="mt-1 text-sm font-medium text-foreground">{s.headline}</p>
            <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-muted-foreground">{s.detail}</p>
          </div>
        </div>
        <button
          onClick={() => onAction(state)}
          className="relative shrink-0 rounded-full border px-4 py-2 text-xs font-medium transition hover:brightness-110"
          style={{
            borderColor: `color-mix(in oklab, ${meta.color} 50%, transparent)`,
            background: `color-mix(in oklab, ${meta.color} 14%, transparent)`,
            color: meta.color,
          }}
        >
          {s.action}
        </button>
      </motion.div>
    </AnimatePresence>
  );
}
