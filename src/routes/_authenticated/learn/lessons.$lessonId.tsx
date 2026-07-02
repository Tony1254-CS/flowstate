import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { getLessonForStudent } from "@/lib/courses.functions";
import { startStudySession, endStudySession, flushSamples, logIntervention } from "@/lib/samples.functions";
import { tutorReply } from "@/lib/tutor.functions";
import { WebcamModule } from "@/components/WebcamModule";
import { useSession } from "@/lib/session-context";
import { useStableState } from "@/lib/use-stable-state";
import type { CognitiveState } from "@/lib/cognitive";
import { STATE_META } from "@/lib/cognitive";

export const Route = createFileRoute("/_authenticated/learn/lessons/$lessonId")({
  component: LessonPage,
});

interface ChatMsg { role: "user" | "assistant"; content: string; }

function LessonPage() {
  const { lessonId } = useParams({ from: "/_authenticated/learn/lessons/$lessonId" });
  const { session, ingestScores, cameraOn, setCameraOn, demoMode, setDemoMode, sensingPaused, setSensingPaused, fpsCap, setPerf } = useSession();
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);

  // Stable UI state (12s dwell) — so the reader isn't distracted by micro-blips.
  const stableState = useStableState(session.state, 12000);

  useEffect(() => {
    getLessonForStudent({ data: { lessonId } }).then(setData).catch((e) => setErr(e.message));
  }, [lessonId]);

  useEffect(() => {
    startStudySession({ data: { lessonId } }).then((r) => setSessionId(r.sessionId)).catch(() => {});
    return () => {
      // Best-effort end
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      // sessionId not yet available in cleanup closure — we'll skip end if not set
    };
  }, [lessonId]);

  useEffect(() => {
    if (!sessionId) return;
    const beforeUnload = () => { void endStudySession({ data: { sessionId } }); };
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      void endStudySession({ data: { sessionId } });
    };
  }, [sessionId]);

  // Segment tracking by IntersectionObserver
  const [currentSegmentId, setCurrentSegmentId] = useState<string | null>(null);
  const segmentRefs = useRef<Map<string, HTMLElement>>(new Map());

  useEffect(() => {
    if (!data) return;
    const observer = new IntersectionObserver((entries) => {
      // Pick the entry closest to top-third of viewport
      const visible = entries.filter((e) => e.isIntersecting);
      if (visible.length) {
        visible.sort((a, b) => Math.abs(a.boundingClientRect.top - 120) - Math.abs(b.boundingClientRect.top - 120));
        const id = (visible[0].target as HTMLElement).dataset.segmentId;
        if (id) setCurrentSegmentId(id);
      }
    }, { rootMargin: "-120px 0px -50% 0px", threshold: [0, 0.5, 1] });
    segmentRefs.current.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [data]);

  // Attention sample buffer + flush loop
  const bufferRef = useRef<Array<{ segment_id: string; second_index: number; stable_state: CognitiveState; confidence: number }>>([]);
  const secondRef = useRef(0);
  useEffect(() => {
    if (!sessionId) return;
    const tick = window.setInterval(() => {
      if (!currentSegmentId || sensingPaused) return;
      bufferRef.current.push({
        segment_id: currentSegmentId,
        second_index: secondRef.current++,
        stable_state: stableState,
        confidence: session.confidence,
      });
    }, 1000);
    const flush = window.setInterval(async () => {
      if (bufferRef.current.length === 0) return;
      const batch = bufferRef.current.splice(0, bufferRef.current.length);
      try { await flushSamples({ data: { sessionId, batch } }); }
      catch { /* keep going */ }
    }, 5000);
    return () => { clearInterval(tick); clearInterval(flush); };
  }, [sessionId, currentSegmentId, stableState, session.confidence, sensingPaused]);

  // ==== AI Tutor ====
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
    } catch (e: any) {
      setTutorErr(e?.message ?? String(e));
    } finally { setTutorBusy(false); }
  }, [chat, data, currentSegmentId, stableState]);

  // Proactive intervention: if stuck in confused/overloaded on same segment for >25s, offer help
  const stuckRef = useRef<{ segId: string | null; startedAt: number; state: CognitiveState | null; offered: boolean }>({ segId: null, startedAt: 0, state: null, offered: false });
  const [banner, setBanner] = useState<{ text: string; action: () => void } | null>(null);

  useEffect(() => {
    const st = stuckRef.current;
    const troubled = stableState === "confused" || stableState === "overloaded" || stableState === "stressed";
    if (!troubled || !currentSegmentId) {
      stuckRef.current = { segId: null, startedAt: 0, state: null, offered: false };
      setBanner(null);
      return;
    }
    if (st.segId !== currentSegmentId || st.state !== stableState) {
      stuckRef.current = { segId: currentSegmentId, startedAt: Date.now(), state: stableState, offered: false };
      return;
    }
    if (!st.offered && Date.now() - st.startedAt > 25_000) {
      st.offered = true;
      const seg = data?.segments.find((s: any) => s.id === currentSegmentId);
      const prompt = stableState === "overloaded"
        ? `I'm overloaded on this bit — can you give me the shortest possible summary? Section: "${(seg?.text ?? "").slice(0, 200)}"`
        : stableState === "stressed"
        ? `I'm stressed. Reassure me and give the one-line intuition for this section: "${(seg?.text ?? "").slice(0, 200)}"`
        : `I'm confused here — please explain with a simple analogy: "${(seg?.text ?? "").slice(0, 200)}"`;
      const action = () => {
        setBanner(null);
        void send(prompt);
        if (sessionId && currentSegmentId) {
          void logIntervention({ data: { sessionId, segmentId: currentSegmentId, triggerState: stableState, action: "tutor_prompt", taken: true } });
        }
      };
      setBanner({ text: `You've been ${stableState} on this section for a while. Want me to explain it differently?`, action });
      if (sessionId && currentSegmentId) {
        void logIntervention({ data: { sessionId, segmentId: currentSegmentId, triggerState: stableState, action: "tutor_prompt", taken: false } });
      }
    }
  }, [stableState, currentSegmentId, data, send, sessionId]);

  if (err) return <div className="max-w-4xl mx-auto p-8 text-red-400">{err}</div>;
  if (!data) return <div className="max-w-4xl mx-auto p-8 text-white/60">Loading…</div>;

  const meta = STATE_META[stableState];

  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      <Link to="/learn" className="text-sm text-white/50 hover:text-white">← Back to courses</Link>
      <div className="mt-2 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <div className="text-xs text-white/40 uppercase tracking-widest">{data.lesson.courses?.title}</div>
          <h1 className="text-2xl font-semibold">{data.lesson.title}</h1>
        </div>
        <div className={`px-3 py-1.5 rounded-full text-xs font-medium border`} style={{ borderColor: meta.color, color: meta.color }}>
          ● {meta.label}
        </div>
      </div>

      {banner && (
        <div className="mt-4 rounded-xl border border-cyan-300/40 bg-cyan-300/5 p-3 flex items-center justify-between gap-3 flex-wrap">
          <div className="text-sm text-cyan-100">{banner.text}</div>
          <div className="flex gap-2">
            <button onClick={banner.action} className="px-3 py-1.5 rounded bg-cyan-400 text-black text-sm font-medium">Yes, help</button>
            <button onClick={() => setBanner(null)} className="px-3 py-1.5 rounded bg-white/10 text-sm">No thanks</button>
          </div>
        </div>
      )}

      <div className="mt-5 grid lg:grid-cols-[1.4fr_1fr] gap-6">
        <article className="rounded-2xl border border-white/10 bg-white/[0.02] p-6 leading-relaxed">
          {data.lesson.kind === "video_youtube" && data.lesson.source_url && (
            <VideoEmbed url={data.lesson.source_url} />
          )}
          {data.segments.map((seg: any) => (
            <section key={seg.id}
              ref={(el) => { if (el) segmentRefs.current.set(seg.id, el); }}
              data-segment-id={seg.id}
              className={`py-4 border-l-2 pl-4 my-2 transition-colors ${currentSegmentId === seg.id ? "border-cyan-300 bg-cyan-300/[0.03]" : "border-white/5"}`}>
              <div className="text-[10px] uppercase tracking-widest text-white/30">
                #{seg.order_index + 1}
                {seg.start_sec != null && ` · ${fmt(seg.start_sec)}–${fmt(seg.end_sec)}`}
              </div>
              <p className="mt-1 whitespace-pre-wrap text-white/85">{seg.text}</p>
            </section>
          ))}
        </article>

        <aside className="space-y-4">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <div className="flex items-center justify-between">
              <div className="font-semibold text-sm">Cognitive sensor</div>
              <label className="flex items-center gap-2 text-xs text-white/60">
                <input type="checkbox" checked={demoMode} onChange={(e) => setDemoMode(e.target.checked)} />
                Demo
              </label>
            </div>
            <div className="mt-2">
              <WebcamModule enabled={cameraOn || demoMode} demoMode={demoMode} paused={sensingPaused} fpsCap={fpsCap}
                onScores={ingestScores}
                onMetrics={(m) => setPerf(m)} />
            </div>
            <div className="mt-2 flex gap-2 text-xs">
              <button onClick={() => setCameraOn(!cameraOn)} className="px-2 py-1 rounded bg-white/10 hover:bg-white/15">
                {cameraOn ? "Stop camera" : "Start camera"}
              </button>
              <button onClick={() => setSensingPaused(!sensingPaused)} className="px-2 py-1 rounded bg-white/10 hover:bg-white/15">
                {sensingPaused ? "Resume" : "Pause"}
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 flex flex-col" style={{ minHeight: 420 }}>
            <div className="font-semibold text-sm">AI tutor</div>
            <div className="text-xs text-white/50">Answers from THIS course only. Adapts to your current state ({meta.label}).</div>
            <div className="mt-3 flex-1 overflow-y-auto space-y-3 pr-1" style={{ maxHeight: 360 }}>
              {chat.length === 0 && <div className="text-sm text-white/50">Ask anything about this lesson. I'll cite course material.</div>}
              {chat.map((m, i) => (
                <div key={i} className={`text-sm rounded-lg p-3 ${m.role === "user" ? "bg-cyan-400/10 text-cyan-50" : "bg-white/5 text-white/85"}`}>
                  <div className="text-[10px] uppercase tracking-widest text-white/40 mb-1">{m.role}</div>
                  <div className="whitespace-pre-wrap">{m.content}</div>
                </div>
              ))}
              {tutorBusy && <div className="text-xs text-white/50">Thinking…</div>}
              {tutorErr && <div className="text-xs text-red-400">{tutorErr}</div>}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); if (inp.trim()) void send(inp.trim()); }}
              className="mt-3 flex gap-2">
              <input value={inp} onChange={(e) => setInp(e.target.value)} placeholder="Ask about this lesson…"
                className="flex-1 h-10 px-3 rounded-lg bg-black/40 border border-white/10 text-sm" />
              <button disabled={tutorBusy || !inp.trim()} className="h-10 px-3 rounded-lg bg-cyan-400 text-black text-sm font-semibold disabled:opacity-50">
                Ask
              </button>
            </form>
          </div>
        </aside>
      </div>
    </div>
  );
}

function VideoEmbed({ url }: { url: string }) {
  const id = useMemo(() => {
    try {
      const u = new URL(url);
      if (u.hostname.includes("youtu.be")) return u.pathname.slice(1);
      return u.searchParams.get("v") ?? "";
    } catch { return ""; }
  }, [url]);
  if (!id) return null;
  return (
    <div className="aspect-video mb-4 rounded-lg overflow-hidden border border-white/10">
      <iframe src={`https://www.youtube-nocookie.com/embed/${id}`} className="w-full h-full" allow="accelerometer; encrypted-media; picture-in-picture" allowFullScreen />
    </div>
  );
}

function fmt(n: number | null | undefined) {
  if (n == null) return "";
  const m = Math.floor(n / 60), s = n % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}
