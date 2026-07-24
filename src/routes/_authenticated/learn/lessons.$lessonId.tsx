import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useEffect, useId, useMemo, useRef, useState, useCallback } from "react";
import {
  endStudySessionFromClient,
  flushAttentionSamplesFromClient,
  flushSkipEventsFromClient,
  getLessonForStudentFromClient,
  getMediaSignedUrlFromClient,
  startStudySessionFromClient,
  syncLessonProgressFromClient,
  type VideoSkipEventInput,
} from "@/lib/client-classroom";
import { logIntervention } from "@/lib/samples.functions";
import { tutorReply } from "@/lib/tutor.functions";
import { WebcamModule } from "@/components/WebcamModule";
import { SessionSummaryModal } from "@/components/SessionSummaryModal";
import { useSession } from "@/lib/session-context";
import { useStableState } from "@/lib/use-stable-state";
import type { CognitiveState } from "@/lib/cognitive";
import { STATE_META } from "@/lib/cognitive";
import { useAuth } from "@/lib/use-auth";

declare global {
  interface Window {
    YT?: {
      Player: new (elementId: string, options: Record<string, any>) => {
        getCurrentTime?: () => number;
        getPlayerState?: () => number;
        playVideo?: () => void;
        pauseVideo?: () => void;
        seekTo?: (seconds: number, allowSeekAhead?: boolean) => void;
        destroy?: () => void;
      };
      PlayerState?: { PLAYING: number; PAUSED: number; BUFFERING: number; ENDED: number };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let youtubeApiPromise: Promise<void> | null = null;

type YouTubePlayer = InstanceType<NonNullable<Window["YT"]>["Player"]>;

function loadYouTubeApi() {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  if (!youtubeApiPromise) {
    youtubeApiPromise = new Promise((resolve) => {
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        previous?.();
        resolve();
      };
      if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
        const tag = document.createElement("script");
        tag.src = "https://www.youtube.com/iframe_api";
        document.head.appendChild(tag);
      }
    });
  }
  return youtubeApiPromise;
}

export const Route = createFileRoute("/_authenticated/learn/lessons/$lessonId")({
  component: LessonPageRoute,
});

function LessonPageRoute() {
  const { role, loading } = useAuth();
  const { lessonId } = useParams({ from: "/_authenticated/learn/lessons/$lessonId" });
  if (loading) return <div className="max-w-4xl mx-auto p-8 text-muted-foreground">Loading…</div>;
  if (role === "teacher") return <TeacherPreviewPage lessonId={lessonId} />;
  return <LessonPage />;
}



interface ChatMsg { role: "user" | "assistant"; content: string; }
type VideoStatus = "loading" | "ready" | "playing" | "paused" | "ended" | "error";
interface PlaybackTelemetry { playing: boolean; currentTime: number; ended?: boolean; status?: VideoStatus; }

function LessonPage() {
  const { lessonId } = useParams({ from: "/_authenticated/learn/lessons/$lessonId" });
  const { session, ingestScores, ingestAttention, cameraOn, setCameraOn, demoMode, setDemoMode, sensingPaused, setSensingPaused, fpsCap, perf, setPerf, trackingActive, setTrackingActive } = useSession();
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [currentSegmentId, setCurrentSegmentId] = useState<string | null>(null);
  const [playback, setPlayback] = useState<PlaybackTelemetry>({ playing: false, currentTime: 0 });
  const [samplesCaptured, setSamplesCaptured] = useState(0);
  const [lastFlushAt, setLastFlushAt] = useState<number | null>(null);
  const lessonKind = data?.lesson?.kind as string | undefined;
  const isVideoLesson = lessonKind === "video_youtube" || lessonKind === "video_upload";
  const hasSensorInput = demoMode || cameraOn;
  const shouldTrack = Boolean(currentSegmentId && hasSensorInput && !sensingPaused && (!isVideoLesson || playback.playing));
  const perfRef = useRef(perf);
  perfRef.current = perf;

  const handleSensorMetrics = useCallback((m: { fps: number; latency: number; faceFound: boolean }) => {
    const prev = perfRef.current;
    if (prev.fps !== m.fps || prev.latency !== m.latency || prev.faceFound !== m.faceFound) setPerf(m);
  }, [setPerf]);

  const bufferRef = useRef<Array<{
    segment_id: string;
    second_index: number;
    stable_state: CognitiveState;
    confidence: number;
    raw_scores?: Record<string, number>;
    video_time_sec?: number | null;
  }>>([]);
  const secondRef = useRef(0);
  const videoControlRef = useRef<VideoControls | null>(null);
  const noFaceSinceRef = useRef<number | null>(null);
  const [noFacePauseNotice, setNoFacePauseNotice] = useState(false);

  const flushPendingSamples = useCallback(async (sid = sessionId) => {
    if (!sid || bufferRef.current.length === 0) return 0;
    const batch = bufferRef.current.splice(0, bufferRef.current.length);
    try {
      const r = await flushAttentionSamplesFromClient(sid, batch);
      if ((r.inserted ?? batch.length) > 0) void syncLessonProgressFromClient(sid).catch(() => null);
      setLastFlushAt(Date.now());
      return r.inserted ?? batch.length;
    } catch {
      bufferRef.current.unshift(...batch);
      return 0;
    }
  }, [sessionId]);

  // Instant state drives live UI + samples so detection reacts within ~1s.
  // stableState still exists for long, calm labels (e.g. header badge).
  const instantState = session.instantState;
  const stableState = useStableState(session.state, 2000);
  const attention = session.attention;
  const captureRef = useRef({
    currentSegmentId,
    trackingActive: shouldTrack,
    sensingPaused,
    cameraOn,
    demoMode,
    faceFound: perf.faceFound,
    instantState,
    confidence: session.confidence,
    scoresEMA: session.scoresEMA,
    attention,
    videoTime: playback.currentTime,
    isVideoLesson,
  });
  captureRef.current = {
    currentSegmentId,
    trackingActive: shouldTrack,
    sensingPaused,
    cameraOn,
    demoMode,
    faceFound: perf.faceFound,
    instantState,
    confidence: session.confidence,
    scoresEMA: session.scoresEMA,
    attention,
    videoTime: playback.currentTime,
    isVideoLesson,
  };

  useEffect(() => {
    setTrackingActive(shouldTrack);
    return () => setTrackingActive(false);
  }, [setTrackingActive, shouldTrack]);

  const wasTrackingRef = useRef(false);
  useEffect(() => {
    if (wasTrackingRef.current && !shouldTrack && sessionId) void flushPendingSamples(sessionId);
    wasTrackingRef.current = shouldTrack;
  }, [shouldTrack, sessionId, flushPendingSamples]);

  // Two-way lock: sensor off / paused → pause video. No auto-resume — the user must click Play.
  useEffect(() => {
    if (!isVideoLesson) return;
    const sensorOff = !demoMode && !cameraOn;
    if ((sensingPaused || sensorOff) && playback.playing) {
      videoControlRef.current?.pause();
    }
  }, [isVideoLesson, sensingPaused, cameraOn, demoMode, playback.playing]);

  // Face-lost lock: if camera is on and no face for ≥3s while playing, pause video with notice.
  useEffect(() => {
    if (!isVideoLesson || demoMode || !cameraOn || sensingPaused) {
      noFaceSinceRef.current = null;
      return;
    }
    if (perf.faceFound) {
      noFaceSinceRef.current = null;
      setNoFacePauseNotice(false);
      return;
    }
    if (!playback.playing) return;
    if (noFaceSinceRef.current === null) noFaceSinceRef.current = Date.now();
    const t = window.setInterval(() => {
      const since = noFaceSinceRef.current;
      if (since && Date.now() - since >= 3000 && playback.playing) {
        videoControlRef.current?.pause();
        setNoFacePauseNotice(true);
        noFaceSinceRef.current = null;
      }
    }, 500);
    return () => clearInterval(t);
  }, [isVideoLesson, demoMode, cameraOn, sensingPaused, perf.faceFound, playback.playing]);


  useEffect(() => {
    setErr(null);
    setData(null);
    getLessonForStudentFromClient(lessonId).then(setData).catch((e) => setErr(e.message));
  }, [lessonId]);

  useEffect(() => {
    if (!data?.lesson) return;
    startStudySessionFromClient(lessonId).then((r) => setSessionId(r.sessionId)).catch(() => {});
  }, [lessonId, data?.lesson]);

  // Session summary modal state
  const [endedSessionId, setEndedSessionId] = useState<string | null>(null);
  const endedRef = useRef(false);
  const endSessionOnce = useCallback(async (sid: string) => {
    if (endedRef.current) return;
    endedRef.current = true;
    setTrackingActive(false);
    await flushPendingSamples(sid);
    try { await endStudySessionFromClient(sid); } catch { /* noop */ }
    setSessionId(null);
    setEndedSessionId(sid);
  }, [flushPendingSamples, setTrackingActive]);

  useEffect(() => {
    if (!sessionId) return;
    const endSilently = () => { void flushPendingSamples(sessionId).then(() => endStudySessionFromClient(sessionId)); };
    window.addEventListener("pagehide", endSilently);
    return () => {
      window.removeEventListener("pagehide", endSilently);
    };
  }, [sessionId, flushPendingSamples]);

  // Active-study timer + pomodoro nudge. Video pause / sensor pause does not count.
  const elapsedSec = session.totalSeconds;
  const [pomodoroDismissed, setPomodoroDismissed] = useState(false);
  const showPomodoro = elapsedSec > 25 * 60 && !pomodoroDismissed;

  // Rolling state timeline (last 60 sec of stable state)
  const [timeline, setTimeline] = useState<CognitiveState[]>([]);
  useEffect(() => {
    const t = setInterval(() => {
      if (!captureRef.current.trackingActive) return;
      setTimeline((prev) => [...prev.slice(-59), stableState]);
    }, 1000);
    return () => clearInterval(t);
  }, [stableState]);

  // Attention sample buffer — 2Hz cadence with the exact video timestamp so the
  // teacher board and post-session report can pinpoint drops on the timeline.
  useEffect(() => {
    if (!sessionId) return;
    const tick = window.setInterval(() => {
      const latest = captureRef.current;
      if (!latest.currentSegmentId || latest.sensingPaused || !latest.trackingActive) return;
      if (!latest.demoMode && !latest.cameraOn) return;
      // If face isn't found while camera is on, that itself is "not attending" → sample as overloaded (distracted).
      const noFace = !latest.demoMode && latest.cameraOn && !latest.faceFound;
      const state: CognitiveState = noFace ? "overloaded" : latest.instantState;
      bufferRef.current.push({
        segment_id: latest.currentSegmentId,
        second_index: secondRef.current++,
        stable_state: state,
        confidence: noFace ? 0.4 : latest.confidence,
        raw_scores: Object.fromEntries(
          Object.entries(latest.scoresEMA ?? {}).filter(([, value]) => typeof value === "number"),
        ) as Record<string, number>,
        video_time_sec: latest.isVideoLesson ? Math.max(0, Math.floor(latest.videoTime ?? 0)) : null,
      });
      setSamplesCaptured((n) => n + 1);
    }, 500);
    const flush = window.setInterval(async () => {
      await flushPendingSamples(sessionId);
    }, 1500);
    return () => { clearInterval(tick); clearInterval(flush); };
  }, [sessionId, flushPendingSamples]);

  useEffect(() => {
    if (isVideoLesson && currentSegmentId && !cameraOn && !demoMode) setCameraOn(true);
  }, [isVideoLesson, currentSegmentId, cameraOn, demoMode, setCameraOn]);

  // Video-skip detector: watch (currentTime, wall clock) deltas. Forward skip = > +1.5s
  // beyond real elapsed while playing. Rewind = < -1.5s. Buffered & flushed every 2s.
  const skipBufferRef = useRef<VideoSkipEventInput[]>([]);
  const lastVideoTimeRef = useRef<number>(0);
  const lastWallRef = useRef<number>(Date.now());
  const [skipNotice, setSkipNotice] = useState<{ from: number; to: number } | null>(null);
  useEffect(() => {
    if (!isVideoLesson) return;
    lastVideoTimeRef.current = playback.currentTime ?? 0;
    lastWallRef.current = Date.now();
  }, [isVideoLesson, sessionId]);
  useEffect(() => {
    if (!isVideoLesson || !sessionId) return;
    const now = Date.now();
    const wallDelta = (now - lastWallRef.current) / 1000;
    const videoDelta = (playback.currentTime ?? 0) - lastVideoTimeRef.current;
    const prevTime = lastVideoTimeRef.current;
    const curTime = playback.currentTime ?? 0;
    lastVideoTimeRef.current = curTime;
    lastWallRef.current = now;
    if (!playback.playing) return;
    if (wallDelta > 5 || wallDelta <= 0) return; // ignore long gaps (pause/tab switch)
    const segs = data?.segments ?? [];
    const fromSeg = findSegmentAtTime(segs, prevTime)?.id ?? null;
    const toSeg = findSegmentAtTime(segs, curTime)?.id ?? null;
    if (videoDelta > wallDelta + 1.5) {
      const skipped = Math.max(0, Math.floor(videoDelta - wallDelta));
      const kind: VideoSkipEventInput["kind"] = skipped >= 20 ? "forward" : "fast_forward";
      skipBufferRef.current.push({
        from_sec: prevTime, to_sec: curTime, skipped_sec: skipped, kind,
        from_segment_id: fromSeg, to_segment_id: toSeg,
      });
      if (skipped >= 20) setSkipNotice({ from: prevTime, to: curTime });
    } else if (videoDelta < -1.5) {
      skipBufferRef.current.push({
        from_sec: prevTime, to_sec: curTime, skipped_sec: Math.floor(-videoDelta),
        kind: "rewind", from_segment_id: fromSeg, to_segment_id: toSeg,
      });
    }
  }, [playback.currentTime, playback.playing, isVideoLesson, sessionId, data?.segments]);

  useEffect(() => {
    if (!sessionId) return;
    const t = window.setInterval(() => {
      if (!skipBufferRef.current.length) return;
      const batch = skipBufferRef.current.splice(0, skipBufferRef.current.length);
      void flushSkipEventsFromClient(sessionId, batch).catch(() => {
        skipBufferRef.current.unshift(...batch);
      });
    }, 2000);
    return () => clearInterval(t);
  }, [sessionId]);

  // AI tutor
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [inp, setInp] = useState("");
  const [tutorBusy, setTutorBusy] = useState(false);
  const [tutorErr, setTutorErr] = useState<string | null>(null);

  const send = useCallback(async (text: string) => {
    if (!data) return;
    const next = [...chat, { role: "user" as const, content: text }];
    setChat(next); setInp(""); setTutorBusy(true); setTutorErr(null);
    try {
      const r = await tutorReply({ data: {
        courseId: data.lesson.course_id,
        segmentId: currentSegmentId ?? undefined,
        liveState: stableState,
        history: next,
      }});
      setChat([...next, { role: "assistant", content: r.content }]);
    } catch (e: any) { setTutorErr(e?.message ?? String(e)); }
    finally { setTutorBusy(false); }
  }, [chat, data, currentSegmentId, stableState]);

  // Proactive intervention — reacts to instant state after ~8s sustained trouble.
  const stuckRef = useRef<{ segId: string | null; startedAt: number; state: CognitiveState | null; offered: boolean }>({ segId: null, startedAt: 0, state: null, offered: false });
  const [banner, setBanner] = useState<{ text: string; action: () => void } | null>(null);
  useEffect(() => {
    const st = stuckRef.current;
    const troubled = instantState === "confused" || instantState === "overloaded" || instantState === "stressed";
    if (!troubled || !currentSegmentId || !trackingActive) {
      stuckRef.current = { segId: null, startedAt: 0, state: null, offered: false };
      setBanner(null);
      return;
    }
    if (st.segId !== currentSegmentId || st.state !== instantState) {
      stuckRef.current = { segId: currentSegmentId, startedAt: Date.now(), state: instantState, offered: false };
      return;
    }
    if (!st.offered && Date.now() - st.startedAt > 8_000) {
      st.offered = true;
      const seg = data?.segments.find((s: any) => s.id === currentSegmentId);
      const prompt = instantState === "overloaded"
        ? `I'm distracted / overloaded on this bit — can you give me the shortest possible summary? Section: "${(seg?.text ?? "").slice(0, 200)}"`
        : instantState === "stressed"
        ? `I'm stressed. Reassure me and give the one-line intuition for this section: "${(seg?.text ?? "").slice(0, 200)}"`
        : `I'm confused here — please explain with a simple analogy: "${(seg?.text ?? "").slice(0, 200)}"`;
      const action = () => {
        setBanner(null); void send(prompt);
        if (sessionId && currentSegmentId) {
          void logIntervention({ data: { sessionId, segmentId: currentSegmentId, triggerState: instantState, action: "tutor_prompt", taken: true } });
        }
      };
      setBanner({ text: `You've been ${instantState} on this section for a while. Want me to explain it differently?`, action });
      if (sessionId && currentSegmentId) {
        void logIntervention({ data: { sessionId, segmentId: currentSegmentId, triggerState: instantState, action: "tutor_prompt", taken: false } });
      }
    }
  }, [instantState, currentSegmentId, data, send, sessionId, trackingActive]);

  if (err) return <div className="max-w-4xl mx-auto p-8 text-red-400">{err}</div>;
  if (!data) return <div className="max-w-4xl mx-auto p-8 text-muted-foreground">Loading…</div>;
  if (!data.lesson) {
    return (
      <div className="max-w-4xl mx-auto p-8">
        <Link to="/learn" className="text-sm text-muted-foreground/70 hover:text-foreground">← Back to dashboard</Link>
        <div className="mt-6 rounded-2xl border border-amber-300/25 bg-amber-300/5 p-6 text-amber-50">
          <h1 className="text-xl font-semibold">Lesson unavailable</h1>
          <p className="mt-2 text-sm text-amber-100/75">{data.unavailableReason ?? "This lesson is not available for your account."}</p>
        </div>
      </div>
    );
  }

  const meta = STATE_META[instantState];
  const kind = data.lesson.kind as string;
  const totalSegs = data.segments.length;
  const seenCount = currentSegmentId
    ? Math.max(1, data.segments.findIndex((s: any) => s.id === currentSegmentId) + 1) : 0;
  const percent = totalSegs > 0 ? Math.round((seenCount / totalSegs) * 100) : 0;
  const mm = Math.floor(elapsedSec / 60), ss = elapsedSec % 60;
  const videoStatus = kind.startsWith("video")
    ? playback.status ?? (playback.playing ? "playing" : playback.ended ? "ended" : currentSegmentId ? "ready" : "loading")
    : "reading";
  const videoTone = videoStatus === "playing" ? "text-emerald-300"
    : videoStatus === "ready" ? "text-cyan-300"
    : videoStatus === "error" ? "text-red-300"
    : videoStatus === "loading" ? "text-amber-300"
    : "text-muted-foreground";

  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      <Link to="/learn" className="text-sm text-muted-foreground/70 hover:text-foreground">← Back to dashboard</Link>
      <div className="mt-2 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <div className="text-xs text-muted-foreground/60 uppercase tracking-widest">{data.lesson.courses?.title}</div>
          <h1 className="text-2xl font-semibold">{data.lesson.title}</h1>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground/70 font-mono">{mm}:{ss.toString().padStart(2, "0")}</span>
          <div className="px-3 py-1.5 rounded-full text-xs font-medium border" style={{ borderColor: meta.color, color: meta.color }}>
            ● {meta.label}
          </div>
          {sessionId && (
            <button onClick={() => void endSessionOnce(sessionId)}
              className="px-3 py-1.5 rounded-full text-xs bg-foreground/10 hover:bg-foreground/10">End session</button>
          )}
        </div>
      </div>

      {/* Progress bar */}
      <div className="mt-3 flex items-center gap-3">
        <div className="flex-1 h-1.5 rounded-full bg-foreground/10 overflow-hidden">
          <div className="h-full bg-gradient-to-r from-cyan-400 to-cyan-200 transition-all duration-500"
            style={{ width: `${percent}%` }} />
        </div>
        <span className="text-[10px] uppercase tracking-widest text-muted-foreground/60">{seenCount}/{totalSegs}</span>
      </div>

      {/* State timeline strip */}
      <div className="mt-3 flex items-center gap-2">
        <span className="text-[10px] uppercase tracking-widest text-muted-foreground/60">Last 60s</span>
        <div className="flex-1 flex gap-[2px]">
          {Array.from({ length: 60 }).map((_, i) => {
            const s = timeline[timeline.length - 60 + i];
            const bg = s ? `var(--state-${s})` : "rgba(255,255,255,0.05)";
            return <div key={i} className="flex-1 h-2 rounded-sm" style={{ background: bg }} />;
          })}
        </div>
      </div>

      {showPomodoro && (
        <div className="mt-4 rounded-xl border border-amber-300/40 bg-amber-300/5 p-3 flex items-center justify-between gap-3 flex-wrap">
          <div className="text-sm text-amber-100">You've studied {Math.floor(elapsedSec / 60)} min — a short break helps consolidate memory.</div>
          <button onClick={() => setPomodoroDismissed(true)} className="px-3 py-1.5 rounded bg-foreground/10 text-sm">Keep going</button>
        </div>
      )}

      {banner && (
        <div className="mt-4 rounded-xl border border-cyan-300/40 bg-cyan-300/5 p-3 flex items-center justify-between gap-3 flex-wrap">
          <div className="text-sm text-cyan-100">{banner.text}</div>
          <div className="flex gap-2">
            <button onClick={banner.action} className="px-3 py-1.5 rounded bg-cyan-400 text-primary-foreground text-sm font-medium">Yes, help</button>
            <button onClick={() => setBanner(null)} className="px-3 py-1.5 rounded bg-foreground/10 text-sm">No thanks</button>
          </div>
        </div>
      )}

      {endedSessionId && (
        <SessionSummaryModal sessionId={endedSessionId} onClose={() => setEndedSessionId(null)} />
      )}


      <div className="mt-5 grid lg:grid-cols-[1.4fr_1fr] gap-6">
        <article className="rounded-2xl border border-border bg-foreground/5 p-4 sm:p-6 leading-relaxed"
          style={{ borderColor: currentSegmentId ? meta.color + "55" : undefined, transition: "border-color 600ms" }}>
          {isVideoLesson && noFacePauseNotice && (
            <div className="mb-3 flex items-center justify-between gap-3 rounded-lg border border-amber-300/30 bg-amber-300/10 px-3 py-2 text-xs text-amber-100">
              <span>Paused — we couldn't see you for a moment. Press Play when you're back.</span>
              <button type="button" onClick={() => setNoFacePauseNotice(false)} className="rounded bg-foreground/10 px-2 py-0.5 hover:bg-foreground/15">Dismiss</button>
            </div>
          )}
          {isVideoLesson && skipNotice && (
            <div className="mb-3 flex items-center justify-between gap-3 rounded-lg border border-orange-300/30 bg-orange-300/10 px-3 py-2 text-xs text-orange-100">
              <span>
                You skipped {Math.max(1, Math.floor(skipNotice.to - skipNotice.from))}s ahead. Skipped segments don't count toward completion.
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => { videoControlRef.current?.seek(Math.max(0, skipNotice.from)); setSkipNotice(null); }}
                  className="rounded bg-orange-300 px-2 py-0.5 font-semibold text-primary-foreground hover:brightness-110"
                >
                  Jump back
                </button>
                <button type="button" onClick={() => setSkipNotice(null)} className="rounded bg-foreground/10 px-2 py-0.5 hover:bg-foreground/15">Dismiss</button>
              </div>
            </div>
          )}
          {kind === "video_youtube" && data.lesson.source_url && (
            <YouTubeView url={data.lesson.source_url} segments={data.segments} onSegment={setCurrentSegmentId} onPlayback={setPlayback} onControls={(c) => { videoControlRef.current = c; }} />
          )}
          {kind === "video_upload" && data.lesson.source_storage_path && (
            <VideoUploadView storagePath={data.lesson.source_storage_path} segments={data.segments} onSegment={setCurrentSegmentId} onPlayback={setPlayback} onControls={(c) => { videoControlRef.current = c; }} />
          )}
          {kind === "pdf" && data.lesson.source_storage_path && (
            <PdfView storagePath={data.lesson.source_storage_path} segments={data.segments} onSegment={setCurrentSegmentId} />
          )}
          {kind === "image_gallery" && (
            <ImageGalleryView segments={data.segments} onSegment={setCurrentSegmentId} />
          )}
          {(kind === "text" || kind === "slides") && (
            <TextView segments={data.segments} onSegment={setCurrentSegmentId} />
          )}
        </article>

        <aside className="space-y-4">
          <div className="rounded-2xl border border-border bg-foreground/5 p-4">
            <div className="flex items-center justify-between">
              <div className="font-semibold text-sm">Cognitive sensor</div>
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <input type="checkbox" checked={demoMode} onChange={(e) => setDemoMode(e.target.checked)} />
                Demo
              </label>
            </div>
            <div className="mt-2">
              <WebcamModule enabled={cameraOn || demoMode} demoMode={demoMode} paused={sensingPaused || (isVideoLesson && !playback.playing)} fpsCap={fpsCap}
                onScores={ingestScores} onAttention={ingestAttention} onMetrics={handleSensorMetrics} />
            </div>
            {/* Live gaze / eyes / head badges */}
            <div className="mt-2 grid grid-cols-4 gap-1.5 text-[10px]">
              <AttentionPill label="Gaze" value={attention ? (attention.lookingAway ? "away" : "on") : "—"} good={!!attention && !attention.lookingAway} />
              <AttentionPill label="Eyes" value={attention ? (attention.eyesClosed ? "closed" : "open") : "—"} good={!!attention && !attention.eyesClosed} />
              <AttentionPill label="Head" value={attention ? (attention.headDown ? "down" : "forward") : "—"} good={!!attention && !attention.headDown} />
              <AttentionPill label="Attn" value={attention ? `${Math.round(attention.attentionScore * 100)}%` : "—"} good={!!attention && attention.attentionScore > 0.6} />
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] text-muted-foreground/70">
              <SensorMetric label="Video" value={videoStatus} tone={videoTone} />
              <SensorMetric label="Tracking" value={trackingActive ? "active" : "paused"} tone={trackingActive ? "text-emerald-300" : "text-amber-300"} />
              <SensorMetric label="Face" value={demoMode ? "demo" : perf.faceFound ? "detected" : cameraOn ? "searching" : "off"} tone={demoMode || perf.faceFound ? "text-emerald-300" : "text-amber-300"} />
              <SensorMetric label="Samples" value={`${samplesCaptured}`} tone={samplesCaptured > 0 ? "text-cyan-300" : "text-muted-foreground"} />
              <SensorMetric label="State" value={instantState} tone={instantState === "focused" ? "text-emerald-300" : instantState === "stressed" ? "text-violet-300" : instantState === "overloaded" ? "text-amber-300" : "text-red-300"} />
            </div>
            {lastFlushAt && <div className="mt-2 text-[11px] text-foreground/35">Last report sync {new Date(lastFlushAt).toLocaleTimeString()}</div>}
            <div className="mt-2 flex gap-2 text-xs">
              <button onClick={() => setCameraOn(!cameraOn)} className="px-2 py-1 rounded bg-foreground/10 hover:bg-foreground/10">
                {cameraOn ? "Stop camera" : "Start camera"}
              </button>
              <button onClick={() => setSensingPaused(!sensingPaused)} className="px-2 py-1 rounded bg-foreground/10 hover:bg-foreground/10">
                {sensingPaused ? "Resume" : "Pause"}
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-foreground/5 p-4 flex flex-col" style={{ minHeight: 420 }}>
            <div className="font-semibold text-sm">AI tutor</div>
            <div className="text-xs text-muted-foreground/70">Answers from THIS classroom only. Adapts to your current state ({meta.label}).</div>
            <div className="mt-3 flex-1 overflow-y-auto space-y-3 pr-1" style={{ maxHeight: 360 }}>
              {chat.length === 0 && <div className="text-sm text-muted-foreground/70">Ask anything about this lesson. I'll cite course material.</div>}
              {chat.map((m, i) => (
                <div key={i} className={`text-sm rounded-lg p-3 ${m.role === "user" ? "bg-cyan-400/10 text-cyan-50" : "bg-foreground/5 text-foreground/85"}`}>
                  <div className="text-[10px] uppercase tracking-widest text-muted-foreground/60 mb-1">{m.role}</div>
                  <div className="whitespace-pre-wrap">{m.content}</div>
                </div>
              ))}
              {tutorBusy && <div className="text-xs text-muted-foreground/70">Thinking…</div>}
              {tutorErr && <div className="text-xs text-red-400">{tutorErr}</div>}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); if (inp.trim()) void send(inp.trim()); }}
              className="mt-3 flex gap-2">
              <input value={inp} onChange={(e) => setInp(e.target.value)} placeholder="Ask about this lesson…"
                className="flex-1 h-10 px-3 rounded-lg bg-foreground/10 border border-border text-sm" />
              <button disabled={tutorBusy || !inp.trim()} className="h-10 px-3 rounded-lg bg-cyan-400 text-primary-foreground text-sm font-semibold disabled:opacity-50">
                Ask
              </button>
            </form>
          </div>
        </aside>
      </div>
    </div>
  );
}

// ==================== Teacher preview ====================

function TeacherPreviewPage({ lessonId }: { lessonId: string }) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [, setCurrentSegmentId] = useState<string | null>(null);
  const [, setPlayback] = useState<PlaybackTelemetry>({ playing: false, currentTime: 0 });

  useEffect(() => {
    setErr(null);
    setData(null);
    getLessonForStudentFromClient(lessonId).then(setData).catch((e) => setErr(e.message));
  }, [lessonId]);

  if (err) return <div className="max-w-4xl mx-auto p-8 text-red-400">{err}</div>;
  if (!data) return <div className="max-w-4xl mx-auto p-8 text-muted-foreground">Loading…</div>;
  if (!data.lesson) {
    return (
      <div className="max-w-4xl mx-auto p-8">
        <Link to="/teacher" className="text-sm text-muted-foreground/70 hover:text-foreground">← Back to courses</Link>
        <div className="mt-6 rounded-2xl border border-amber-300/25 bg-amber-300/5 p-6 text-amber-50">
          <h1 className="text-xl font-semibold">Lesson unavailable</h1>
          <p className="mt-2 text-sm text-amber-100/75">{data.unavailableReason ?? "This lesson is not available."}</p>
        </div>
      </div>
    );
  }

  const kind = data.lesson.kind as string;
  const courseId = data.lesson.course_id as string | undefined;

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      {courseId ? (
        <Link to="/teacher/courses/$courseId" params={{ courseId }} className="text-sm text-muted-foreground/70 hover:text-foreground">← Back to classroom</Link>
      ) : (
        <Link to="/teacher" className="text-sm text-muted-foreground/70 hover:text-foreground">← Back to courses</Link>
      )}
      <div className="mt-2 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <div className="text-xs text-muted-foreground/60 uppercase tracking-widest">{data.lesson.courses?.title}</div>
          <h1 className="text-2xl font-semibold">{data.lesson.title}</h1>
        </div>
        <div className="px-3 py-1.5 rounded-full text-xs font-medium border border-cyan-300/40 text-cyan-200 bg-cyan-300/5">
          Teacher preview · no attention tracking
        </div>
      </div>

      <article className="mt-5 rounded-2xl border border-border bg-foreground/5 p-4 sm:p-6 leading-relaxed">
        {kind === "video_youtube" && data.lesson.source_url && (
          <YouTubeView url={data.lesson.source_url} segments={data.segments} onSegment={setCurrentSegmentId} onPlayback={setPlayback} />
        )}
        {kind === "video_upload" && data.lesson.source_storage_path && (
          <VideoUploadView storagePath={data.lesson.source_storage_path} segments={data.segments} onSegment={setCurrentSegmentId} onPlayback={setPlayback} />
        )}
        {kind === "pdf" && data.lesson.source_storage_path && (
          <PdfView storagePath={data.lesson.source_storage_path} segments={data.segments} onSegment={setCurrentSegmentId} />
        )}
        {kind === "image_gallery" && (
          <ImageGalleryView segments={data.segments} onSegment={setCurrentSegmentId} />
        )}
        {(kind === "text" || kind === "slides") && (
          <TextView segments={data.segments} onSegment={setCurrentSegmentId} />
        )}
      </article>
    </div>
  );
}

// ==================== Views ====================


function TextView({ segments, onSegment }: { segments: any[]; onSegment: (id: string) => void }) {
  const refs = useRef<Map<string, HTMLElement>>(new Map());
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    const obs = new IntersectionObserver((entries) => {
      const visible = entries.filter((e) => e.isIntersecting);
      if (visible.length) {
        visible.sort((a, b) => Math.abs(a.boundingClientRect.top - 120) - Math.abs(b.boundingClientRect.top - 120));
        const id = (visible[0].target as HTMLElement).dataset.segmentId;
        if (id) { setActive(id); onSegment(id); }
      }
    }, { rootMargin: "-120px 0px -50% 0px", threshold: [0, 0.5, 1] });
    refs.current.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [segments, onSegment]);
  return (
    <>
      {segments.map((seg) => (
        <section key={seg.id}
          ref={(el) => { if (el) refs.current.set(seg.id, el); }}
          data-segment-id={seg.id}
          className={`py-4 border-l-2 pl-4 my-2 transition-colors ${active === seg.id ? "border-cyan-300 bg-cyan-300/[0.03]" : "border-border/60"}`}>
          <div className="text-[10px] uppercase tracking-widest text-foreground/30">#{seg.order_index + 1}</div>
          <p className="mt-1 whitespace-pre-wrap text-foreground/85">{seg.text}</p>
        </section>
      ))}
    </>
  );
}

function SensorMetric({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="rounded-md border border-border bg-foreground/5 px-2 py-1.5">
      <div className="uppercase tracking-widest text-foreground/35">{label}</div>
      <div className={`font-semibold ${tone}`}>{value}</div>
    </div>
  );
}

function AttentionPill({ label, value, good }: { label: string; value: string; good: boolean }) {
  return (
    <div className={`rounded-md border px-2 py-1 text-center ${good ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200" : "border-amber-400/30 bg-amber-400/10 text-amber-200"}`}>
      <div className="uppercase tracking-widest text-[9px] text-muted-foreground/70">{label}</div>
      <div className="font-semibold">{value}</div>
    </div>
  );
}

interface VideoControls { play: () => void; pause: () => void; seek: (sec: number) => void; }

function YouTubeView({ url, segments, onSegment, onPlayback, onControls }: { url: string; segments: any[]; onSegment: (id: string) => void; onPlayback: (p: PlaybackTelemetry) => void; onControls?: (c: VideoControls | null) => void }) {
  const generatedId = useId();
  const playerHostId = useMemo(() => `yt-player-${generatedId.replace(/[^a-zA-Z0-9_-]/g, "")}`, [generatedId]);
  const playerRef = useRef<YouTubePlayer | null>(null);
  const videoId = useMemo(() => parseYouTubeVideoId(url), [url]);
  const [active, setActive] = useState<string | null>(segments[0]?.id ?? null);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [useApi, setUseApi] = useState(false); // true once YT API mounted; false = plain iframe fallback
  const [status, setStatus] = useState<VideoStatus>("loading");
  const activeRef = useRef<string | null>(segments[0]?.id ?? null);
  const [currentTime, setCurrentTime] = useState(0);
  const [fallbackAutoplay, setFallbackAutoplay] = useState(false);

  const updateSegmentForTime = useCallback((seconds: number) => {
    if (!segments.length) return;
    const seg = findSegmentAtTime(segments, seconds);
    if (seg && seg.id !== activeRef.current) {
      activeRef.current = seg.id;
      setActive(seg.id);
      onSegment(seg.id);
    }
  }, [segments, onSegment]);

  useEffect(() => {
    if (segments[0]) {
      activeRef.current = segments[0].id;
      setActive(segments[0].id);
      onSegment(segments[0].id);
      onPlayback({ playing: false, currentTime: 0, status: videoId ? "loading" : "error" });
    }
  }, [segments, onSegment, onPlayback, videoId]);

  useEffect(() => {
    if (!videoId) {
      setPlayerError("This YouTube link is invalid or unsupported.");
      setStatus("error");
      onPlayback({ playing: false, currentTime: 0, status: "error" });
      return;
    }
    setPlayerError(null);
    setUseApi(false);
    setFallbackAutoplay(false);
    setStatus("loading");
    onPlayback({ playing: false, currentTime: 0, status: "loading" });
    let cancelled = false;
    let poll: number | null = null;
    const apiTimeout = window.setTimeout(() => {
      // API didn't come online — leave fallback iframe visible, mark ready
      if (!cancelled && !playerRef.current) {
        setStatus("ready");
        onPlayback({ playing: false, currentTime: 0, status: "ready" });
      }
    }, 3000);
    loadYouTubeApi().then(() => {
      if (cancelled || !window.YT?.Player) return;
      window.clearTimeout(apiTimeout);
      const mountPlayer = () => {
        const host = document.getElementById(playerHostId);
        if (cancelled || !host || !window.YT?.Player) return;
        playerRef.current?.destroy?.();
        try {
          playerRef.current = new window.YT.Player(playerHostId, {
          videoId,
          playerVars: {
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              setUseApi(true);
              setStatus("ready");
              onPlayback({ playing: false, currentTime: 0, status: "ready" });
              updateSegmentForTime(0);
              poll = window.setInterval(() => {
                const player = playerRef.current;
                const seconds = Math.max(0, Math.floor(player?.getCurrentTime?.() ?? 0));
                const state = player?.getPlayerState?.();
                const nextStatus = state === window.YT?.PlayerState?.PLAYING ? "playing"
                  : state === window.YT?.PlayerState?.ENDED ? "ended"
                  : state === window.YT?.PlayerState?.PAUSED ? "paused"
                  : "ready";
                setCurrentTime(seconds);
                setStatus(nextStatus);
                onPlayback({ playing: nextStatus === "playing", currentTime: seconds, ended: nextStatus === "ended", status: nextStatus });
                updateSegmentForTime(seconds);
              }, 400);
            },
            onStateChange: () => {
              const player = playerRef.current;
              const seconds = Math.max(0, Math.floor(player?.getCurrentTime?.() ?? 0));
              const state = player?.getPlayerState?.();
              const nextStatus = state === window.YT?.PlayerState?.PLAYING ? "playing"
                : state === window.YT?.PlayerState?.ENDED ? "ended"
                : state === window.YT?.PlayerState?.PAUSED ? "paused"
                : "ready";
              setCurrentTime(seconds);
              setStatus(nextStatus);
              onPlayback({ playing: nextStatus === "playing", currentTime: seconds, ended: nextStatus === "ended", status: nextStatus });
              updateSegmentForTime(seconds);
            },
            onError: () => {
              setStatus("error");
              setPlayerError("This YouTube video cannot be embedded here. Check the link or use a public embeddable video.");
              onPlayback({ playing: false, currentTime: 0, status: "error" });
            },
          },
          });
        } catch {
          setUseApi(false);
          setStatus("ready");
          onPlayback({ playing: false, currentTime: 0, status: "ready" });
        }
      };
      if (document.getElementById(playerHostId)) mountPlayer();
      else window.requestAnimationFrame(mountPlayer);
    });
    return () => {
      cancelled = true;
      window.clearTimeout(apiTimeout);
      if (poll) window.clearInterval(poll);
      onPlayback({ playing: false, currentTime: 0, status: "paused" });
      try { playerRef.current?.destroy?.(); } catch { /* YT may have already detached */ }
      playerRef.current = null;
      // Reset host so a re-mount starts clean without React ever touching YT's swapped node
      const host = document.getElementById(playerHostId);
      if (host) { try { host.innerHTML = ""; } catch { /* noop */ } }
    };
  }, [videoId, playerHostId, updateSegmentForTime, onPlayback]);

  const play = useCallback(() => {
    setPlayerError(null);
    const player = playerRef.current;
    if (useApi && player?.playVideo) {
      player.playVideo();
      const seconds = Math.max(0, Math.floor(player.getCurrentTime?.() ?? currentTime));
      setStatus("playing");
      onPlayback({ playing: true, currentTime: seconds, status: "playing" });
      return;
    }
    setFallbackAutoplay(true);
    setStatus("playing");
    onPlayback({ playing: true, currentTime, status: "playing" });
  }, [useApi, currentTime, onPlayback]);

  const pause = useCallback(() => {
    const player = playerRef.current;
    if (useApi && player?.pauseVideo) {
      player.pauseVideo();
      setStatus("paused");
      onPlayback({ playing: false, currentTime, status: "paused" });
      return;
    }
    // Fallback: no programmatic control, force reload without autoplay
    setFallbackAutoplay(false);
    setStatus("paused");
    onPlayback({ playing: false, currentTime, status: "paused" });
  }, [useApi, currentTime, onPlayback]);

  const seek = useCallback((sec: number) => {
    const player = playerRef.current;
    const target = Math.max(0, Math.floor(sec));
    if (useApi && player?.seekTo) {
      try { player.seekTo(target, true); } catch { /* noop */ }
      setCurrentTime(target);
      onPlayback({ playing: status === "playing", currentTime: target, status });
    }
  }, [useApi, status, onPlayback]);

  useEffect(() => {
    onControls?.({ play, pause, seek });
    return () => onControls?.(null);
  }, [play, pause, seek, onControls]);

  const activeSegment = segments.find((s) => s.id === active);
  const isPlaying = status === "playing";
  const showStartOverlay = !isPlaying && status !== "loading" && status !== "error";

  return (
    <div>
      {videoId && (
        <div className="relative aspect-video mb-3 rounded-lg overflow-hidden border border-border bg-black">
          {/* Stable YT host — mounted once, React never conditionally removes it.
              YT.Player will replace this node's contents; we assign the id via ref
              so React never re-owns the swapped iframe. */}
          <div
            ref={(el) => { if (el) el.id = playerHostId; }}
            className="absolute inset-0 h-full w-full"
          />
          {/* Fallback iframe overlays the host until the API player is ready.
              Once useApi=true, we stop rendering the fallback and YT's iframe
              (living inside the host div) is what the user sees. */}
          {!useApi && (
            <iframe
              key={`fallback-${videoId}-${fallbackAutoplay ? "play" : "idle"}`}
              src={`https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1&playsinline=1&autoplay=${fallbackAutoplay ? 1 : 0}`}
              title="Lesson video"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              className="absolute inset-0 h-full w-full"
            />
          )}
          {showStartOverlay && (
            <button
              type="button"
              onClick={play}
              className="absolute inset-0 grid place-items-center bg-foreground/10 text-foreground transition hover:bg-foreground/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300"
              aria-label={status === "paused" ? "Resume lesson video" : "Start lesson video"}
            >
              <span className="rounded-full border border-cyan-200/60 bg-cyan-300 px-6 py-2.5 text-sm font-semibold uppercase tracking-widest text-primary-foreground shadow-lg shadow-cyan-500/20">
                ▶ {status === "paused" ? "Resume video" : "Start video"}
              </span>
            </button>
          )}
        </div>
      )}
      {/* Persistent control bar */}
      <div className="mb-3 flex items-center gap-2 rounded-lg border border-border bg-foreground/5 px-3 py-2 text-xs">
        {isPlaying ? (
          <button
            type="button"
            onClick={pause}
            className="rounded bg-amber-300 px-3 py-1 font-semibold uppercase tracking-widest text-primary-foreground hover:brightness-110"
            aria-label="Pause lesson video"
          >
            ❚❚ Pause
          </button>
        ) : (
          <button
            type="button"
            onClick={play}
            disabled={status === "loading" || status === "error"}
            className="rounded bg-cyan-300 px-3 py-1 font-semibold uppercase tracking-widest text-primary-foreground hover:brightness-110 disabled:opacity-40"
            aria-label={status === "paused" ? "Resume lesson video" : "Play lesson video"}
          >
            ▶ {status === "paused" ? "Resume" : "Play"}
          </button>
        )}
        <span className="font-mono text-muted-foreground">{fmt(currentTime)}</span>
        <span className={`ml-auto rounded px-2 py-0.5 font-semibold uppercase tracking-widest ${
          status === "playing" ? "bg-emerald-400/20 text-emerald-200"
          : status === "paused" ? "bg-amber-400/20 text-amber-200"
          : status === "error" ? "bg-red-400/20 text-red-200"
          : "bg-foreground/10 text-muted-foreground"
        }`}>{status}</span>
      </div>
      {playerError && (
        <div className="mb-4 rounded-lg border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-100">
          {playerError}
        </div>
      )}
      <div className="rounded-lg border border-cyan-400/20 bg-cyan-400/[0.04] p-3">
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="uppercase tracking-widest text-cyan-200">Auto-synced segment</span>
          <span className="font-mono text-muted-foreground">{fmt(currentTime)}</span>
        </div>
        <div className="mt-2 text-sm text-foreground/80">
          {activeSegment ? (
            <>
              Window {activeSegment.order_index + 1} · {fmt(activeSegment.start_sec)}–{fmt(activeSegment.end_sec)}
              <span className="block mt-1 text-foreground/55 line-clamp-2">{activeSegment.text}</span>
            </>
          ) : "Waiting for playback…"}
        </div>
      </div>
    </div>
  );
}

function VideoUploadView({ storagePath, segments, onSegment, onPlayback, onControls }: { storagePath: string; segments: any[]; onSegment: (id: string) => void; onPlayback: (p: PlaybackTelemetry) => void; onControls?: (c: VideoControls | null) => void }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    onControls?.({
      play: () => { void videoRef.current?.play().catch(() => {}); },
      pause: () => { videoRef.current?.pause(); },
      seek: (sec: number) => { const v = videoRef.current; if (v) v.currentTime = Math.max(0, sec); },
    });
    return () => onControls?.(null);
  }, [onControls]);
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const activeRef = useRef<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [status, setStatus] = useState<VideoStatus>("loading");
  useEffect(() => {
    setUrl(null);
    setErr(null);
    setStatus("loading");
    onPlayback({ playing: false, currentTime: 0, status: "loading" });
    getMediaSignedUrlFromClient(storagePath, 60 * 60 * 2)
      .then((r) => setUrl(r.url)).catch((e) => {
        setStatus("error");
        setErr(e.message);
        onPlayback({ playing: false, currentTime: 0, status: "error" });
      });
  }, [storagePath, onPlayback]);

  function reportVideoState(video: HTMLVideoElement, forcedStatus?: VideoStatus) {
    const t = Math.max(0, Math.floor(video.currentTime));
    const nextStatus: VideoStatus = forcedStatus ?? (video.ended ? "ended" : video.paused ? "paused" : "playing");
    setCurrentTime(t);
    setStatus(nextStatus);
    onPlayback({ playing: nextStatus === "playing", currentTime: t, ended: nextStatus === "ended", status: nextStatus });
    const seg = findSegmentAtTime(segments, t);
    if (seg && seg.id !== activeRef.current) {
      activeRef.current = seg.id;
      setActive(seg.id);
      onSegment(seg.id);
    }
  }

  function onLoaded(e: React.SyntheticEvent<HTMLVideoElement>) {
    setStatus("ready");
    setCurrentTime(0);
    onPlayback({ playing: false, currentTime: 0, status: "ready" });
    const first = segments[0];
    if (first && !activeRef.current) {
      activeRef.current = first.id;
      setActive(first.id);
      onSegment(first.id);
    }
  }

  if (err) return <div className="rounded-lg border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-100">Could not load video: {err}</div>;
  if (!url) return <div className="text-muted-foreground/70 text-sm">Loading video…</div>;
  return (
    <div>
      <video ref={videoRef} src={url} controls onLoadedMetadata={onLoaded}
        onTimeUpdate={(e) => reportVideoState(e.currentTarget)}
        onPlaying={(e) => reportVideoState(e.currentTarget, "playing")}
        onPlay={(e) => reportVideoState(e.currentTarget, "ready")}
        onPause={(e) => reportVideoState(e.currentTarget, "paused")}
        onSeeking={(e) => reportVideoState(e.currentTarget, "paused")}
        onSeeked={(e) => reportVideoState(e.currentTarget)}
        onWaiting={(e) => reportVideoState(e.currentTarget, "ready")}
        onEnded={(e) => reportVideoState(e.currentTarget, "ended")}
        onError={() => {
        setStatus("error");
        setErr("The uploaded video file could not be played. Try re-uploading it in a browser-supported format like MP4/H.264.");
        onPlayback({ playing: false, currentTime, status: "error" });
      }} className="w-full rounded-lg border border-border aspect-video bg-black" />
      <VideoStatusStrip status={status} detail="time synced" />
      <div className="mt-3 rounded-lg border border-cyan-400/20 bg-cyan-400/[0.04] p-3 text-xs text-muted-foreground">
        <div className="flex items-center justify-between gap-3">
          <span className="uppercase tracking-widest text-cyan-200">Auto-synced window</span>
          <span className="font-mono text-muted-foreground">{fmt(currentTime)}</span>
        </div>
        <div className="mt-2">
          {active ? segments.find((s) => s.id === active)?.text.slice(0, 120) : "waiting for video"}
        </div>
      </div>
    </div>
  );
}

function VideoStatusStrip({ status, detail, onPrimaryAction }: { status: VideoStatus; detail: string; onPrimaryAction?: () => void }) {
  const tone = status === "playing" ? "bg-emerald-400 text-primary-foreground"
    : status === "ready" ? "bg-cyan-300 text-primary-foreground"
    : status === "error" ? "bg-red-400 text-primary-foreground"
    : status === "loading" ? "bg-amber-300 text-primary-foreground"
    : "bg-foreground/10 text-foreground/75";
  return (
    <div className="mb-3 flex items-center justify-between gap-3 rounded-lg border border-border bg-foreground/5 px-3 py-2 text-xs">
      {onPrimaryAction ? (
        <button
          type="button"
          onClick={onPrimaryAction}
          className={`rounded px-2 py-1 font-semibold uppercase tracking-widest transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-200 ${tone}`}
          aria-label={status === "paused" ? "Resume lesson video from status bar" : "Start lesson video from status bar"}
        >
          {status}
        </button>
      ) : (
        <span className={`rounded px-2 py-1 font-semibold uppercase tracking-widest ${tone}`}>{status}</span>
      )}
      <span className="text-foreground/45">{detail}</span>
    </div>
  );
}

function parseYouTubeVideoId(rawUrl: string) {
  try {
    const u = new URL(rawUrl.trim());
    const host = u.hostname.replace(/^www\./, "");
    const cleanId = (value: string | null | undefined) => (value ?? "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32);
    if (host === "youtu.be") return cleanId(u.pathname.split("/").filter(Boolean)[0]);
    if (!host.includes("youtube.com")) return "";
    if (u.pathname.startsWith("/embed/")) return cleanId(u.pathname.split("/").filter(Boolean)[1]);
    if (u.pathname.startsWith("/shorts/")) return cleanId(u.pathname.split("/").filter(Boolean)[1]);
    return cleanId(u.searchParams.get("v"));
  } catch {
    return "";
  }
}

function findSegmentAtTime(segments: any[], timeSec: number) {
  if (!segments.length) return null;
  const exact = segments.find((s) => {
    const start = s.start_sec ?? 0;
    const end = s.end_sec ?? Number.POSITIVE_INFINITY;
    return timeSec >= start && timeSec < end;
  });
  if (exact) return exact;
  return [...segments]
    .filter((s) => (s.start_sec ?? 0) <= timeSec)
    .sort((a, b) => (b.start_sec ?? 0) - (a.start_sec ?? 0))[0] ?? segments[0];
}

function PdfView({ storagePath, segments, onSegment }: { storagePath: string; segments: any[]; onSegment: (id: string) => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const totalPages = segments.length;
  useEffect(() => {
    getMediaSignedUrlFromClient(storagePath, 60 * 60 * 2)
      .then((r) => setUrl(r.url)).catch((e) => setErr(e.message));
  }, [storagePath]);
  useEffect(() => {
    const seg = segments.find((s) => s.page_number === page) ?? segments[page - 1];
    if (seg) onSegment(seg.id);
  }, [page, segments, onSegment]);

  if (err) return <div className="text-red-400 text-sm">{err}</div>;
  if (!url) return <div className="text-muted-foreground/70 text-sm">Loading PDF…</div>;
  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <div className="text-xs text-muted-foreground/70">Page {page} of {totalPages}</div>
        <div className="flex gap-2">
          <button onClick={() => setPage((p) => Math.max(1, p - 1))} className="h-8 px-3 rounded bg-foreground/10 hover:bg-foreground/10 text-sm">← Prev</button>
          <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="h-8 px-3 rounded bg-foreground/10 hover:bg-foreground/10 text-sm">Next →</button>
        </div>
      </div>
      <div className="aspect-[8.5/11] max-h-[75vh] rounded-lg overflow-hidden border border-border bg-white">
        <iframe src={`${url}#page=${page}&view=FitH`} title="PDF" className="w-full h-full" />
      </div>
      {segments[page - 1]?.text && segments[page - 1].text !== `Page ${page}` && (
        <p className="mt-3 text-sm text-muted-foreground whitespace-pre-wrap">{segments[page - 1].text}</p>
      )}
    </div>
  );
}

function ImageGalleryView({ segments, onSegment }: { segments: any[]; onSegment: (id: string) => void }) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    (async () => {
      const map: Record<string, string> = {};
      for (const s of segments) {
        if (s.thumbnail_url) {
          try {
            const r = await getMediaSignedUrlFromClient(s.thumbnail_url, 60 * 60 * 2);
            map[s.id] = r.url;
          } catch { /* skip */ }
        }
      }
      setUrls(map);
    })();
  }, [segments]);
  useEffect(() => { if (segments[idx]) onSegment(segments[idx].id); }, [idx, segments, onSegment]);
  const cur = segments[idx];
  if (!cur) return null;
  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <div className="text-xs text-muted-foreground/70">Image {idx + 1} of {segments.length}</div>
        <div className="flex gap-2">
          <button onClick={() => setIdx((i) => Math.max(0, i - 1))} className="h-8 px-3 rounded bg-foreground/10 hover:bg-foreground/10 text-sm">← Prev</button>
          <button onClick={() => setIdx((i) => Math.min(segments.length - 1, i + 1))} className="h-8 px-3 rounded bg-foreground/10 hover:bg-foreground/10 text-sm">Next →</button>
        </div>
      </div>
      {urls[cur.id]
        ? <img src={urls[cur.id]} alt={cur.text} className="w-full max-h-[70vh] object-contain rounded-lg border border-border bg-foreground/5" />
        : <div className="aspect-video rounded-lg bg-foreground/5 grid place-items-center text-muted-foreground/60">Loading image…</div>}
      {cur.text && <p className="mt-3 text-sm text-foreground/80 whitespace-pre-wrap">{cur.text}</p>}
    </div>
  );
}

function fmt(n: number | null | undefined) {
  if (n == null) return "";
  const m = Math.floor(n / 60), s = n % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}
