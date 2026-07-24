import { motion, AnimatePresence } from "framer-motion";
import { useEffect } from "react";
import { Play, Plus, RefreshCw, Lock, Unlock } from "lucide-react";
import type { CognitiveState } from "@/lib/cognitive";
import { type VideoResource } from "@/lib/resources";

export type Mode = "beginner" | "student" | "developer" | "five";

const LESSON = {
  title: "Recursion",
  subtitle: "Lesson 04 · Computational Thinking",
  body: [
    "Recursion is when a function calls itself to solve a smaller version of the same problem. Each call peels off one layer of complexity until it reaches a base case it can answer directly.",
    "Two ingredients are required: a base case that stops the recursion, and a recursive step that moves toward that base case. Without both, the function loops forever.",
    "The classic example is computing a factorial: n! is just n × (n-1)!. The base case is 0! = 1.",
  ],
  code: `function factorial(n) {
  if (n === 0) return 1;        // base case
  return n * factorial(n - 1);  // recursive step
}`,
};

const EXPLAIN: Record<Mode, { text: string; analogy: string }> = {
  five: {
    text: "Imagine standing between two mirrors. You see yourself, then a smaller you, then a smaller you again — until you can't see anymore. Recursion is a function looking into a mirror of itself.",
    analogy: "🪞 Mirrors inside mirrors",
  },
  beginner: {
    text: "Recursion is a function that calls itself with a slightly simpler input each time. It keeps doing this until the input is small enough to answer directly — that's called the base case.",
    analogy: "📦 Opening boxes inside boxes",
  },
  student: {
    text: "Recursion solves a problem by reducing it to a smaller instance of the same problem. The recurrence relation T(n) = T(n-1) + O(1) describes the work, and the base case anchors the chain so it terminates.",
    analogy: "🪜 Climbing down a ladder, one rung at a time",
  },
  developer: {
    text: "Recursion expresses a problem inductively: T(n) = f(T(n-1)). Mind the call stack — convert tail recursion to iteration when depth grows unbounded, and memoize overlapping subproblems for O(n) instead of exponential blowup.",
    analogy: "🧠 Stack frames + memoization tradeoffs",
  },
};

interface Props {
  /** Live cognitive state — drives lesson adaptation (text density, explain mode). */
  state: CognitiveState;
  /** Stable state — drives the resource library so it doesn't churn every few seconds. */
  resourceState: CognitiveState;
  /** True if the user has locked resources to a specific state. */
  resourcesLocked: boolean;
  onToggleResourcesLock: () => void;
  onRefreshResources: () => void;
  mode: Mode;
  setMode: (m: Mode) => void;
  explainOpen: boolean;
  setExplainOpen: (o: boolean) => void;
  onPlayVideo: (v: VideoResource) => void;
  onQueueVideo: (v: VideoResource) => void;
  /** Pre-filtered list of videos for the current resourceState (already topic-filtered). */
  videos: VideoResource[];
  /** True if the user has narrowed by topic — shown as a small hint. */
  topicFiltered: boolean;
}

export function AdaptiveLearningPanel({
  state,
  resourceState,
  resourcesLocked,
  onToggleResourcesLock,
  onRefreshResources,
  mode,
  setMode,
  explainOpen,
  setExplainOpen,
  onPlayVideo,
  onQueueVideo,
  videos,
  topicFiltered,
}: Props) {
  const isFocused = state === "focused";
  const isConfused = state === "confused";
  const isOverloaded = state === "overloaded";

  // Auto-open when confused, auto-close when back in flow
  useEffect(() => {
    if (isConfused) setExplainOpen(true);
    if (isFocused) setExplainOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConfused, isFocused]);

  // Drop a level on each new confusion event
  useEffect(() => {
    if (!isConfused) return;
    setMode(
      mode === "developer" ? "student" : mode === "student" ? "beginner" : "five",
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConfused]);

  const showExplain = explainOpen || isConfused;
  const stale = resourceState !== state;

  return (
    <motion.section
      layout
      transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      className={`glass-strong relative overflow-hidden rounded-3xl p-8 md:p-12 ${isOverloaded ? "opacity-95" : ""}`}
      style={{ filter: isOverloaded ? "saturate(0.85)" : undefined }}
    >
      <motion.div layout className="relative z-10 mx-auto" animate={{ maxWidth: isFocused ? 820 : isOverloaded ? 620 : 720 }}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan animate-glow-pulse" />
            <p className="text-[10px] uppercase tracking-[0.28em] text-muted-foreground">{LESSON.subtitle}</p>
          </div>
          <button
            onClick={() => setExplainOpen(!explainOpen)}
            className={`rounded-full border px-3 py-1 text-[10px] uppercase tracking-[0.18em] transition ${
              showExplain ? "border-cyan/60 bg-cyan/15 text-cyan" : "border-border bg-foreground/5 text-muted-foreground hover:text-foreground"
            }`}
          >
            ◐ Explain Mode
          </button>
        </div>

        <motion.h2 layout className="mt-4 text-4xl font-semibold tracking-tight text-gradient-cyan md:text-5xl">
          {LESSON.title}
        </motion.h2>

        <AnimatePresence mode="wait">
          {showExplain ? (
            <motion.div
              key="explain"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.4 }}
              className="mt-8"
            >
              <div className="glass rounded-2xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs font-medium uppercase tracking-[0.22em]" style={{ color: "var(--state-confused)" }}>
                    ◐ Explain Mode {isConfused && "· auto-engaged"}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(["five", "beginner", "student", "developer"] as Mode[]).map((m) => (
                      <button
                        key={m}
                        onClick={() => setMode(m)}
                        className={`rounded-full border px-3 py-1 text-[11px] font-medium transition ${
                          mode === m ? "border-cyan/60 bg-cyan/15 text-cyan" : "border-border bg-foreground/5 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {m === "five" ? "5-year-old" : m.charAt(0).toUpperCase() + m.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>
                <motion.div key={mode} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-4 space-y-3">
                  <p className="text-base leading-relaxed text-foreground/90">{EXPLAIN[mode].text}</p>
                  <div className="flex items-center gap-2 rounded-xl border border-border/60 bg-foreground/5 px-3 py-2 text-xs text-muted-foreground">
                    <span className="text-cyan/80">analogy</span>
                    <span className="text-foreground/80">{EXPLAIN[mode].analogy}</span>
                  </div>
                  <pre className="overflow-x-auto rounded-2xl border border-border bg-foreground/10 p-5 font-mono text-[13px] leading-relaxed text-cyan/90">
                    <code>{LESSON.code}</code>
                  </pre>
                </motion.div>
              </div>
            </motion.div>
          ) : isOverloaded ? (
            <motion.div key="chunked" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-8 space-y-3">
              <p className="text-[10px] uppercase tracking-[0.22em]" style={{ color: "var(--state-overloaded)" }}>
                ◍ Reduced density · one idea at a time
              </p>
              {LESSON.body.map((p, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.15 }}
                  className="rounded-xl border border-border/60 bg-foreground/5 p-4 text-[15px] leading-relaxed text-foreground/85"
                >
                  {p}
                </motion.div>
              ))}
            </motion.div>
          ) : (
            <motion.div key="full" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-8 space-y-5 text-[17px] leading-[1.75] text-foreground/85">
              {LESSON.body.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
              <pre className="mt-6 overflow-x-auto rounded-2xl border border-border bg-foreground/10 p-5 font-mono text-[13px] leading-relaxed text-cyan/90">
                <code>{LESSON.code}</code>
              </pre>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Adaptive video resources — gated to a stable state to avoid churn */}
        {videos.length > 0 && (
          <motion.div
            layout
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="mt-8"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="h-1 w-1 rounded-full bg-cyan" />
                <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
                  Resources tuned for{" "}
                  <span className="text-foreground/90">{resourceState}</span>
                  {topicFiltered && (
                    <span className="ml-2 rounded-full border border-cyan/40 bg-cyan/10 px-1.5 py-0.5 text-[9px] text-cyan">
                      filtered by your topics
                    </span>
                  )}
                  {stale && (
                    <span className="ml-2 rounded-full border border-amber-300/30 bg-amber-500/10 px-1.5 py-0.5 text-[9px] text-amber-200">
                      stable · live state is {state}
                    </span>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={onRefreshResources}
                  disabled={!stale}
                  title="Sync resources to your current live state"
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-foreground/5 px-2 py-1 text-[10px] uppercase tracking-[0.18em] text-muted-foreground transition hover:text-foreground disabled:opacity-40"
                >
                  <RefreshCw className="h-3 w-3" />
                  Refresh
                </button>
                <button
                  onClick={onToggleResourcesLock}
                  title={resourcesLocked ? "Unlock to follow your state" : "Lock to keep this list"}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] uppercase tracking-[0.18em] transition ${
                    resourcesLocked
                      ? "border-cyan/40 bg-cyan/10 text-cyan"
                      : "border-border bg-foreground/5 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {resourcesLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                  {resourcesLocked ? "Locked" : "Unlocked"}
                </button>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {videos.map((v) => (
                <motion.div
                  key={v.url}
                  whileHover={{ y: -2 }}
                  className="glass group relative flex items-stretch gap-3 overflow-hidden rounded-2xl p-2 text-left transition hover:bg-foreground/5"
                >
                  <button
                    type="button"
                    onClick={() => onPlayVideo(v)}
                    className="relative h-20 w-32 shrink-0 overflow-hidden rounded-xl bg-foreground/10"
                    aria-label={`Play ${v.title}`}
                  >
                    <img src={v.thumb} alt="" className="h-full w-full object-cover opacity-90 transition group-hover:opacity-100" loading="lazy" />
                    <div className="absolute inset-0 flex items-center justify-center bg-foreground/5">
                      <Play className="h-5 w-5 text-cyan" fill="currentColor" />
                    </div>
                    <span className="absolute bottom-1 right-1 rounded bg-foreground/70 px-1 font-mono text-[10px] text-foreground/90">{v.duration}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onPlayVideo(v)}
                    className="min-w-0 flex-1 py-1 pr-1 text-left"
                  >
                    <p className="truncate text-sm font-medium text-foreground/95">{v.title}</p>
                    <p className="text-[11px] text-muted-foreground">{v.channel}</p>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-muted-foreground/80">{v.why}</p>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onQueueVideo(v); }}
                    title="Add to queue"
                    className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full border border-border bg-background/60 px-2 py-1 text-[10px] uppercase tracking-[0.18em] text-muted-foreground opacity-0 backdrop-blur transition hover:text-foreground group-hover:opacity-100"
                  >
                    <Plus className="h-3 w-3" />
                    Queue
                  </button>
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}

        <AnimatePresence>
          {!isFocused && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="mt-10 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"
            >
              <span className="h-1 w-1 rounded-full bg-muted-foreground/50" />
              <span>Interface adapted for your current cognitive state</span>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-cyan/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -left-20 h-72 w-72 rounded-full blur-3xl" style={{ background: "color-mix(in oklab, var(--state-stressed) 30%, transparent)" }} />
    </motion.section>
  );
}
