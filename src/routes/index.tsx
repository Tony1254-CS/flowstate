import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { useAuth } from "@/lib/use-auth";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "FlowState — Cognitive Flow Engine for Adaptive Learning" },
      { name: "description", content: "Real-time attention feedback for classrooms. Teachers see where students lose focus. Students get an AI tutor that adapts to their state." },
    ],
  }),
  component: Landing,
});

function Landing() {
  const { session, role } = useAuth();

  const primaryHref = session
    ? (role === "teacher" ? "/teacher" : role === "student" ? "/learn" : "/onboarding")
    : "/auth";

  return (
    <div className="min-h-screen bg-[#07090c] text-white overflow-hidden">
      {/* Animated backdrop */}
      <div className="fixed inset-0 -z-10 pointer-events-none">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(34,211,238,0.15),transparent_60%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_right,rgba(59,130,246,0.10),transparent_60%)]" />
      </div>

      <header className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
        <div className="flex items-center gap-2 font-semibold">
          <span className="w-6 h-6 rounded bg-gradient-to-br from-cyan-300 to-cyan-600" />
          FlowState
        </div>
        <nav className="flex items-center gap-4 text-sm">
          {!session && (
            <Link to="/app" className="text-white/60 hover:text-white">Try the demo</Link>
          )}
          <Link to={primaryHref as any} className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15">
            {session ? "Open workspace" : "Sign in"}
          </Link>
        </nav>
      </header>

      <main className="max-w-6xl mx-auto px-6 pt-16 pb-24">
        <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}
          className="text-5xl sm:text-7xl font-semibold tracking-tight max-w-3xl leading-[1.05]">
          Learning that <span className="bg-gradient-to-r from-cyan-300 to-blue-400 bg-clip-text text-transparent">senses</span> you back.
        </motion.h1>
        <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.1 }}
          className="mt-6 max-w-2xl text-lg text-white/70">
          FlowState watches your focus in real time and adapts. Students get an AI tutor that switches to plain language when they're confused. Teachers see exactly which paragraph of their lesson breaks attention — across the whole class.
        </motion.p>

        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}
          className="mt-10 grid sm:grid-cols-2 gap-4 max-w-3xl">
          <Link to="/auth" className="rounded-2xl border border-cyan-300/30 bg-cyan-300/[0.05] hover:bg-cyan-300/[0.09] p-6 group">
            <div className="text-cyan-300 text-xs uppercase tracking-widest">For students</div>
            <div className="mt-2 text-xl font-semibold">Enroll & study with an adaptive tutor</div>
            <div className="mt-1 text-sm text-white/60">Ask questions, get explanations that shrink when you're overloaded and dig deeper when you're focused.</div>
            <div className="mt-4 text-cyan-300 group-hover:translate-x-1 transition">Get started →</div>
          </Link>
          <Link to="/auth" className="rounded-2xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.07] p-6 group">
            <div className="text-white/50 text-xs uppercase tracking-widest">For teachers</div>
            <div className="mt-2 text-xl font-semibold">Publish content & find the confusion gaps</div>
            <div className="mt-1 text-sm text-white/60">Upload text or video lessons. See anonymised heatmaps of exactly where your class loses focus — so you know what to rewrite.</div>
            <div className="mt-4 text-white/70 group-hover:translate-x-1 transition">Get started →</div>
          </Link>
        </motion.div>

        <section className="mt-24 grid md:grid-cols-4 gap-4">
          {[
            { t: "Sense", d: "Webcam expression sampled ~4×/s, in-browser." },
            { t: "Interpret", d: "Hysteresis-gated mapping to Focused / Confused / Overloaded / Stressed." },
            { t: "Adapt", d: "Tutor style, density and pacing shift with your state." },
            { t: "Learn", d: "Anonymised aggregates pinpoint the class-wide gaps." },
          ].map((x, i) => (
            <motion.div key={x.t} initial={{ opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.1 }}
              className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
              <div className="text-cyan-300 text-xs uppercase tracking-widest">{x.t}</div>
              <div className="mt-2 text-sm text-white/70">{x.d}</div>
            </motion.div>
          ))}
        </section>

        <p className="mt-16 text-xs text-white/40 max-w-2xl">
          Privacy by design: webcam frames never leave your browser. Only the derived cognitive state (a single word) is stored — and teacher aggregates require at least 3 students to be visible.
        </p>
      </main>
    </div>
  );
}
