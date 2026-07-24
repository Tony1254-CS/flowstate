import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Settings2, ChevronDown, ChevronUp, Target } from "lucide-react";
import type { Mode } from "@/components/AdaptiveLearningPanel";

export interface LearningPrefs {
  /** Free-text topic the learner wants to study, e.g. "graph algorithms in C++". */
  topic: string;
  /** A specific learning goal, e.g. "ace tomorrow's quiz on dijkstra". */
  goal: string;
  /** Default explanation level when not auto-adapted. */
  level: Mode;
  /** Whether the AI should auto-step the level down on confusion / up on flow. */
  autoAdapt: boolean;
  /** Lesson tone — gentle, neutral, or rigorous. */
  tone: "gentle" | "neutral" | "rigorous";
}

export const DEFAULT_PREFS: LearningPrefs = {
  topic: "",
  goal: "",
  level: "student",
  autoAdapt: true,
  tone: "neutral",
};

interface Props {
  prefs: LearningPrefs;
  onChange: (p: LearningPrefs) => void;
}

const LEVELS: { id: Mode; label: string }[] = [
  { id: "five", label: "5-year-old" },
  { id: "beginner", label: "Beginner" },
  { id: "student", label: "Student" },
  { id: "developer", label: "Developer" },
];

const TONES: { id: LearningPrefs["tone"]; label: string; hint: string }[] = [
  { id: "gentle", label: "Gentle", hint: "Patient · reassuring" },
  { id: "neutral", label: "Neutral", hint: "Clear · balanced" },
  { id: "rigorous", label: "Rigorous", hint: "Precise · technical" },
];

export function LearningCustomizer({ prefs, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const set = <K extends keyof LearningPrefs>(k: K, v: LearningPrefs[K]) =>
    onChange({ ...prefs, [k]: v });

  const summary = [
    prefs.topic || "Any topic",
    LEVELS.find((l) => l.id === prefs.level)?.label,
    prefs.tone,
    prefs.autoAdapt ? "auto-adapt" : "fixed",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <motion.section
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass relative overflow-hidden rounded-2xl"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left"
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-cyan/10 text-cyan">
            <Settings2 className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
              Modify learning · AI then steers by your expression
            </p>
            <p className="truncate text-sm text-foreground/90">{summary}</p>
          </div>
        </div>
        {open ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="overflow-hidden"
          >
            <div className="space-y-4 px-5 pb-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="What do you want to learn?">
                  <input
                    value={prefs.topic}
                    onChange={(e) => set("topic", e.target.value)}
                    placeholder="e.g. graph algorithms · React hooks · linear algebra"
                    className="w-full rounded-xl border border-border bg-foreground/5 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-cyan/50 focus:outline-none"
                  />
                </Field>
                <Field label="Specific goal (optional)">
                  <div className="relative">
                    <Target className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-cyan/70" />
                    <input
                      value={prefs.goal}
                      onChange={(e) => set("goal", e.target.value)}
                      placeholder="e.g. understand recursion before tomorrow"
                      className="w-full rounded-xl border border-border bg-foreground/5 py-2 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-cyan/50 focus:outline-none"
                    />
                  </div>
                </Field>
              </div>

              <Field label="Default explanation level">
                <div className="flex flex-wrap gap-1.5">
                  {LEVELS.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => set("level", l.id)}
                      className={`rounded-full border px-3 py-1 text-[11px] font-medium transition ${
                        prefs.level === l.id
                          ? "border-cyan/60 bg-cyan/15 text-cyan"
                          : "border-border bg-foreground/5 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </Field>

              <Field label="Tone">
                <div className="flex flex-wrap gap-1.5">
                  {TONES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => set("tone", t.id)}
                      className={`rounded-full border px-3 py-1 text-[11px] font-medium transition ${
                        prefs.tone === t.id
                          ? "border-cyan/60 bg-cyan/15 text-cyan"
                          : "border-border bg-foreground/5 text-muted-foreground hover:text-foreground"
                      }`}
                      title={t.hint}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </Field>

              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border/60 bg-foreground/5 p-3">
                <input
                  type="checkbox"
                  checked={prefs.autoAdapt}
                  onChange={(e) => set("autoAdapt", e.target.checked)}
                  className="h-4 w-4 cursor-pointer accent-cyan"
                />
                <div>
                  <p className="text-sm text-foreground/90">Let AI adapt level automatically</p>
                  <p className="text-[11px] text-muted-foreground">
                    On confusion → simpler · On flow → deeper · On stress → gentler
                  </p>
                </div>
              </label>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{label}</p>
      {children}
    </div>
  );
}
