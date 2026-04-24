import { motion, AnimatePresence } from "framer-motion";
import { useState } from "react";
import type { CognitiveState } from "@/lib/cognitive";

type Mode = "beginner" | "student" | "developer" | "five";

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

const EXPLAIN: Record<Mode, string> = {
  five: "Imagine standing between two mirrors. You see yourself, then a smaller you, then a smaller you again — until you can't see anymore. Recursion is a function looking into a mirror of itself.",
  beginner: "Recursion is a function that calls itself with a slightly simpler input each time. It keeps doing this until the input is small enough to answer directly — that's called the base case.",
  student: "Recursion solves a problem by reducing it to a smaller instance of the same problem. The recurrence relation describes the work, and the base case anchors the chain so it terminates.",
  developer: "Recursion expresses a problem inductively: T(n) = f(T(n-1)). Mind the call stack — convert tail recursion to iteration when depth grows unbounded, and memoize overlapping subproblems for O(n) instead of exponential blowup.",
};

export function AdaptiveLearningPanel({ state }: { state: CognitiveState }) {
  const [mode, setMode] = useState<Mode>("student");
  const isFocused = state === "focused";
  const isConfused = state === "confused";
  const isOverloaded = state === "overloaded";

  return (
    <motion.section
      layout
      transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      className={`glass-strong relative overflow-hidden rounded-3xl p-8 md:p-12 ${isOverloaded ? "opacity-95" : ""}`}
      style={{ filter: isOverloaded ? "saturate(0.85)" : undefined }}
    >
      <motion.div
        layout
        className="relative z-10 mx-auto"
        animate={{ maxWidth: isFocused ? 820 : isOverloaded ? 620 : 720 }}
      >
        <div className="flex items-center gap-3">
          <span className="h-1.5 w-1.5 rounded-full bg-cyan animate-glow-pulse" />
          <p className="text-[10px] uppercase tracking-[0.28em] text-muted-foreground">{LESSON.subtitle}</p>
        </div>

        <motion.h2
          layout
          className="mt-4 text-4xl font-semibold tracking-tight text-gradient-cyan md:text-5xl"
        >
          {LESSON.title}
        </motion.h2>

        <AnimatePresence mode="wait">
          {isConfused ? (
            <motion.div
              key="explain"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.4 }}
              className="mt-8"
            >
              <div className="glass rounded-2xl p-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium uppercase tracking-[0.22em] text-state-confused" style={{ color: "var(--state-confused)" }}>
                    ◐ Explain Mode engaged
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(["five", "beginner", "student", "developer"] as Mode[]).map((m) => (
                      <button
                        key={m}
                        onClick={() => setMode(m)}
                        className={`rounded-full border px-3 py-1 text-[11px] font-medium transition ${
                          mode === m
                            ? "border-cyan/60 bg-cyan/15 text-cyan"
                            : "border-white/10 bg-white/[0.03] text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {m === "five" ? "5-year-old" : m.charAt(0).toUpperCase() + m.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>
                <motion.p
                  key={mode}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-4 text-base leading-relaxed text-foreground/90"
                >
                  {EXPLAIN[mode]}
                </motion.p>
              </div>
            </motion.div>
          ) : isOverloaded ? (
            <motion.div
              key="chunked"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="mt-8 space-y-3"
            >
              <p className="text-[10px] uppercase tracking-[0.22em]" style={{ color: "var(--state-overloaded)" }}>
                ◍ Reduced density · one idea at a time
              </p>
              {LESSON.body.map((p, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.15 }}
                  className="rounded-xl border border-white/5 bg-white/[0.02] p-4 text-[15px] leading-relaxed text-foreground/85"
                >
                  {p}
                </motion.div>
              ))}
            </motion.div>
          ) : (
            <motion.div
              key="full"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="mt-8 space-y-5 text-[17px] leading-[1.75] text-foreground/85"
            >
              {LESSON.body.map((p, i) => (
                <p key={i}>{p}</p>
              ))}

              <pre className="mt-6 overflow-x-auto rounded-2xl border border-white/8 bg-black/40 p-5 font-mono text-[13px] leading-relaxed text-cyan/90">
                <code>{LESSON.code}</code>
              </pre>
            </motion.div>
          )}
        </AnimatePresence>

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

      {/* ambient gradient corner */}
      <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-cyan/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -left-20 h-72 w-72 rounded-full bg-state-stressed/10 blur-3xl" style={{ background: "color-mix(in oklab, var(--state-stressed) 30%, transparent)" }} />
    </motion.section>
  );
}
