import { motion } from "framer-motion";
import { formatStreak, STATE_META } from "@/lib/cognitive";
import type { CognitiveState } from "@/lib/cognitive";

export function FlowStreak({ seconds, state }: { seconds: number; state: CognitiveState }) {
  const meta = STATE_META[state];
  const focused = state === "focused";
  return (
    <motion.div
      layout
      className="glass relative flex items-center gap-4 rounded-2xl px-5 py-3"
    >
      <div className="relative">
        <div
          className="h-9 w-9 rounded-full"
          style={{
            background: `radial-gradient(circle, ${meta.color}, transparent 70%)`,
            boxShadow: focused ? `0 0 28px ${meta.color}` : `0 0 12px ${meta.color}`,
          }}
        />
        {focused && (
          <span className="absolute inset-0 animate-cognitive-ping rounded-full" style={{ background: meta.color, opacity: 0.4 }} />
        )}
      </div>
      <div>
        <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Flow Streak</p>
        <p className="font-mono text-2xl font-medium tabular-nums text-gradient-cyan">{formatStreak(seconds)}</p>
      </div>
      <div className="ml-2 hidden h-8 w-px bg-border/60 md:block" />
      <div className="hidden md:block">
        <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">State</p>
        <p className="text-sm font-medium" style={{ color: meta.color }}>{meta.label}</p>
      </div>
    </motion.div>
  );
}
