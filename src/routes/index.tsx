import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { NeuralBackground } from "@/components/NeuralBackground";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "FlowState — Adaptive Learning Begins with Awareness" },
      { name: "description", content: "FlowState is a real-time Cognitive Flow Engine. It senses your focus, confusion and stress through your webcam and adapts the learning interface to keep you in flow." },
      { property: "og:title", content: "FlowState — Cognitive Flow Engine for Adaptive Learning" },
      { property: "og:description", content: "Adaptive Learning Begins with Awareness. A research-grade interface that adapts in real time to your cognitive state." },
    ],
  }),
  component: Landing,
});

function Section({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`relative mx-auto w-full max-w-6xl px-6 py-24 md:py-32 ${className}`}>{children}</section>;
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <div className="inline-flex items-center gap-2 rounded-full border border-white/8 bg-white/[0.03] px-3 py-1 text-[10px] uppercase tracking-[0.28em] text-muted-foreground backdrop-blur">
      <span className="h-1 w-1 rounded-full bg-cyan animate-glow-pulse" />
      {children}
    </div>
  );
}

function Landing() {
  return (
    <main className="relative min-h-screen overflow-x-hidden bg-background text-foreground">
      {/* Header */}
      <header className="sticky top-0 z-30">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="relative flex h-7 w-7 items-center justify-center">
              <span className="absolute inset-0 rounded-md bg-gradient-to-br from-cyan to-[oklch(0.78_0.16_220)] opacity-90" />
              <span className="relative h-1.5 w-1.5 rounded-full bg-background" />
            </span>
            <span className="text-sm font-semibold tracking-tight">FlowState</span>
          </Link>
          <nav className="hidden items-center gap-7 text-xs text-muted-foreground md:flex">
            <a href="#how" className="transition hover:text-foreground">How it works</a>
            <a href="#demo" className="transition hover:text-foreground">Live demo</a>
            <a href="#fingerprint" className="transition hover:text-foreground">Fingerprint</a>
            <a href="#stack" className="transition hover:text-foreground">Stack</a>
          </nav>
          <Link
            to="/app"
            className="group relative inline-flex items-center gap-2 rounded-full bg-foreground px-4 py-2 text-xs font-medium text-background transition hover:opacity-90"
          >
            Launch app <span aria-hidden>→</span>
          </Link>
        </div>
      </header>

      {/* HERO */}
      <Section className="!pt-12 md:!pt-20">
        <div className="absolute inset-0 -z-10 bg-hero" />
        <div className="absolute inset-0 -z-10 bg-grid" />
        <div className="absolute inset-0 -z-10">
          <NeuralBackground density={70} />
        </div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }} className="text-center">
          <Eyebrow>Cognitive Flow Engine · v0.1</Eyebrow>
          <h1 className="mx-auto mt-6 max-w-4xl text-5xl font-semibold leading-[1.05] tracking-tight md:text-7xl">
            Adaptive learning begins with{" "}
            <span className="text-gradient-aurora">awareness</span>.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground md:text-lg">
            FlowState reads your cognitive state through your webcam — focus, confusion, overload, stress — and quietly reshapes the interface to keep your mind in flow.
          </p>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/app"
              className="group inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-cyan to-[oklch(0.78_0.16_220)] px-6 py-3 text-sm font-medium text-background ring-glow transition hover:scale-[1.02]"
            >
              Begin a session <span className="transition group-hover:translate-x-0.5" aria-hidden>→</span>
            </Link>
            <a href="#demo" className="rounded-full border border-white/10 bg-white/[0.03] px-6 py-3 text-sm font-medium text-foreground/90 backdrop-blur transition hover:bg-white/[0.06]">
              See it adapt live
            </a>
          </div>

          <p className="mt-8 text-[11px] uppercase tracking-[0.28em] text-muted-foreground">
            Sense · Interpret · Adapt · Learn
          </p>
        </motion.div>

        {/* hero device */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, delay: 0.3 }}
          className="relative mx-auto mt-20 max-w-5xl"
        >
          <div className="glass-strong relative overflow-hidden rounded-[28px] p-2">
            <div className="rounded-[22px] border border-white/8 bg-[oklch(0.13_0.005_260)] p-6 md:p-10">
              <div className="grid gap-6 md:grid-cols-[1fr_280px]">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-cyan animate-glow-pulse" />
                    <p className="text-[10px] uppercase tracking-[0.28em] text-muted-foreground">Lesson 04 · Computational Thinking</p>
                  </div>
                  <h3 className="mt-3 text-3xl font-semibold tracking-tight text-gradient-cyan md:text-4xl">Recursion</h3>
                  <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-foreground/80">
                    A function calls itself with a smaller version of the same problem, peeling one layer at a time until it reaches a base case it can answer directly.
                  </p>
                  <pre className="mt-5 overflow-x-auto rounded-xl border border-white/8 bg-black/40 p-4 font-mono text-[12px] leading-relaxed text-cyan/90">
{`function factorial(n) {
  if (n === 0) return 1;
  return n * factorial(n - 1);
}`}
                  </pre>
                </div>
                <div className="space-y-3">
                  <div className="glass relative overflow-hidden rounded-2xl p-3">
                    <div className="aspect-[4/3] rounded-xl bg-[radial-gradient(ellipse_at_center,_color-mix(in_oklab,_var(--cyan)_22%,_transparent),_transparent_60%)]">
                      <div className="flex h-full items-center justify-center">
                        <div className="h-12 w-12 rounded-full border border-cyan/30 bg-cyan/10 ring-glow animate-glow-pulse" />
                      </div>
                    </div>
                    <div className="mt-2 flex items-center justify-between px-1">
                      <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Live feed</p>
                      <span className="h-2 w-2 rounded-full bg-cyan animate-glow-pulse" />
                    </div>
                  </div>
                  <div className="glass rounded-2xl p-4">
                    <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Flow Streak</p>
                    <p className="mt-1 font-mono text-2xl text-gradient-cyan">04:32</p>
                  </div>
                  <div className="glass rounded-2xl p-4">
                    <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">State</p>
                    <p className="mt-1 text-sm" style={{ color: "var(--state-focused)" }}>◉ Focused</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="pointer-events-none absolute -inset-x-20 -bottom-20 h-40 bg-gradient-to-t from-cyan/10 to-transparent blur-3xl" />
        </motion.div>
      </Section>

      {/* PROBLEM */}
      <Section>
        <div className="grid gap-12 md:grid-cols-2 md:items-center">
          <div>
            <Eyebrow>The problem</Eyebrow>
            <h2 className="mt-5 text-4xl font-semibold tracking-tight md:text-5xl">
              Software doesn't notice when your mind is somewhere else.
            </h2>
          </div>
          <div className="space-y-6 text-[15px] leading-relaxed text-muted-foreground">
            <p>Static interfaces deliver the same lesson to a confused beginner and a focused expert. Every learner adapts to the software — never the other way around.</p>
            <p>Cognitive overload, frustration and silent disengagement go unmeasured. By the time a quiz reveals it, the moment is gone.</p>
            <p className="text-foreground/90">FlowState closes the loop. The interface listens, then responds.</p>
          </div>
        </div>
      </Section>

      {/* HOW IT WORKS */}
      <Section className="!py-32" >
        <div id="how" />
        <div className="text-center">
          <Eyebrow>How FlowState works</Eyebrow>
          <h2 className="mx-auto mt-5 max-w-3xl text-4xl font-semibold tracking-tight md:text-5xl">A four-step loop, running silently every two seconds.</h2>
        </div>

        <div className="mt-16 grid gap-4 md:grid-cols-4">
          {[
            { n: "01", t: "Sense", d: "A lightweight neural model reads micro-expressions from your webcam — fully on-device." },
            { n: "02", t: "Interpret", d: "Raw emotions are mapped through a smoothed cognitive model into focused, confused, overloaded or stressed." },
            { n: "03", t: "Adapt", d: "The interface reshapes itself: density, depth, tone and pacing change to match your state." },
            { n: "04", t: "Learn", d: "You stay in flow longer. Confusion is met with explanation. Stress is met with breath." },
          ].map((s, i) => (
            <motion.div
              key={s.n}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.08 }}
              className="glass relative overflow-hidden rounded-2xl p-6"
            >
              <p className="font-mono text-[10px] tracking-[0.2em] text-cyan/80">{s.n}</p>
              <h3 className="mt-3 text-lg font-semibold tracking-tight">{s.t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.d}</p>
              <div className="pointer-events-none absolute -right-10 -top-10 h-24 w-24 rounded-full bg-cyan/10 blur-2xl" />
            </motion.div>
          ))}
        </div>
      </Section>

      {/* LIVE DEMO callout */}
      <Section>
        <div id="demo" />
        <div className="glass-strong relative overflow-hidden rounded-3xl p-10 md:p-16">
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_30%_0%,_color-mix(in_oklab,_var(--cyan)_18%,_transparent),_transparent_60%)]" />
          <div className="grid gap-10 md:grid-cols-2 md:items-center">
            <div>
              <Eyebrow>Live cognitive adaptation</Eyebrow>
              <h2 className="mt-5 text-4xl font-semibold tracking-tight md:text-5xl">Watch the interface change with your mind.</h2>
              <p className="mt-5 max-w-md text-[15px] leading-relaxed text-muted-foreground">
                Open the demo, allow your camera (or use Demo Mode), and let FlowState cycle through cognitive states. The lesson, density and tone adapt in real time.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link to="/app" className="rounded-full bg-gradient-to-r from-cyan to-[oklch(0.78_0.16_220)] px-6 py-3 text-sm font-medium text-background ring-glow transition hover:scale-[1.02]">
                  Launch live demo
                </Link>
                <Link to="/app" search={{ demo: true } as Record<string, unknown>} className="rounded-full border border-white/10 bg-white/[0.03] px-6 py-3 text-sm font-medium backdrop-blur transition hover:bg-white/[0.06]">
                  Run in Demo Mode
                </Link>
              </div>
            </div>
            <div className="grid gap-3">
              {[
                { c: "var(--state-focused)", t: "Focused", d: "UI expands · distractions fade · streak grows" },
                { c: "var(--state-confused)", t: "Confused", d: "Explain Mode opens · choose your level" },
                { c: "var(--state-overloaded)", t: "Overloaded", d: "Density drops · ideas chunked one-at-a-time" },
                { c: "var(--state-stressed)", t: "Stressed", d: "Breathing overlay · calming gradient" },
              ].map((s, i) => (
                <motion.div
                  key={s.t}
                  initial={{ opacity: 0, x: 20 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.08 }}
                  className="glass flex items-center gap-4 rounded-2xl p-4"
                >
                  <div className="h-10 w-10 shrink-0 rounded-full" style={{ background: `radial-gradient(circle, ${s.c}, transparent 70%)`, boxShadow: `0 0 24px ${s.c}` }} />
                  <div>
                    <p className="text-sm font-semibold" style={{ color: s.c }}>{s.t}</p>
                    <p className="text-xs text-muted-foreground">{s.d}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </Section>

      {/* COGNITIVE FINGERPRINT */}
      <Section>
        <div id="fingerprint" />
        <div className="grid gap-12 md:grid-cols-2 md:items-center">
          <div>
            <Eyebrow>Cognitive Fingerprint</Eyebrow>
            <h2 className="mt-5 text-4xl font-semibold tracking-tight md:text-5xl">Every learner leaves a unique signature.</h2>
            <p className="mt-5 text-[15px] leading-relaxed text-muted-foreground">
              FlowState records confusion spikes, focus duration, overload frequency and stress recovery — then synthesises them into an exportable PDF report. A research-grade snapshot of how you actually learn.
            </p>
            <ul className="mt-6 space-y-2 text-sm text-foreground/85">
              {["Timeline of cognitive transitions", "Distribution of states across the session", "Longest focus streak & recovery times", "Exportable PDF, generated locally"].map((x) => (
                <li key={x} className="flex items-center gap-2">
                  <span className="h-1 w-1 rounded-full bg-cyan" />{x}
                </li>
              ))}
            </ul>
          </div>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="glass-strong rounded-3xl p-6"
          >
            <div className="flex items-center justify-between">
              <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Session report</p>
              <p className="font-mono text-xs text-muted-foreground">12:47</p>
            </div>
            <p className="mt-2 text-2xl font-semibold tracking-tight">Cognitive Fingerprint</p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              {[
                ["Longest focus", "08:14"],
                ["Confusion spikes", "3"],
                ["Overload events", "1"],
                ["Stress events", "0"],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl border border-white/5 bg-white/[0.02] p-3">
                  <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{k}</p>
                  <p className="mt-1 font-mono text-base">{v}</p>
                </div>
              ))}
            </div>
            <div className="mt-5 space-y-2">
              {[
                ["Focused", 64, "var(--state-focused)"],
                ["Confused", 18, "var(--state-confused)"],
                ["Overloaded", 12, "var(--state-overloaded)"],
                ["Stressed", 6, "var(--state-stressed)"],
              ].map(([l, p, c]) => (
                <div key={l as string}>
                  <div className="flex justify-between text-xs">
                    <span>{l}</span><span className="font-mono text-muted-foreground">{p}%</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-white/[0.04]">
                    <div className="h-full rounded-full" style={{ width: `${p}%`, background: c as string, boxShadow: `0 0 14px ${c as string}` }} />
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </Section>

      {/* STACK */}
      <Section>
        <div id="stack" />
        <div className="text-center">
          <Eyebrow>Technology</Eyebrow>
          <h2 className="mx-auto mt-5 max-w-2xl text-4xl font-semibold tracking-tight md:text-5xl">Open models. On-device inference. Zero data exfiltration.</h2>
        </div>
        <div className="mt-12 grid gap-3 md:grid-cols-3">
          {[
            { t: "face-api.js", d: "TinyFaceDetector + FaceExpressionNet running entirely in your browser via WebGL." },
            { t: "Cognitive model", d: "Smoothed rolling-window classifier mapping 7 emotions into 4 cognitive states." },
            { t: "React + Framer Motion", d: "Physics-based transitions, glassmorphism, ambient gradient choreography." },
            { t: "Recharts", d: "Live timeline of cognitive transitions, rendered at 60fps." },
            { t: "jsPDF", d: "Client-side report generation. The fingerprint never leaves your machine." },
            { t: "TanStack Start", d: "Type-safe routing & SSR foundation built on React 19 + Vite 7." },
          ].map((s, i) => (
            <motion.div
              key={s.t}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.05 }}
              className="glass rounded-2xl p-5"
            >
              <p className="font-mono text-xs text-cyan/80">{s.t}</p>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.d}</p>
            </motion.div>
          ))}
        </div>
      </Section>

      {/* FUTURE */}
      <Section>
        <div className="glass-strong relative overflow-hidden rounded-3xl p-10 md:p-16">
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_70%_100%,_color-mix(in_oklab,_var(--state-stressed)_22%,_transparent),_transparent_60%)]" />
          <Eyebrow>Future vision</Eyebrow>
          <h2 className="mt-5 max-w-3xl text-4xl font-semibold tracking-tight md:text-5xl">A learning environment that knows you better than your last teacher did.</h2>
          <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
            Multi-modal sensing — gaze tracking, posture, voice prosody, typing cadence. Personal cognitive baselines that travel across courses. An interface that doesn't just deliver knowledge, but cultivates the conditions for it.
          </p>
          <div className="mt-8">
            <Link to="/app" className="rounded-full bg-gradient-to-r from-cyan to-[oklch(0.78_0.16_220)] px-6 py-3 text-sm font-medium text-background ring-glow transition hover:scale-[1.02]">
              Step into FlowState →
            </Link>
          </div>
        </div>
      </Section>

      <footer className="border-t border-white/5 py-10">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 text-xs text-muted-foreground">
          <p>FlowState · Cognitive Flow Engine</p>
          <p>Built with attention.</p>
        </div>
      </footer>
    </main>
  );
}
