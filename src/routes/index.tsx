import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/use-auth";
import { ThemeToggle } from "@/components/ThemeToggle";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "FlowState — Attention, understood." },
      { name: "description", content: "FlowState is a real-time learning surface. It senses focus, confusion and cognitive load, then adapts the lesson, the tutor and the teacher's view accordingly." },
      { property: "og:title", content: "FlowState — Attention, understood." },
      { property: "og:description", content: "A real-time cognitive layer for classrooms. On-device sensing. Adaptive tutoring. Teacher heatmaps." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

function Landing() {
  const { session, role } = useAuth();
  const metadataRole = session?.user.user_metadata?.app_role;
  const workspaceRole = role ?? (metadataRole === "teacher" || metadataRole === "student" ? metadataRole : null);
  const primaryHref = session
    ? (workspaceRole === "teacher" ? "/teacher" : workspaceRole === "student" ? "/learn" : "/auth")
    : "/auth";

  return (
    <div className="relative min-h-screen bg-background text-foreground overflow-x-hidden">
      <div aria-hidden className="pointer-events-none fixed inset-0 z-0 bg-hero" />
      <div aria-hidden className="pointer-events-none fixed inset-0 z-0 bg-grid opacity-40" />
      <NavBar session={!!session} primaryHref={primaryHref} />
      <Hero primaryHref={primaryHref} />
      <SignalBand />
      <LivePreview />
      <FeatureBento />
      <HowItWorks />
      <HeatmapPreview />
      <RolesSplit />
      <FooterCTA primaryHref={primaryHref} />
    </div>
  );
}

/* ---------------- Nav ---------------- */

function NavBar({ session, primaryHref }: { session: boolean; primaryHref: string }) {
  return (
    <header className="relative z-30 mx-auto max-w-7xl px-6 pt-6">
      <div className="glass flex h-14 items-center justify-between rounded-full pl-4 pr-2">
        <Link to="/" className="flex items-center gap-2.5 font-display text-[15px] font-semibold tracking-tight">
          <span
            className="h-6 w-6 rounded-md"
            style={{
              background: "var(--gradient-cyan)",
              boxShadow: "0 0 20px -4px var(--cyan-glow)",
            }}
          />
          FlowState
        </Link>
        <nav className="hidden items-center gap-7 text-[13px] text-muted-foreground md:flex">
          <a href="#system" className="transition-colors hover:text-foreground">Product</a>
          <a href="#teachers" className="transition-colors hover:text-foreground">For teachers</a>
          <a href="#students" className="transition-colors hover:text-foreground">For students</a>
          <a href="#how" className="transition-colors hover:text-foreground">How it works</a>
        </nav>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link
            to={primaryHref as any}
            className="specular ml-1 inline-flex h-9 items-center rounded-full bg-primary px-4 text-[13px] font-medium text-primary-foreground transition-transform hover:-translate-y-px"
            style={{ boxShadow: "var(--shadow-glow)" }}
          >
            {session ? "Open workspace" : "Sign in"}
          </Link>
        </div>
      </div>
    </header>
  );
}

/* ---------------- Hero ---------------- */

function Dot() {
  return <span className="h-1 w-1 rounded-full bg-primary/80" />;
}


const HERO_STATES = [
  { label: "Focused", tone: "focused", gaze: "↓4°", load: "0.32" },
  { label: "Confused", tone: "confused", gaze: "↘12°", load: "0.58" },
  { label: "Overloaded", tone: "overloaded", gaze: "↓18°", load: "0.81" },
  { label: "Stressed", tone: "stressed", gaze: "→22°", load: "0.72" },
] as const;

function useTickingState() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((v) => (v + 1) % HERO_STATES.length), 2400);
    return () => clearInterval(t);
  }, []);
  return HERO_STATES[i];
}

function Hero({ primaryHref }: { primaryHref: string }) {
  const s = useTickingState();
  const tone = `var(--state-${s.tone})`;

  return (
    <section className="relative z-10 mx-auto max-w-7xl px-6 pb-24 pt-16 sm:pt-24">
      <div className="grid items-center gap-10 lg:grid-cols-[1.35fr_1fr]">
        <div className="min-w-0">
          {/* Live sensor readout */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="glass inline-flex items-center gap-3 rounded-full px-4 py-2 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground"
          >
            <span className="inline-flex items-center gap-2">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ background: tone }} />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full" style={{ background: tone }} />
              </span>
              sensing
            </span>
            <span className="text-border">·</span>
            <span>gaze <span className="text-foreground/80">{s.gaze}</span></span>
            <span className="text-border">·</span>
            <span>load <span className="text-foreground/80 tabular-nums">{s.load}</span></span>
            <span className="text-border">·</span>
            <span style={{ color: tone }}>state {s.label.toUpperCase()}</span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.05 }}
            className="mt-7 max-w-[16ch] font-display text-[52px] font-semibold leading-[0.98] tracking-[-0.03em] text-foreground sm:text-[76px] lg:text-[96px]"
          >
            Attention,
            <br />
            <span className="text-gradient-cyan">understood.</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.15 }}
            className="mt-7 max-w-xl text-lg leading-relaxed text-muted-foreground"
          >
            FlowState is a real-time learning surface. It senses focus, confusion and cognitive load —
            then adapts the lesson, the tutor and the teacher's view accordingly.
          </motion.p>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="mt-9 flex flex-wrap items-center gap-3"
          >
            <Link
              to={primaryHref as any}
              className="specular group inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 text-[14px] font-medium text-primary-foreground transition-transform hover:-translate-y-px"
              style={{ boxShadow: "var(--shadow-glow)" }}
            >
              Enter FlowState
              <span className="transition-transform group-hover:translate-x-0.5">→</span>
            </Link>
            <Link
              to="/app"
              className="glass inline-flex h-12 items-center gap-2 rounded-full px-6 text-[14px] font-medium text-foreground transition-colors"
            >
              <span className="grid h-5 w-5 place-items-center rounded-full bg-foreground/10 text-[9px]">▶</span>
              60-second tour
            </Link>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.55 }}
            className="mt-12 flex flex-wrap items-center gap-x-8 gap-y-2 font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground"
          >
            <span className="inline-flex items-center gap-2"><Dot /> Built for classrooms</span>
            <span className="inline-flex items-center gap-2"><Dot /> On-device sensing</span>
            <span className="inline-flex items-center gap-2"><Dot /> Zero frames uploaded</span>
            <span className="inline-flex items-center gap-2"><Dot /> n ≥ 3 aggregation</span>
          </motion.div>
        </div>

        {/* Cognitive ring visual */}
        <motion.div
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, delay: 0.2 }}
          className="relative mx-auto hidden aspect-square w-full max-w-md lg:block"
        >
          <CognitiveRing tone={tone} label={s.label} />
        </motion.div>
      </div>
    </section>
  );
}

function CognitiveRing({ tone, label }: { tone: string; label: string }) {
  return (
    <div className="relative h-full w-full">
      {/* soft aura */}
      <div
        aria-hidden
        className="absolute inset-0 rounded-full blur-3xl transition-colors"
        style={{ background: `radial-gradient(circle, color-mix(in oklab, ${tone} 32%, transparent), transparent 65%)` }}
      />
      <svg viewBox="0 0 400 400" className="relative h-full w-full">
        <defs>
          <radialGradient id="core" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={tone} stopOpacity="0.35" />
            <stop offset="100%" stopColor={tone} stopOpacity="0" />
          </radialGradient>
        </defs>
        {/* concentric rings */}
        {[180, 145, 110, 78].map((r, idx) => (
          <circle
            key={r}
            cx="200"
            cy="200"
            r={r}
            fill="none"
            stroke="color-mix(in oklab, var(--foreground) 14%, transparent)"
            strokeWidth={idx === 0 ? 1 : 0.6}
            strokeDasharray={idx % 2 === 0 ? "2 6" : undefined}
          />
        ))}
        {/* animated arcs */}
        <motion.circle
          cx="200" cy="200" r="180"
          fill="none" stroke={tone} strokeWidth="1.5" strokeLinecap="round"
          strokeDasharray="180 950"
          animate={{ rotate: 360 }}
          transition={{ duration: 14, repeat: Infinity, ease: "linear" }}
          style={{ transformOrigin: "200px 200px" }}
        />
        <motion.circle
          cx="200" cy="200" r="145"
          fill="none" stroke={tone} strokeWidth="1" strokeLinecap="round"
          strokeDasharray="90 820"
          animate={{ rotate: -360 }}
          transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
          style={{ transformOrigin: "200px 200px" }}
        />
        {/* tick marks */}
        {Array.from({ length: 48 }).map((_, i) => {
          const angle = (i * 360) / 48;
          const long = i % 6 === 0;
          return (
            <line
              key={i}
              x1="200" y1="18"
              x2="200" y2={long ? 30 : 24}
              stroke="color-mix(in oklab, var(--foreground) 18%, transparent)"
              strokeWidth={long ? 1 : 0.6}
              transform={`rotate(${angle} 200 200)`}
            />
          );
        })}
        <circle cx="200" cy="200" r="78" fill="url(#core)" />
        <circle
          cx="200" cy="200" r="6"
          fill={tone}
          style={{ filter: `drop-shadow(0 0 12px ${tone})` }}
        />
        {/* live pulse */}
        <motion.circle
          cx="200" cy="200" r="6"
          fill="none" stroke={tone} strokeWidth="1.5"
          initial={{ r: 6, opacity: 0.9 }}
          animate={{ r: 56, opacity: 0 }}
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeOut" }}
        />
      </svg>
      {/* HUD chips */}
      <div className="glass absolute left-2 top-6 rounded-full px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
        4 Hz · on-device
      </div>
      <div
        className="glass absolute right-2 top-16 rounded-full px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em]"
        style={{ color: tone }}
      >
        {label}
      </div>
      <div className="glass absolute bottom-8 left-1/2 -translate-x-1/2 rounded-full px-4 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
        cognitive load · <span className="text-foreground tabular-nums">balanced</span>
      </div>
    </div>
  );
}


/* ---------------- Signal band ---------------- */

function SignalBand() {
  const stats = [
    ["4 Hz", "sensing rate"],
    ["4", "cognitive states"],
    ["0", "frames uploaded"],
    ["n ≥ 3", "aggregation floor"],
  ];
  return (
    <section className="relative z-10 mx-auto max-w-7xl px-6 pb-24">
      <div className="glass-strong grid grid-cols-2 gap-y-6 rounded-3xl px-6 py-8 sm:grid-cols-4 sm:gap-y-0 sm:px-10">
        {stats.map(([v, l], i) => (
          <div
            key={l}
            className={`flex flex-col items-start gap-1 ${i > 0 ? "sm:border-l sm:border-border sm:pl-8" : ""}`}
          >
            <div className="font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              {v}
            </div>
            <div className="text-[10px] uppercase tracking-[0.24em] text-muted-foreground">{l}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ---------------- Live preview ---------------- */

const STATES = [
  { label: "Focused", tone: "focused", caption: "Deepening the material." },
  { label: "Confused", tone: "confused", caption: "Rephrasing in plain language." },
  { label: "Overloaded", tone: "overloaded", caption: "Reducing density. Offering a pause." },
  { label: "Stressed", tone: "stressed", caption: "Slowing the pace. Suggesting a breath." },
] as const;

function LivePreview() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((v) => (v + 1) % STATES.length), 2800);
    return () => clearInterval(t);
  }, []);
  const s = STATES[i];
  const toneColor = `var(--state-${s.tone})`;

  return (
    <section className="relative z-10 mx-auto max-w-7xl px-6 pb-28">
      <SectionHeader kicker="Live" title="A lesson that responds to the reader." />
      <div className="glass-strong mt-10 grid gap-8 rounded-3xl p-6 sm:p-10 lg:grid-cols-[1.15fr_1fr]">
        <div className="glass overflow-hidden rounded-2xl">
          <div className="flex items-center gap-1.5 border-b border-border px-4 py-2.5">
            <div className="h-2.5 w-2.5 rounded-full bg-destructive/60" />
            <div className="h-2.5 w-2.5 rounded-full" style={{ background: "var(--state-confused)", opacity: 0.6 }} />
            <div className="h-2.5 w-2.5 rounded-full" style={{ background: "var(--state-focused)", opacity: 0.6 }} />
            <div className="ml-3 font-mono text-[10px] text-muted-foreground">flowstate.app / lesson</div>
          </div>
          <div className="grid grid-cols-[88px_1fr] gap-4 p-5">
            <div className="flex flex-col items-center gap-2">
              <div className="glass-inset relative flex h-20 w-20 items-center justify-center overflow-hidden rounded-xl text-3xl">
                <motion.span key={i} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.35 }}>
                  {i === 0 ? "🙂" : i === 1 ? "🤔" : i === 2 ? "😵‍💫" : "😰"}
                </motion.span>
                <span
                  className="pointer-events-none absolute inset-0 rounded-xl"
                  style={{ boxShadow: `inset 0 0 24px -4px ${toneColor}`, opacity: 0.6 }}
                />
              </div>
              <motion.div
                key={`b-${i}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-full px-2 py-0.5 text-[9px] uppercase tracking-widest"
                style={{ color: toneColor, border: `1px solid ${toneColor}`, background: `color-mix(in oklab, ${toneColor} 10%, transparent)` }}
              >
                {s.label}
              </motion.div>
            </div>
            <div className="space-y-2.5 text-[13px] leading-relaxed text-foreground/80">
              <p>The mitochondrion is often called the powerhouse of the cell because it generates most of the ATP through oxidative phosphorylation.</p>
              <motion.p
                key={`p-${i}`}
                initial={false}
                animate={{
                  backgroundColor:
                    i === 1 || i === 2 ? `color-mix(in oklab, ${toneColor} 14%, transparent)` : "rgba(0,0,0,0)",
                }}
                transition={{ duration: 0.5 }}
                className="-mx-1.5 rounded-md px-1.5 py-0.5"
              >
                Electrons flow along the inner-membrane chain, pumping protons and creating an electrochemical gradient.
              </motion.p>
              <p className="text-muted-foreground">The gradient drives ATP synthase to phosphorylate ADP into ATP.</p>
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-center">
          <div className="text-[10px] uppercase tracking-[0.24em] text-muted-foreground">Adaptive response</div>
          <motion.div
            key={`badge-${i}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-3 inline-flex items-center gap-3"
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: toneColor, boxShadow: `0 0 14px ${toneColor}` }} />
            <span className="font-display text-2xl font-semibold tracking-tight">{s.label}</span>
          </motion.div>
          <motion.p
            key={`d-${i}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="mt-5 max-w-md text-lg leading-relaxed text-foreground/80"
          >
            {s.caption}
          </motion.p>
          <div className="mt-8 flex gap-1.5">
            {STATES.map((_, idx) => (
              <div
                key={idx}
                className="h-[3px] rounded-full transition-all"
                style={{
                  width: idx === i ? 32 : 14,
                  background: idx === i ? "var(--cyan)" : "color-mix(in oklab, var(--foreground) 15%, transparent)",
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------- Bento ---------------- */

function FeatureBento() {
  const items = [
    {
      t: "On-device sensing",
      d: "Webcam expression, gaze and head pose sampled four times a second, entirely inside the browser.",
      span: "sm:col-span-2 sm:row-span-2",
    },
    {
      t: "Adaptive tutor",
      d: "A retrieval-grounded assistant that expands when you're focused and simplifies when you're not.",
      span: "",
    },
    {
      t: "Confusion heatmaps",
      d: "The exact paragraph — or the exact fifteen seconds of video — where a class loses focus.",
      span: "sm:col-span-2",
    },
    {
      t: "Spaced review, automatic",
      d: "Every moment of friction becomes tomorrow's review card. No decks to build.",
      span: "",
    },
    {
      t: "Verified enrollment",
      d: "Transaction-matched classroom access. One payment ID, one seat, no ambiguity.",
      span: "",
    },
    {
      t: "Private by construction",
      d: "Only the derived state is stored. Aggregates require at least three students to display.",
      span: "sm:col-span-2",
    },
  ];
  return (
    <section id="system" className="relative z-10 mx-auto max-w-7xl px-6 pb-28">
      <SectionHeader kicker="The system" title="A cognitive layer over your classroom." />
      <div className="mt-10 grid auto-rows-[minmax(180px,auto)] gap-3 sm:grid-cols-3">
        {items.map((it, idx) => (
          <motion.div
            key={it.t}
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.5, delay: idx * 0.05 }}
            className={`glass specular flex flex-col rounded-2xl p-6 ${it.span}`}
          >
            <div className="mt-auto">
              <div className="font-display text-lg font-semibold tracking-tight">{it.t}</div>
              <div className="mt-2 text-sm leading-relaxed text-muted-foreground">{it.d}</div>
            </div>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

function SectionHeader({ kicker, title }: { kicker: string; title: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.5 }}
    >
      <div className="text-[10px] uppercase tracking-[0.28em] text-primary">{kicker}</div>
      <h2 className="mt-4 max-w-3xl font-display text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">
        {title}
      </h2>
    </motion.div>
  );
}

/* ---------------- How it works ---------------- */

function HowItWorks() {
  const steps = [
    { n: "01", t: "Sense", d: "Facial signal, gaze and head pose sampled locally, four times a second." },
    { n: "02", t: "Interpret", d: "Hysteresis-gated mapping into Focused, Confused, Overloaded, Stressed." },
    { n: "03", t: "Adapt", d: "Tutor tone, pacing and density shift; a breath overlay is offered on spikes." },
    { n: "04", t: "Review", d: "Struggles roll up into spaced-repetition cards and class-wide heatmaps." },
  ];
  return (
    <section id="how" className="relative z-10 mx-auto max-w-7xl px-6 pb-28">
      <SectionHeader kicker="How it works" title="Four loops running in parallel." />
      <div className="mt-10 grid gap-3 md:grid-cols-4">
        {steps.map((s, i) => (
          <motion.div
            key={s.t}
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.5, delay: i * 0.06 }}
            className="glass rounded-2xl p-6"
          >
            <div className="font-mono text-[11px] tracking-widest text-primary">{s.n}</div>
            <div className="mt-4 font-display text-xl font-semibold tracking-tight">{s.t}</div>
            <div className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.d}</div>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

/* ---------------- Heatmap preview ---------------- */

const HEATMAP_CELLS = [
  4, 8, 6, 12, 9, 15, 18, 11, 7, 16, 28, 42,
  58, 71, 66, 53, 39, 24, 14, 10, 8, 12, 6, 5,
].map((t, i) => ({ i, t }));

function HeatmapPreview() {
  return (
    <section className="relative z-10 mx-auto max-w-7xl px-6 pb-28">
      <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.25fr]">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
        >
          <div className="text-[10px] uppercase tracking-[0.28em] text-primary">Teacher view</div>
          <h2 className="mt-4 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            Confusion, made visible.
          </h2>
          <p className="mt-5 max-w-md leading-relaxed text-muted-foreground">
            Every cell is a fifteen-second window of your video or a paragraph of your text.
            The redder the cell, the more the class stalled. You know exactly what to rewrite —
            no more guessing which slide broke the room.
          </p>
          <ul className="mt-6 space-y-2.5 text-sm text-foreground/80">
            <LegendRow color="var(--state-focused)" label="The class is with you" />
            <LegendRow color="var(--state-confused)" label="Attention wavering" />
            <LegendRow color="var(--state-overloaded)" label="Rewrite candidate" />
          </ul>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="glass-strong rounded-3xl p-6 sm:p-7"
        >
          <div className="flex items-center justify-between">
            <div className="font-display text-sm font-semibold tracking-tight">Cell biology · Lecture 03</div>
            <div className="text-[10px] uppercase tracking-widest text-muted-foreground">n = 12 · 7 days</div>
          </div>
          <div className="mt-5 grid gap-1.5" style={{ gridTemplateColumns: "repeat(12, minmax(0,1fr))" }}>
            {HEATMAP_CELLS.map((c) => {
              const color =
                c.t >= 50 ? "var(--state-overloaded)"
                : c.t >= 30 ? "var(--state-confused)"
                : c.t >= 15 ? "var(--state-stressed)"
                : "var(--state-focused)";
              return (
                <motion.div
                  key={c.i}
                  initial={{ opacity: 0, scale: 0.6 }}
                  whileInView={{ opacity: Math.max(0.35, c.t / 100), scale: 1 }}
                  viewport={{ once: true }}
                  transition={{ delay: c.i * 0.02 }}
                  title={`Window ${c.i + 1}: ${c.t}% friction`}
                  className="h-11 rounded-md"
                  style={{ background: color }}
                />
              );
            })}
          </div>
          <div className="mt-5 text-[11px] leading-relaxed text-muted-foreground">
            Windows 12–17 show sustained confusion — a suggested rewrite is ready in your inbox.
          </div>
        </motion.div>
      </div>
    </section>
  );
}

function LegendRow({ color, label }: { color: string; label: string }) {
  return (
    <li className="flex items-center gap-3">
      <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} />
      {label}
    </li>
  );
}

/* ---------------- Roles ---------------- */

function RolesSplit() {
  return (
    <section className="relative z-10 mx-auto max-w-7xl px-6 pb-28">
      <div className="grid gap-4 md:grid-cols-2">
        <RoleCard
          id="students"
          kicker="For students"
          title="A tutor that notices."
          copy="Adaptive pacing, plain-language rephrasing on demand, and a review pack built from your actual struggles — not a generic deck."
          cta="Start learning"
        />
        <RoleCard
          id="teachers"
          kicker="For teachers"
          title="See the room think."
          copy="Live cognitive board, per-student progress, skip and re-watch analytics, and revenue-verified rosters — all in one surface."
          cta="Start teaching"
        />
      </div>
    </section>
  );
}

function RoleCard({ id, kicker, title, copy, cta }: { id: string; kicker: string; title: string; copy: string; cta: string }) {
  return (
    <Link
      id={id}
      to="/auth"
      className="glass-strong specular group relative overflow-hidden rounded-3xl p-8"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full blur-3xl transition-opacity"
        style={{ background: "color-mix(in oklab, var(--cyan) 22%, transparent)" }}
      />
      <div className="relative">
        <div className="text-[10px] uppercase tracking-[0.28em] text-primary">{kicker}</div>
        <div className="mt-4 font-display text-2xl font-semibold tracking-tight sm:text-3xl">{title}</div>
        <div className="mt-3 max-w-md text-muted-foreground">{copy}</div>
        <div className="mt-8 inline-flex items-center gap-2 text-sm font-medium text-primary transition-transform group-hover:translate-x-1">
          {cta} <span>→</span>
        </div>
      </div>
    </Link>
  );
}

/* ---------------- Footer ---------------- */

function FooterCTA({ primaryHref }: { primaryHref: string }) {
  return (
    <footer className="relative z-10 border-t border-border">
      <div className="mx-auto max-w-7xl px-6 pb-14 pt-20">
        <div className="glass-strong flex flex-col items-start justify-between gap-6 rounded-3xl p-10 md:flex-row md:items-center">
          <div>
            <div className="max-w-xl font-display text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
              Learning that senses you back.
            </div>
            <div className="mt-3 text-sm text-muted-foreground">
              Free while in preview. No frames leave the browser.
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to={primaryHref as any}
              className="specular inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-[13px] font-medium text-primary-foreground"
              style={{ boxShadow: "var(--shadow-glow)" }}
            >
              Enter FlowState →
            </Link>
            <a
              href="/DOCUMENTATION.md"
              className="glass inline-flex h-11 items-center gap-2 rounded-full px-5 text-[13px] font-medium text-foreground/85"
            >
              Read the paper
            </a>
          </div>
        </div>
        <div className="mt-10 flex flex-col items-center justify-between gap-3 text-[11px] uppercase tracking-[0.22em] text-muted-foreground md:flex-row">
          <div className="flex items-center gap-2">
            <span
              className="h-4 w-4 rounded"
              style={{ background: "var(--gradient-cyan)", boxShadow: "0 0 14px -4px var(--cyan-glow)" }}
            />
            FlowState · Cognitive Flow Engine
          </div>
          <div>© {new Date().getFullYear()} · Adaptive learning, made honest.</div>
        </div>
      </div>
    </footer>
  );
}
