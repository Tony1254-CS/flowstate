import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Download, Archive } from "lucide-react";
import { AnalyticsSidebar } from "@/components/AnalyticsSidebar";
import { PerformanceHealthPanel } from "@/components/PerformanceHealthPanel";
import { NeuralBackground } from "@/components/NeuralBackground";
import { useSession } from "@/lib/session-context";
import { exportCognitiveFingerprint } from "@/lib/export-pdf";
import { STATE_META, formatStreak } from "@/lib/cognitive";
import { loadSnapshot, formatRelative } from "@/lib/offline-snapshot";

export const Route = createFileRoute("/stats")({
  head: () => ({
    meta: [
      { title: "FlowState · Session Stats" },
      { name: "description", content: "Detailed cognitive analytics from your live FlowState session." },
      { property: "og:title", content: "FlowState · Session Stats" },
      { property: "og:description", content: "Cognitive timeline, distribution and fingerprint." },
    ],
  }),
  component: StatsPage,
});

function StatsPage() {
  const { session: liveSession, perf, feedback, setSensitivity } = useSession();

  // If the live session is empty (e.g. fresh tab, offline reload, slow connection)
  // fall back to the most recent snapshot we persisted on the user's device.
  const snapshot = useMemo(() => (liveSession.totalSeconds < 5 ? loadSnapshot() : null), [liveSession.totalSeconds]);
  const usingCache = !!snapshot;
  const session = usingCache ? snapshot.session : liveSession;
  const meta = STATE_META[session.state];

  return (
    <div className="relative min-h-screen overflow-hidden bg-background text-foreground">
      <div className="absolute inset-0 -z-10 bg-hero" />
      <div className="absolute inset-0 -z-10 opacity-40">
        <NeuralBackground density={40} intensity={0.6} />
      </div>

      <header className="relative z-20 mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-4">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="relative flex h-7 w-7 items-center justify-center">
              <span className="absolute inset-0 rounded-md bg-gradient-to-br from-cyan to-[oklch(0.78_0.16_220)] opacity-90" />
              <span className="relative h-1.5 w-1.5 rounded-full bg-background" />
            </span>
            <span className="text-sm font-semibold tracking-tight">FlowState</span>
          </Link>
          <span className="hidden text-[11px] uppercase tracking-[0.22em] text-muted-foreground md:inline">
            Session stats
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/app"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-foreground/90 transition hover:bg-white/[0.06]"
          >
            <ArrowLeft className="h-3 w-3" />
            Back to session
          </Link>
          <button
            onClick={() => exportCognitiveFingerprint(session)}
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-cyan to-[oklch(0.78_0.16_220)] px-3 py-1.5 text-xs font-medium text-background transition hover:opacity-95"
          >
            <Download className="h-3 w-3" />
            Export PDF
          </button>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-6 pb-20">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <p className="text-[10px] uppercase tracking-[0.28em] text-muted-foreground">Session report</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight md:text-5xl">
            Your <span className="text-gradient-cyan">cognitive fingerprint</span>
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Everything FlowState observed this session — kept entirely on your device. Open this in a separate
            window while you study to keep the live app uncluttered.
          </p>
        </motion.div>

        {/* Top-line summary */}
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Summary label="Session length" value={formatStreak(session.totalSeconds)} />
          <Summary label="Current state" value={meta.label} color={meta.color} />
          <Summary label="Longest focus" value={formatStreak(session.metrics.longestFocus)} />
          <Summary label="Frames analysed" value={session.metrics.framesIngested.toLocaleString()} />
        </div>

        {/* Detail panels — reuse the same components used to live on /app */}
        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="flex flex-col gap-6">
            <AnalyticsSidebar session={session} onExport={() => exportCognitiveFingerprint(session)} />
          </div>
          <div className="flex flex-col gap-6">
            <PerformanceHealthPanel
              session={session}
              fps={perf.fps}
              latency={perf.latency}
              faceFound={perf.faceFound}
              sensitivity={session.sensitivity}
              setSensitivity={setSensitivity}
              feedback={feedback}
            />
          </div>
        </div>

        {usingCache && (
          <div className="mt-10 flex flex-wrap items-center gap-3 rounded-2xl border border-cyan/20 bg-cyan/5 p-5 text-sm text-foreground/90">
            <Archive className="h-4 w-4 text-cyan" />
            <span>
              Showing your <strong>last cached session</strong> from {formatRelative(snapshot!.savedAt)} — kept on
              this device so the stats load even offline.
            </span>
            <Link
              to="/app"
              className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-medium transition hover:bg-white/[0.06]"
            >
              Start a new session →
            </Link>
          </div>
        )}

        {!usingCache && session.totalSeconds < 5 && (
          <div className="mt-10 rounded-2xl border border-amber-300/20 bg-amber-500/5 p-5 text-sm text-amber-100/90">
            No live data yet. Head back to{" "}
            <Link to="/app" className="text-cyan underline-offset-4 hover:underline">
              the session
            </Link>{" "}
            and enable your camera (or Demo Mode) — stats will populate here in real time.
          </div>
        )}
      </main>
    </div>
  );
}

function Summary({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="glass rounded-2xl p-5">
      <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">{label}</p>
      <p className="mt-2 font-mono text-2xl" style={color ? { color } : undefined}>
        {value}
      </p>
    </div>
  );
}
