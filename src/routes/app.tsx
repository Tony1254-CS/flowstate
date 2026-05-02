import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { motion } from "framer-motion";
import { BarChart3 } from "lucide-react";
import { WebcamModule } from "@/components/WebcamModule";
import { FlowStreak } from "@/components/FlowStreak";
import { AdaptiveLearningPanel, type Mode } from "@/components/AdaptiveLearningPanel";
import { BreathingOverlay } from "@/components/BreathingOverlay";
import { NeuralBackground } from "@/components/NeuralBackground";
import { SuggestionBanner } from "@/components/SuggestionBanner";
import { PerformanceHealthPanel } from "@/components/PerformanceHealthPanel";
import { PrivacyControls } from "@/components/PrivacyControls";
import { VideoModal } from "@/components/VideoModal";
import { AIExplainPanel } from "@/components/AIExplainPanel";
import { AIChatPanel } from "@/components/AIChatPanel";
import { TopicTuner } from "@/components/TopicTuner";
import { LearningCustomizer, DEFAULT_PREFS, type LearningPrefs } from "@/components/LearningCustomizer";
import { useStableState } from "@/lib/use-stable-state";
import { useSession } from "@/lib/session-context";
import { STATE_META, type CognitiveState } from "@/lib/cognitive";
import type { VideoResource, Topic } from "@/lib/resources";
import { LESSON_VIDEOS, filterVideosByTopics, inferTopicsFromText } from "@/lib/resources";
import type { SuggestionAction } from "@/lib/suggestions";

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
  const {
    session, ingestScores, setStateDirect, setSensitivity, wipeData,
    feedback, setFeedback, perf, setPerf,
    cameraOn, setCameraOn, demoMode, setDemoMode,
    sensingPaused, setSensingPaused, fpsCap, setFpsCap,
    clearCachedSnapshot,
  } = useSession();

  const [breathing, setBreathing] = useState(false);
  const [onboarded, setOnboarded] = useState(false);

  // Lifted Explain Mode state
  const [mode, setMode] = useState<Mode>("student");
  const [explainOpen, setExplainOpen] = useState(false);
  const [activeVideo, setActiveVideo] = useState<VideoResource | null>(null);
  const [queue, setQueue] = useState<VideoResource[]>([]);
  const [autopause, setAutopause] = useState(true);
  const [autoplayNext, setAutoplayNext] = useState(true);

  // Learning preferences from the customizer (topic, goal, level, tone, autoAdapt)
  const [prefs, setPrefs] = useState<LearningPrefs>(DEFAULT_PREFS);

  // Sync prefs.level → live mode (so level chip in Explain Mode follows the customizer)
  useEffect(() => {
    setMode(prefs.level);
  }, [prefs.level]);

  // "Tune my recommendations" — explicit chips selected by the user.
  const [selectedTopics, setSelectedTopics] = useState<Topic[]>([]);

  // Derived effective topic filter: explicit chips ∪ inferred from prefs.topic free text
  const effectiveTopics = useMemo<Topic[]>(() => {
    const inferred = inferTopicsFromText(`${prefs.topic} ${prefs.goal}`);
    const merged = new Set<Topic>([...selectedTopics, ...inferred]);
    return Array.from(merged);
  }, [selectedTopics, prefs.topic, prefs.goal]);

  // Stable resource state — only updates when the cognitive state has held
  // for ≥12s. Lockable by the user to fully freeze the resource list.
  const [resourcesLocked, setResourcesLocked] = useState(false);
  const dwelledState = useStableState(session.state, 12000);
  const [lockedState, setLockedState] = useState<CognitiveState>(dwelledState);
  useEffect(() => {
    if (!resourcesLocked) setLockedState(dwelledState);
  }, [dwelledState, resourcesLocked]);
  const resourceState = resourcesLocked ? lockedState : dwelledState;

  const filteredVideos = filterVideosByTopics(
    LESSON_VIDEOS[resourceState] ?? [],
    effectiveTopics,
  );

  const refreshResources = useCallback(() => {
    setLockedState(session.state);
    if (!resourcesLocked) setResourcesLocked(false);
  }, [session.state, resourcesLocked]);

  const queueVideo = useCallback((v: VideoResource) => {
    setQueue((q) => (q.find((x) => x.url === v.url) ? q : [...q, v]));
  }, []);

  const playNext = useCallback(() => {
    setQueue((q) => {
      if (q.length === 0) {
        const list = filterVideosByTopics(LESSON_VIDEOS[resourceState] ?? [], effectiveTopics);
        const idx = list.findIndex((v) => v.url === activeVideo?.url);
        const next = list[idx + 1] ?? null;
        setActiveVideo(next ?? null);
        return q;
      }
      const [next, ...rest] = q;
      setActiveVideo(next);
      return rest;
    });
  }, [activeVideo, resourceState, effectiveTopics]);

  // auto-trigger breathing when entering "stressed"
  const lastStressed = useRef(false);
  useEffect(() => {
    const isStressed = session.state === "stressed";
    if (isStressed && !lastStressed.current) setBreathing(true);
    lastStressed.current = isStressed;
  }, [session.state]);

  const meta = STATE_META[session.state];
  const isOverloaded = session.state === "overloaded";

  const handleAction = (action: SuggestionAction, state: CognitiveState) => {
    switch (action) {
      case "open-explain":
        setExplainOpen(true);
        if (prefs.autoAdapt) {
          setMode((m) => (m === "developer" ? "student" : m === "student" ? "beginner" : "five"));
        }
        document.getElementById("learning-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
        break;
      case "reduce-density":
        setExplainOpen(false);
        setStateDirect("overloaded");
        document.getElementById("learning-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
        break;
      case "start-breathing":
        setBreathing(true);
        break;
      case "show-video": {
        const list = filterVideosByTopics(LESSON_VIDEOS[state] ?? [], effectiveTopics);
        if (list.length > 0) setActiveVideo(list[0]);
        break;
      }
      case "keep-going":
      default:
        document.getElementById("learning-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
        break;
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-background text-foreground">
      <div className="absolute inset-0 -z-10 bg-hero" />
      <div className="absolute inset-0 -z-10 opacity-50">
        <NeuralBackground density={isOverloaded ? 30 : 55} intensity={isOverloaded ? 0.4 : 1} />
      </div>

      <motion.div
        className="pointer-events-none absolute inset-0 -z-10"
        animate={{ opacity: 0.55 }}
        style={{ background: `radial-gradient(ellipse at 50% 0%, ${meta.color} 0%, transparent 50%)`, filter: "blur(40px)", opacity: 0.18 }}
        transition={{ duration: 1.2 }}
      />

      <header className="relative z-20 mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6 sm:py-5">
        <div className="flex items-center gap-3 sm:gap-4">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="relative flex h-7 w-7 items-center justify-center">
              <span className="absolute inset-0 rounded-md bg-gradient-to-br from-cyan to-[oklch(0.78_0.16_220)] opacity-90" />
              <span className="relative h-1.5 w-1.5 rounded-full bg-background" />
            </span>
            <span className="text-sm font-semibold tracking-tight">FlowState</span>
          </Link>
          <span className="hidden text-[11px] uppercase tracking-[0.22em] text-muted-foreground md:inline">Live session</span>
        </div>

        <div className="order-3 w-full sm:order-none sm:w-auto">
          <FlowStreak seconds={session.streakSeconds} state={session.state} />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/stats"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-foreground/80 transition hover:bg-white/[0.06]"
          >
            <BarChart3 className="h-3 w-3" />
            Stats
          </Link>
          <button
            onClick={() => { setDemoMode(!demoMode); setCameraOn(false); }}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${demoMode ? "border-cyan/60 bg-cyan/15 text-cyan" : "border-white/10 bg-white/[0.03] text-foreground/80 hover:bg-white/[0.06]"}`}
          >
            {demoMode ? "● Demo" : "Demo"}
          </button>
          <button
            onClick={() => { setCameraOn(!cameraOn); setDemoMode(false); }}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${cameraOn ? "border-cyan/60 bg-cyan/15 text-cyan" : "border-white/10 bg-white/[0.03] text-foreground/80 hover:bg-white/[0.06]"}`}
          >
            {cameraOn ? "● Camera" : "Camera"}
          </button>
        </div>
      </header>

      {!onboarded && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-40 flex items-center justify-center bg-background/60 px-6 backdrop-blur-xl">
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
              FlowState analyses your facial expressions ~3× per second — entirely in your browser. Nothing is uploaded. Calibrate after enabling the camera for best accuracy.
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

      <main className="relative z-10 mx-auto grid max-w-7xl gap-6 px-4 pb-20 sm:px-6 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-6">
          <SuggestionBanner
            state={session.state}
            confidence={session.confidence}
            onAction={handleAction}
            onFeedback={(helpful) => setFeedback(helpful ? { ...feedback, up: feedback.up + 1 } : { ...feedback, down: feedback.down + 1 })}
          />
          <LearningCustomizer prefs={prefs} onChange={setPrefs} />
          <TopicTuner selected={selectedTopics} onChange={setSelectedTopics} />
          <div id="learning-panel">
            <AdaptiveLearningPanel
              state={session.state}
              resourceState={resourceState}
              resourcesLocked={resourcesLocked}
              onToggleResourcesLock={() => setResourcesLocked(!resourcesLocked)}
              onRefreshResources={refreshResources}
              mode={mode}
              setMode={setMode}
              explainOpen={explainOpen}
              setExplainOpen={setExplainOpen}
              onPlayVideo={setActiveVideo}
              onQueueVideo={queueVideo}
              videos={filteredVideos}
              topicFiltered={effectiveTopics.length > 0}
            />
          </div>

          {/* AI tutor + chat both use the dwelled (stable) state so replies don't churn while reading. */}
          <AIChatPanel state={resourceState} liveState={session.state} mode={mode} prefs={prefs} />
          <AIExplainPanel state={resourceState} mode={mode} prefs={prefs} />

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
          <WebcamModule
            enabled={cameraOn}
            demoMode={demoMode}
            paused={sensingPaused}
            fpsCap={fpsCap}
            onScores={ingestScores}
            onMetrics={setPerf}
          />
          <PerformanceHealthPanel
            session={session}
            fps={perf.fps}
            latency={perf.latency}
            faceFound={perf.faceFound}
            sensitivity={session.sensitivity}
            setSensitivity={setSensitivity}
            feedback={feedback}
          />
          <PrivacyControls
            sensingPaused={sensingPaused}
            onTogglePause={() => setSensingPaused(!sensingPaused)}
            fpsCap={fpsCap}
            onChangeFps={setFpsCap}
            onWipeData={() => {
              wipeData();
              clearCachedSnapshot();
              setQueue([]);
              setActiveVideo(null);
              setResourcesLocked(false);
            }}
            framesIngested={session.metrics.framesIngested}
          />

          {/* Compact link to full stats — keeps the right column tidy */}
          <Link
            to="/stats"
            className="glass group flex items-center justify-between gap-3 rounded-2xl p-4 transition hover:bg-white/[0.04]"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan/10 text-cyan">
                <BarChart3 className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-medium">Open full session stats</p>
                <p className="text-[11px] text-muted-foreground">Timeline · distribution · fingerprint · export</p>
              </div>
            </div>
            <span className="text-cyan transition group-hover:translate-x-0.5">→</span>
          </Link>
        </div>
      </main>

      <BreathingOverlay open={breathing} onClose={() => setBreathing(false)} />
      <VideoModal
        video={activeVideo}
        queue={queue}
        state={session.state}
        autopause={autopause}
        onAutopauseChange={setAutopause}
        autoplayNext={autoplayNext}
        onAutoplayNextChange={setAutoplayNext}
        onClose={() => setActiveVideo(null)}
        onNext={playNext}
      />
    </div>
  );
}
