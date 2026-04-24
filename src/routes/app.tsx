import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { WebcamModule } from "@/components/WebcamModule";
import { FlowStreak } from "@/components/FlowStreak";
import { AdaptiveLearningPanel } from "@/components/AdaptiveLearningPanel";
import { AnalyticsSidebar } from "@/components/AnalyticsSidebar";
import { BreathingOverlay } from "@/components/BreathingOverlay";
import { NeuralBackground } from "@/components/NeuralBackground";
import { SuggestionBanner } from "@/components/SuggestionBanner";
import { useCognitiveSession } from "@/lib/cognitive-store";
import { exportCognitiveFingerprint } from "@/lib/export-pdf";
import { STATE_META, type CognitiveState } from "@/lib/cognitive";

export const Route = createFileRoute("/app")({
  head: () => ({
    meta: [
      { title: "FlowState · Live Session" },
      { name: "description", content: "Live cognitive flow session. Real-time webcam-based adaptation." },
      { property: "og:title", content: "FlowState · Live Session" },
      { property: "og:description", content: "Real-time cognitive adaptation in your browser." },
    ],
  }),
  component: AppPage,
});

function AppPage() {
  const { session, ingestScores, setStateDirect } = useCognitiveSession();
  const [demoMode, setDemoMode] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [breathing, setBreathing] = useState(false);
  const [onboarded, setOnboarded] = useState(false);

  // auto-trigger breathing overlay when entering "stressed" for the first time in a while
  useEffect(() => {
    if (session.state === "stressed") {
      setBreathing(true);
    }
  }, [session.state]);

  const meta = STATE_META[session.state];
  const isOverloaded = session.state === "overloaded";

  return (
    <div className="relative min-h-screen overflow-hidden bg-background text-foreground">
      <div className="absolute inset-0 -z-10 bg-hero" />
      <div className="absolute inset-0 -z-10 opacity-50">
        <NeuralBackground density={isOverloaded ? 30 : 55} intensity={isOverloaded ? 0.4 : 1} />
      </div>

      {/* state ambient wash */}
      <motion.div
        className="pointer-events-none absolute inset-0 -z-10"
        animate={{ opacity: 0.55 }}
        style={{ background: `radial-gradient(ellipse at 50% 0%, ${meta.color} 0%, transparent 50%)`, filter: "blur(40px)", opacity: 0.18 }}
        transition={{ duration: 1.2 }}
      />

      {/* Top bar */}
      <header className="relative z-20 mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-4">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="relative flex h-7 w-7 items-center justify-center">
              <span className="absolute inset-0 rounded-md bg-gradient-to-br from-cyan to-[oklch(0.78_0.16_220)] opacity-90" />
              <span className="relative h-1.5 w-1.5 rounded-full bg-background" />
            </span>
            <span className="text-sm font-semibold tracking-tight">FlowState</span>
          </Link>
          <span className="hidden text-[11px] uppercase tracking-[0.22em] text-muted-foreground md:inline">Live session</span>
        </div>

        <FlowStreak seconds={session.streakSeconds} state={session.state} />

        <div className="flex items-center gap-2">
          <button
            onClick={() => { setDemoMode((d) => !d); setCameraOn(false); }}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${demoMode ? "border-cyan/60 bg-cyan/15 text-cyan" : "border-white/10 bg-white/[0.03] text-foreground/80 hover:bg-white/[0.06]"}`}
          >
            {demoMode ? "● Demo Mode" : "Demo Mode"}
          </button>
          <button
            onClick={() => { setCameraOn((c) => !c); setDemoMode(false); }}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${cameraOn ? "border-cyan/60 bg-cyan/15 text-cyan" : "border-white/10 bg-white/[0.03] text-foreground/80 hover:bg-white/[0.06]"}`}
          >
            {cameraOn ? "● Camera on" : "Enable camera"}
          </button>
        </div>
      </header>

      {/* Onboarding card */}
      {!onboarded && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="fixed inset-0 z-40 flex items-center justify-center bg-background/60 px-6 backdrop-blur-xl"
        >
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="glass-strong relative w-full max-w-lg overflow-hidden rounded-3xl p-8"
          >
            <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,_color-mix(in_oklab,_var(--cyan)_22%,_transparent),_transparent_60%)]" />
            <p className="text-[10px] uppercase tracking-[0.28em] text-muted-foreground">Begin session</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-gradient-cyan">Step into FlowState</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              FlowState analyses your facial expressions every 2 seconds — entirely in your browser. Nothing is uploaded. Choose how to begin.
            </p>
            <div className="mt-6 grid gap-2.5">
              <button
                onClick={() => { setCameraOn(true); setDemoMode(false); setOnboarded(true); }}
                className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-left transition hover:bg-white/[0.06]"
              >
                <div>
                  <p className="text-sm font-medium">Use my webcam</p>
                  <p className="text-xs text-muted-foreground">Real cognitive sensing · on-device</p>
                </div>
                <span className="text-cyan">→</span>
              </button>
              <button
                onClick={() => { setDemoMode(true); setCameraOn(false); setOnboarded(true); }}
                className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-left transition hover:bg-white/[0.06]"
              >
                <div>
                  <p className="text-sm font-medium">Run Demo Mode</p>
                  <p className="text-xs text-muted-foreground">Simulated states · ideal for presentations</p>
                </div>
                <span className="text-cyan">→</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}

      {/* Main grid */}
      <main className="relative z-10 mx-auto grid max-w-7xl gap-6 px-6 pb-20 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-6">
          <SuggestionBanner
            state={session.state}
            onAction={(s) => {
              if (s === "stressed") setBreathing(true);
              if (s === "confused") {
                document.getElementById("learning-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
              }
            }}
          />
          <div id="learning-panel">
            <AdaptiveLearningPanel state={session.state} />
          </div>

          {/* manual state simulator (always available) */}
          <div className="glass flex flex-wrap items-center gap-2 rounded-2xl p-4">
            <p className="mr-2 text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Force state</p>
            {(Object.keys(STATE_META) as CognitiveState[]).map((s) => (
              <button
                key={s}
                onClick={() => setStateDirect(s)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  session.state === s ? "border-cyan/60 bg-cyan/15 text-cyan" : "border-white/10 bg-white/[0.03] text-foreground/80 hover:bg-white/[0.06]"
                }`}
                style={session.state === s ? { borderColor: STATE_META[s].color, color: STATE_META[s].color, background: `color-mix(in oklab, ${STATE_META[s].color} 14%, transparent)` } : undefined}
              >
                {STATE_META[s].emoji} {STATE_META[s].label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-6">
          <WebcamModule enabled={cameraOn} demoMode={demoMode} onScores={ingestScores} />
          <AnalyticsSidebar session={session} onExport={() => exportCognitiveFingerprint(session)} />
        </div>
      </main>

      <BreathingOverlay open={breathing} onClose={() => setBreathing(false)} />
    </div>
  );
}
