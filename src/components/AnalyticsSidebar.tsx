import { motion } from "framer-motion";
import { Area, AreaChart, ResponsiveContainer, XAxis, YAxis, Tooltip } from "recharts";
import type { CognitiveSession } from "@/lib/cognitive-store";
import { STATE_META, formatStreak } from "@/lib/cognitive";

export function AnalyticsSidebar({ session, onExport }: { session: CognitiveSession; onExport: () => void }) {
  const { metrics, timeline, totalSeconds, state } = session;

  const stateValue: Record<string, number> = { focused: 4, confused: 3, overloaded: 2, stressed: 1 };
  const data = timeline.slice(-60).map((e) => ({ t: e.t, v: stateValue[e.state] ?? 0, state: e.state }));

  const total = Math.max(1, totalSeconds);
  const distribution = [
    { key: "focused", label: "Focused", val: metrics.focusedTime, color: "var(--state-focused)" },
    { key: "confused", label: "Confused", val: metrics.confusedTime, color: "var(--state-confused)" },
    { key: "overloaded", label: "Overloaded", val: metrics.overloadedTime, color: "var(--state-overloaded)" },
    { key: "stressed", label: "Stressed", val: metrics.stressedTime, color: "var(--state-stressed)" },
  ];

  return (
    <aside className="flex flex-col gap-4">
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-2xl p-5">
        <div className="flex items-center justify-between">
          <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Session Timeline</p>
          <p className="font-mono text-xs text-muted-foreground">{formatStreak(totalSeconds)}</p>
        </div>
        <div className="mt-3 h-32">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="ga" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="oklch(0.82 0.15 195)" stopOpacity={0.6} />
                  <stop offset="100%" stopColor="oklch(0.82 0.15 195)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="t" hide />
              <YAxis domain={[0, 4]} hide />
              <Tooltip
                contentStyle={{ background: "rgba(20,20,28,0.9)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 12, fontSize: 12 }}
                labelFormatter={(t) => `t=${t}s`}
                formatter={(_v, _n, p: { payload?: { state?: string } }) => [p?.payload?.state ?? "", "state"]}
              />
              <Area type="monotone" dataKey="v" stroke="oklch(0.82 0.15 195)" strokeWidth={1.6} fill="url(#ga)" isAnimationActive />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>now</span>
          <span style={{ color: STATE_META[state].color }}>{STATE_META[state].label}</span>
        </div>
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="glass rounded-2xl p-5">
        <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Cognitive Distribution</p>
        <div className="mt-3 space-y-2.5">
          {distribution.map((d) => {
            const pct = (d.val / total) * 100;
            return (
              <div key={d.key}>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-foreground/80">{d.label}</span>
                  <span className="font-mono text-muted-foreground">{pct.toFixed(0)}%</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-foreground/5">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 0.6 }}
                    className="h-full rounded-full"
                    style={{ background: d.color, boxShadow: `0 0 14px ${d.color}` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="glass rounded-2xl p-5">
        <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Cognitive Fingerprint</p>
        <dl className="mt-3 grid grid-cols-2 gap-3">
          <Stat label="Longest focus" value={formatStreak(metrics.longestFocus)} />
          <Stat label="Confusion spikes" value={String(metrics.confusionSpikes)} />
          <Stat label="Overload events" value={String(metrics.overloadEvents)} />
          <Stat label="Stress events" value={String(metrics.stressEvents)} />
        </dl>
        <button
          onClick={onExport}
          className="mt-5 w-full rounded-xl bg-gradient-to-r from-[oklch(0.82_0.15_195)] to-[oklch(0.78_0.16_220)] px-4 py-2.5 text-sm font-medium text-background transition hover:opacity-95"
        >
          Export Cognitive Fingerprint
        </button>
      </motion.div>
    </aside>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border/60 bg-foreground/5 p-3">
      <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{label}</p>
      <p className="mt-1 font-mono text-base text-foreground/95">{value}</p>
    </div>
  );
}
