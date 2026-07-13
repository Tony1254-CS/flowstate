import { createFileRoute, Link } from "@tanstack/react-router";
import { motion, useScroll, useTransform } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/use-auth";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "FlowState — Learning that senses you back" },
      { name: "description", content: "Real-time attention feedback for classrooms. Teachers see exactly where students lose focus. Students get an AI tutor that adapts to their cognitive state." },
      { property: "og:title", content: "FlowState — Learning that senses you back" },
      { property: "og:description", content: "Adaptive learning powered by real-time attention sensing." },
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
    <div className="min-h-screen bg-[#05070b] text-white overflow-x-hidden">
      <NoiseOverlay />
      <BackdropOrbs />
      <NavBar session={!!session} primaryHref={primaryHref} />
      <Hero primaryHref={primaryHref} />
      <LiveDemoStrip />
      <FeatureBento />
      <HowItWorks />
      <HeatmapPreview />
      <RolesSplit />
      <TrustStrip />
      <FooterCTA primaryHref={primaryHref} />
    </div>
  );
}

/* ---------- Backdrop ---------- */

function NoiseOverlay() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 opacity-[0.035] mix-blend-overlay"
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/><feColorMatrix values='0 0 0 0 0.6 0 0 0 0 0.9 0 0 0 0 1 0 0 0 0.9 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")",
      }} />
  );
}

function BackdropOrbs() {
  const { scrollYProgress } = useScroll();
  const y1 = useTransform(scrollYProgress, [0, 1], ["0%", "40%"]);
  const y2 = useTransform(scrollYProgress, [0, 1], ["0%", "-30%"]);
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <motion.div style={{ y: y1 }} className="absolute -top-40 -left-40 w-[70vw] h-[70vw] rounded-full blur-[120px]"
        aria-hidden
        // eslint-disable-next-line react/forbid-dom-props
      >
        <div className="w-full h-full opacity-40" style={{ background: "radial-gradient(circle at 30% 30%, #22d3ee, transparent 60%)" }} />
      </motion.div>
      <motion.div style={{ y: y2 }} className="absolute top-[40vh] -right-40 w-[60vw] h-[60vw] rounded-full blur-[120px]">
        <div className="w-full h-full opacity-30" style={{ background: "radial-gradient(circle at 60% 40%, #6366f1, transparent 60%)" }} />
      </motion.div>
      <motion.div style={{ y: y1 }} className="absolute top-[110vh] left-1/3 w-[50vw] h-[50vw] rounded-full blur-[130px]">
        <div className="w-full h-full opacity-25" style={{ background: "radial-gradient(circle, #a855f7, transparent 60%)" }} />
      </motion.div>
      <ParticleMesh />
    </div>
  );
}

function ParticleMesh() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    const resize = () => {
      c.width = window.innerWidth;
      c.height = Math.max(window.innerHeight, 800);
    };
    resize();
    window.addEventListener("resize", resize);
    const N = 55;
    const pts = Array.from({ length: N }, () => ({
      x: Math.random() * c.width,
      y: Math.random() * c.height,
      vx: (Math.random() - 0.5) * 0.25,
      vy: (Math.random() - 0.5) * 0.25,
    }));
    const draw = () => {
      ctx.clearRect(0, 0, c.width, c.height);
      for (const p of pts) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0 || p.x > c.width) p.vx *= -1;
        if (p.y < 0 || p.y > c.height) p.vy *= -1;
      }
      for (let i = 0; i < N; i++) {
        for (let j = i + 1; j < N; j++) {
          const dx = pts[i].x - pts[j].x, dy = pts[i].y - pts[j].y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 140 * 140) {
            const a = 1 - Math.sqrt(d2) / 140;
            ctx.strokeStyle = `rgba(34,211,238,${a * 0.15})`;
            ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(pts[j].x, pts[j].y); ctx.stroke();
          }
        }
      }
      for (const p of pts) {
        ctx.fillStyle = "rgba(103,232,249,0.6)";
        ctx.beginPath(); ctx.arc(p.x, p.y, 1.4, 0, Math.PI * 2); ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
  }, []);
  return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full opacity-60" />;
}

/* ---------- Nav ---------- */

function NavBar({ session, primaryHref }: { session: boolean; primaryHref: string }) {
  return (
    <header className="relative z-20 max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
      <div className="flex items-center gap-2 font-semibold">
        <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-cyan-300 to-cyan-600 shadow-[0_0_20px_rgba(34,211,238,0.5)]" />
        FlowState
      </div>
      <nav className="flex items-center gap-2 sm:gap-4 text-sm">
        <a href="#features" className="text-white/60 hover:text-white hidden sm:inline">Features</a>
        <a href="#how" className="text-white/60 hover:text-white hidden sm:inline">How it works</a>
        {!session && <Link to="/app" className="text-white/60 hover:text-white">Demo</Link>}
        <Link to={primaryHref as any}
          className="px-4 py-2 rounded-lg bg-cyan-400 text-black font-semibold hover:bg-cyan-300 shadow-[0_0_25px_rgba(34,211,238,0.35)]">
          {session ? "Open workspace" : "Sign in"}
        </Link>
      </nav>
    </header>
  );
}

/* ---------- Hero ---------- */

function Hero({ primaryHref }: { primaryHref: string }) {
  return (
    <section className="relative z-10 max-w-6xl mx-auto px-6 pt-20 pb-32">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}
        className="inline-flex items-center gap-2 rounded-full border border-cyan-300/25 bg-cyan-400/[0.06] px-3 py-1 text-xs text-cyan-200">
        <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
        Cognitive-Flow Engine · Real-time attention sensing
      </motion.div>

      <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.05 }}
        className="mt-6 text-5xl sm:text-7xl lg:text-8xl font-semibold tracking-tight leading-[0.95] max-w-4xl">
        Learning that{" "}
        <span className="relative inline-block">
          <span className="bg-gradient-to-r from-cyan-200 via-cyan-400 to-blue-500 bg-clip-text text-transparent">senses</span>
          <motion.span aria-hidden
            initial={{ x: "-120%" }} animate={{ x: "220%" }}
            transition={{ duration: 2.6, repeat: Infinity, repeatDelay: 3, ease: "easeInOut" }}
            className="absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/60 to-transparent bg-clip-text text-transparent">senses</motion.span>
        </span>{" "}
        you back.
      </motion.h1>

      <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.15 }}
        className="mt-7 max-w-2xl text-lg sm:text-xl text-white/70 leading-relaxed">
        FlowState watches your focus in real time and adapts. Students get an AI tutor that switches to plain language when they're overloaded.
        Teachers see the exact paragraph — or the exact 15 seconds of video — where their class loses attention.
      </motion.p>

      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}
        className="mt-10 flex flex-wrap gap-3">
        <Link to={primaryHref as any}
          className="group inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-cyan-400 text-black font-semibold hover:bg-cyan-300 shadow-[0_0_40px_rgba(34,211,238,0.35)]">
          Get started
          <span className="transition-transform group-hover:translate-x-0.5">→</span>
        </Link>
        <Link to="/app"
          className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl border border-white/15 hover:border-cyan-300/40 hover:bg-white/[0.03] text-white/80">
          Try the solo demo
        </Link>
      </motion.div>

      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }}
        className="mt-14 grid grid-cols-2 sm:grid-cols-4 gap-6 max-w-2xl">
        {[
          ["~4×/s", "sampling"],
          ["4 states", "F · C · O · S"],
          ["0 frames", "leave browser"],
          ["n≥3", "aggregate floor"],
        ].map(([v, l]) => (
          <div key={l as string}>
            <div className="text-2xl font-semibold bg-gradient-to-r from-white to-cyan-200 bg-clip-text text-transparent">{v}</div>
            <div className="text-[11px] uppercase tracking-widest text-white/40 mt-1">{l}</div>
          </div>
        ))}
      </motion.div>
    </section>
  );
}

/* ---------- Live demo strip ---------- */

const STATES = [
  { label: "Focused", color: "emerald", desc: "Diving deeper — tutor pulls advanced examples." },
  { label: "Confused", color: "amber", desc: "Tutor switches to plain-language explanations." },
  { label: "Overloaded", color: "orange", desc: "Density drops. Breathing overlay offered." },
  { label: "Stressed", color: "red", desc: "Pace slows. Suggests a 60-second breather." },
] as const;

function LiveDemoStrip() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((v) => (v + 1) % STATES.length), 2600);
    return () => clearInterval(t);
  }, []);
  const s = STATES[i];
  const colorMap: Record<string, string> = {
    emerald: "border-emerald-400/40 bg-emerald-400/10 text-emerald-200",
    amber: "border-amber-400/40 bg-amber-400/10 text-amber-200",
    orange: "border-orange-400/40 bg-orange-400/10 text-orange-200",
    red: "border-red-400/40 bg-red-400/10 text-red-200",
  };
  return (
    <section className="relative z-10 max-w-6xl mx-auto px-6 pb-24">
      <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-100px" }}
        transition={{ duration: 0.7 }}
        className="rounded-3xl border border-white/10 bg-gradient-to-b from-white/[0.04] to-transparent p-4 sm:p-8 backdrop-blur-sm">
        <div className="grid lg:grid-cols-[1fr_1.2fr] gap-6 items-center">
          {/* Mock browser */}
          <div className="rounded-xl border border-white/10 bg-[#0a0e13] overflow-hidden shadow-2xl">
            <div className="flex items-center gap-1.5 px-3 py-2 bg-white/[0.03] border-b border-white/5">
              <div className="w-2.5 h-2.5 rounded-full bg-red-400/60" />
              <div className="w-2.5 h-2.5 rounded-full bg-amber-400/60" />
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-400/60" />
              <div className="ml-3 text-[10px] text-white/40 font-mono">flowstate.app/lesson</div>
            </div>
            <div className="p-4 grid grid-cols-[80px_1fr] gap-3">
              {/* fake webcam */}
              <div className="relative">
                <div className="w-20 h-20 rounded-lg bg-gradient-to-br from-slate-800 to-slate-900 border border-white/10 overflow-hidden">
                  <motion.div key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}
                    className={`w-full h-full flex items-center justify-center text-3xl`}>
                    {i === 0 ? "🙂" : i === 1 ? "🤔" : i === 2 ? "😵‍💫" : "😰"}
                  </motion.div>
                </div>
                <motion.div key={`b-${i}`} initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                  className={`mt-2 text-[9px] rounded-full border px-1.5 py-0.5 text-center ${colorMap[s.color]}`}>
                  {s.label.toUpperCase()}
                </motion.div>
              </div>
              <div className="text-xs text-white/70 leading-relaxed space-y-2">
                <p>The mitochondrion is often called the powerhouse of the cell because it generates most of the ATP through oxidative phosphorylation.</p>
                <motion.p key={`p-${i}`} initial={{ backgroundColor: "rgba(0,0,0,0)" }}
                  animate={{ backgroundColor: i === 1 || i === 2 ? "rgba(251,191,36,0.15)" : "rgba(0,0,0,0)" }}
                  className="rounded px-1 -mx-1">
                  Electrons flow along the inner-membrane chain, pumping protons and creating an electrochemical gradient.
                </motion.p>
                <p className="text-white/40">The gradient drives ATP synthase to phosphorylate ADP into ATP.</p>
              </div>
            </div>
          </div>

          {/* Right: state description */}
          <div>
            <div className="text-[10px] uppercase tracking-widest text-cyan-300/80">Adaptive response</div>
            <div className="mt-2 flex items-center gap-3">
              <motion.div key={`badge-${i}`} initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                className={`text-xl font-semibold rounded-full border px-4 py-1.5 ${colorMap[s.color]}`}>
                {s.label}
              </motion.div>
            </div>
            <motion.p key={`d-${i}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
              className="mt-4 text-lg text-white/80 leading-relaxed">
              {s.desc}
            </motion.p>
            <div className="mt-6 flex gap-1.5">
              {STATES.map((_, idx) => (
                <div key={idx} className={`h-1 rounded-full transition-all ${idx === i ? "w-8 bg-cyan-300" : "w-4 bg-white/15"}`} />
              ))}
            </div>
          </div>
        </div>
      </motion.div>
    </section>
  );
}

/* ---------- Feature bento ---------- */

function FeatureBento() {
  const items = [
    { t: "Real-time sensing", d: "Webcam expression sampled ~4×/s, entirely in-browser via face-api.js. No frame leaves your device.", span: "sm:col-span-2 sm:row-span-2", icon: "👁", accent: "cyan" },
    { t: "Adaptive tutor", d: "RAG-grounded AI that shrinks explanations when you're overloaded and dives deep when you're focused.", span: "", icon: "🧠", accent: "blue" },
    { t: "Confusion heatmaps", d: "Teachers see the exact paragraph or 15-second video window where the class stalls.", span: "sm:col-span-2", icon: "🔥", accent: "red" },
    { t: "Spaced-repetition review", d: "The moments you got stuck become tomorrow's review pack. Automatically.", span: "", icon: "🔁", accent: "fuchsia" },
    { t: "Payment-verified classrooms", d: "Bkash, Nagad, or bank — matched by transaction ID. One ID, one student, one enrolment.", span: "", icon: "🔐", accent: "emerald" },
    { t: "Privacy by design", d: "Only the derived state (one word) is stored. Aggregates require n≥3 students to display.", span: "sm:col-span-2", icon: "🛡️", accent: "violet" },
  ];
  const accent: Record<string, string> = {
    cyan: "from-cyan-500/[0.10] border-cyan-300/20 hover:border-cyan-300/50",
    blue: "from-blue-500/[0.10] border-blue-300/20 hover:border-blue-300/50",
    red: "from-red-500/[0.10] border-red-300/20 hover:border-red-300/50",
    fuchsia: "from-fuchsia-500/[0.10] border-fuchsia-300/20 hover:border-fuchsia-300/50",
    emerald: "from-emerald-500/[0.10] border-emerald-300/20 hover:border-emerald-300/50",
    violet: "from-violet-500/[0.10] border-violet-300/20 hover:border-violet-300/50",
  };
  return (
    <section id="features" className="relative z-10 max-w-6xl mx-auto px-6 pb-24">
      <SectionHeader kicker="Everything you need" title="A cognitive layer over your classroom" />
      <div className="mt-10 grid sm:grid-cols-3 auto-rows-[minmax(180px,auto)] gap-3">
        {items.map((it, idx) => (
          <motion.div key={it.t}
            initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.5, delay: idx * 0.05 }}
            className={`rounded-2xl border bg-gradient-to-br to-transparent p-5 backdrop-blur-sm transition-colors ${it.span} ${accent[it.accent]}`}>
            <div className="text-2xl">{it.icon}</div>
            <div className="mt-3 text-lg font-semibold">{it.t}</div>
            <div className="mt-1.5 text-sm text-white/60 leading-relaxed">{it.d}</div>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

function SectionHeader({ kicker, title }: { kicker: string; title: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 15 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5 }}>
      <div className="text-xs uppercase tracking-[0.2em] text-cyan-300/80">{kicker}</div>
      <h2 className="mt-3 text-3xl sm:text-5xl font-semibold tracking-tight max-w-2xl">{title}</h2>
    </motion.div>
  );
}

/* ---------- How it works ---------- */

function HowItWorks() {
  const steps = [
    { t: "Sense", d: "Face-api detects micro-expressions from the webcam ~4 times per second." },
    { t: "Interpret", d: "Hysteresis-gated mapping to Focused / Confused / Overloaded / Stressed." },
    { t: "Adapt", d: "Tutor tone, density and pacing shift; overlays offer breathing when you spike." },
    { t: "Learn", d: "Anonymised aggregates surface class-wide confusion gaps for the teacher." },
  ];
  return (
    <section id="how" className="relative z-10 max-w-6xl mx-auto px-6 pb-24">
      <SectionHeader kicker="How it works" title="Four loops running in parallel." />
      <div className="mt-10 relative">
        <div className="absolute left-4 top-4 bottom-4 w-px bg-gradient-to-b from-cyan-400/60 via-cyan-400/20 to-transparent sm:left-1/2 sm:-translate-x-px" />
        <div className="space-y-6">
          {steps.map((s, i) => (
            <motion.div key={s.t}
              initial={{ opacity: 0, x: i % 2 === 0 ? -30 : 30 }}
              whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, margin: "-80px" }}
              transition={{ duration: 0.6, delay: i * 0.05 }}
              className={`grid grid-cols-[40px_1fr] sm:grid-cols-2 gap-4 items-start ${i % 2 === 1 ? "sm:flex-row-reverse" : ""}`}>
              <div className={`relative ${i % 2 === 1 ? "sm:order-2" : ""}`}>
                <div className="w-9 h-9 rounded-full bg-cyan-400 text-black font-bold flex items-center justify-center shadow-[0_0_25px_rgba(34,211,238,0.6)]">{i + 1}</div>
              </div>
              <div className={`rounded-xl border border-white/10 bg-white/[0.03] p-5 ${i % 2 === 1 ? "sm:order-1 sm:text-right" : ""}`}>
                <div className="text-lg font-semibold">{s.t}</div>
                <div className="mt-1 text-sm text-white/60 leading-relaxed">{s.d}</div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- Heatmap preview ---------- */

function HeatmapPreview() {
  const cells = HEATMAP_CELLS;
  return (
    <section className="relative z-10 max-w-6xl mx-auto px-6 pb-24">
      <div className="grid lg:grid-cols-[1fr_1.3fr] gap-8 items-center">
        <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.6 }}>
          <div className="text-xs uppercase tracking-[0.2em] text-cyan-300/80">Teacher view</div>
          <h2 className="mt-3 text-3xl sm:text-4xl font-semibold tracking-tight">Confusion becomes visible.</h2>
          <p className="mt-4 text-white/60 leading-relaxed">
            Each cell is a 15-second window of your video or a paragraph in your text.
            Red = confused + overloaded + stressed. You know exactly what to rewrite — no more guessing which slide broke your class.
          </p>
          <ul className="mt-4 space-y-2 text-sm text-white/70">
            <li className="flex items-center gap-2"><span className="w-2 h-2 rounded-sm bg-emerald-400" /> Class is with you</li>
            <li className="flex items-center gap-2"><span className="w-2 h-2 rounded-sm bg-amber-300" /> Attention wavering</li>
            <li className="flex items-center gap-2"><span className="w-2 h-2 rounded-sm bg-red-500" /> Trouble — rewrite candidate</li>
          </ul>
        </motion.div>
        <motion.div initial={{ opacity: 0, scale: 0.96 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ duration: 0.6 }}
          className="rounded-2xl border border-white/10 bg-[#0a0e13] p-5 shadow-2xl">
          <div className="flex items-center justify-between">
            <div className="text-sm font-medium">Cell biology · Lecture 3</div>
            <div className="text-[10px] text-white/40">n=12 students · last 7 days</div>
          </div>
          <div className="mt-4 grid gap-1" style={{ gridTemplateColumns: "repeat(12, minmax(0,1fr))" }}>
            {cells.map((c) => {
              const bg = c.t >= 50 ? "bg-red-500" : c.t >= 30 ? "bg-orange-400" : c.t >= 15 ? "bg-amber-300" : "bg-emerald-400";
              return (
                <motion.div key={c.i} initial={{ opacity: 0, scale: 0.6 }} whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }} transition={{ delay: c.i * 0.02 }}
                  title={`Window ${c.i + 1}: ${c.t}% trouble`}
                  className={`h-10 rounded ${bg}`} style={{ opacity: Math.max(0.35, c.t / 100) }} />
              );
            })}
          </div>
          <div className="mt-4 text-[11px] text-white/45">Windows 12–17 show sustained confusion — suggested AI rewrite ready.</div>
        </motion.div>
      </div>
    </section>
  );
}

const HEATMAP_CELLS = [
  4, 8, 6, 12, 9, 15, 18, 11, 7, 16, 28, 42,
  58, 71, 66, 53, 39, 24, 14, 10, 8, 12, 6, 5,
].map((t, i) => ({ i, t }));

/* ---------- Roles ---------- */

function RolesSplit() {
  return (
    <section className="relative z-10 max-w-6xl mx-auto px-6 pb-24">
      <div className="grid md:grid-cols-2 gap-4">
        <Link to="/auth" className="group relative overflow-hidden rounded-3xl border border-cyan-300/30 bg-gradient-to-br from-cyan-500/[0.08] via-transparent to-transparent p-8 hover:border-cyan-300/60 transition-colors">
          <div className="absolute -top-16 -right-16 w-56 h-56 rounded-full bg-cyan-400/10 blur-3xl group-hover:bg-cyan-400/20 transition-colors" />
          <div className="relative">
            <div className="text-xs uppercase tracking-[0.2em] text-cyan-300/90">For students</div>
            <div className="mt-3 text-2xl sm:text-3xl font-semibold">Study with a tutor that adapts to your state.</div>
            <div className="mt-3 text-white/60">Ask questions. Get plain-language answers when overloaded. Deeper dives when focused. Review pack builds itself.</div>
            <div className="mt-6 inline-flex items-center gap-2 text-cyan-300 group-hover:translate-x-1 transition-transform">
              Start learning →
            </div>
          </div>
        </Link>
        <Link to="/auth" className="group relative overflow-hidden rounded-3xl border border-white/15 bg-white/[0.03] p-8 hover:border-white/30 transition-colors">
          <div className="absolute -top-16 -right-16 w-56 h-56 rounded-full bg-fuchsia-500/10 blur-3xl group-hover:bg-fuchsia-500/20 transition-colors" />
          <div className="relative">
            <div className="text-xs uppercase tracking-[0.2em] text-white/60">For teachers</div>
            <div className="mt-3 text-2xl sm:text-3xl font-semibold">Publish content. Find the confusion gaps.</div>
            <div className="mt-3 text-white/60">Upload PDFs, videos or notes. Verify enrolments via Bkash/Nagad transaction IDs. See heatmaps of exactly where your class stalls.</div>
            <div className="mt-6 inline-flex items-center gap-2 text-white/80 group-hover:translate-x-1 transition-transform">
              Start teaching →
            </div>
          </div>
        </Link>
      </div>
    </section>
  );
}

/* ---------- Trust ---------- */

function TrustStrip() {
  const items = [
    "Webcam frames never leave the browser",
    "Aggregates require n≥3 students",
    "Row-level security on every table",
    "One transaction ID, one student",
  ];
  return (
    <section className="relative z-10 max-w-6xl mx-auto px-6 pb-24">
      <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5 flex flex-wrap items-center justify-center gap-x-8 gap-y-2 text-xs uppercase tracking-widest text-white/50">
        {items.map((x) => (
          <div key={x} className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />{x}
          </div>
        ))}
      </div>
    </section>
  );
}

/* ---------- Footer CTA ---------- */

function FooterCTA({ primaryHref }: { primaryHref: string }) {
  return (
    <footer className="relative z-10 border-t border-white/5 bg-black/30 backdrop-blur">
      <div className="max-w-6xl mx-auto px-6 py-16 flex flex-col md:flex-row items-center justify-between gap-6">
        <div>
          <div className="text-2xl sm:text-3xl font-semibold tracking-tight max-w-xl">Give your classroom a nervous system.</div>
          <div className="mt-2 text-white/50 text-sm">FlowState is free while in preview. No frames leave the browser.</div>
        </div>
        <Link to={primaryHref as any}
          className="px-6 py-3 rounded-xl bg-cyan-400 text-black font-semibold hover:bg-cyan-300 shadow-[0_0_30px_rgba(34,211,238,0.35)]">
          Get started →
        </Link>
      </div>
      <div className="border-t border-white/5 py-4 text-center text-xs text-white/30">
        © FlowState · Cognitive-Flow Engine for adaptive learning
      </div>
    </footer>
  );
}
