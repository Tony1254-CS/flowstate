import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { getCourseForTeacher, addTextLesson, addYoutubeLesson, publishCourse } from "@/lib/courses.functions";
import { embedLesson } from "@/lib/tutor.functions";
import { getCourseInsights } from "@/lib/insights.functions";

export const Route = createFileRoute("/_authenticated/teacher/courses/$courseId")({
  component: CoursePage,
});

type Tab = "content" | "insights";

function CoursePage() {
  const { courseId } = useParams({ from: "/_authenticated/teacher/courses/$courseId" });
  const [tab, setTab] = useState<Tab>("content");
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    getCourseForTeacher({ data: { courseId } }).then(setData).catch((e) => setErr(e.message));
  }, [courseId, refreshKey]);

  if (err) return <div className="max-w-4xl mx-auto p-8 text-red-400">{err}</div>;
  if (!data) return <div className="max-w-4xl mx-auto p-8 text-white/60">Loading…</div>;

  const shareUrl = `${typeof window !== "undefined" ? window.location.origin : ""}/learn?course=${courseId}`;

  async function togglePublish() {
    await publishCourse({ data: { courseId, isPublished: !data.course.is_published } });
    setRefreshKey((k) => k + 1);
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <Link to="/teacher" className="text-sm text-white/50 hover:text-white">← All courses</Link>
      <div className="mt-3 flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-semibold">{data.course.title}</h1>
          <p className="text-white/60 mt-1">{data.course.description}</p>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={togglePublish}
            className={`h-9 px-4 rounded-lg font-medium ${data.course.is_published ? "bg-white/10 text-white" : "bg-cyan-400 text-black"}`}>
            {data.course.is_published ? "Unpublish" : "Publish"}
          </button>
          {data.course.is_published && (
            <button onClick={() => navigator.clipboard.writeText(shareUrl)}
              className="h-9 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-sm">Copy share link</button>
          )}
        </div>
      </div>

      <div className="mt-6 flex gap-2 border-b border-white/10">
        {(["content", "insights"] as Tab[]).map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm border-b-2 -mb-px ${tab === t ? "border-cyan-300 text-white" : "border-transparent text-white/50 hover:text-white/80"}`}>
            {t === "content" ? "Content" : "Attention insights"}
          </button>
        ))}
      </div>

      {tab === "content"
        ? <ContentTab courseId={courseId} lessons={data.lessons} onChange={() => setRefreshKey((k) => k + 1)} />
        : <InsightsTab courseId={courseId} />}
    </div>
  );
}

function ContentTab({ courseId, lessons, onChange }: { courseId: string; lessons: any[]; onChange: () => void }) {
  const [addKind, setAddKind] = useState<"text" | "youtube">("text");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("");
  const [duration, setDuration] = useState(600);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null); setMsg(null);
    try {
      let lessonId: string;
      if (addKind === "text") {
        const r = await addTextLesson({ data: { courseId, title, body } });
        lessonId = r.lessonId;
        setMsg(`Added lesson with ${r.segmentCount} segments. Indexing for tutor…`);
      } else {
        const r = await addYoutubeLesson({ data: { courseId, title, url, durationSec: duration } });
        lessonId = r.lessonId;
        setMsg(`Added lesson with ${r.segmentCount} time-windows. Indexing for tutor…`);
      }
      // Fire and forget embedding
      embedLesson({ data: { lessonId } })
        .then((r) => setMsg(`Ready. Indexed ${r.embedded} segments for the AI tutor.`))
        .catch(() => setMsg("Ready. (Embedding failed — tutor will use plain-text fallback.)"));
      setTitle(""); setBody(""); setUrl("");
      onChange();
    } catch (e: any) { setErr(e?.message ?? String(e)); }
    finally { setBusy(false); }
  }

  return (
    <div className="mt-6 grid lg:grid-cols-[1fr_1.2fr] gap-6">
      <div>
        <h2 className="font-semibold text-white/90">Lessons</h2>
        {lessons.length === 0 && <div className="mt-2 text-sm text-white/50">No lessons yet.</div>}
        <ul className="mt-3 space-y-2">
          {lessons.map((l) => (
            <li key={l.id} className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
              <div className="text-sm text-white/40">#{l.order_index + 1} · {l.kind}</div>
              <div className="font-medium">{l.title}</div>
              {l.source_url && <a href={l.source_url} target="_blank" rel="noreferrer" className="text-xs text-cyan-300 hover:underline">{l.source_url}</a>}
            </li>
          ))}
        </ul>
      </div>

      <form onSubmit={submit} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="font-semibold text-white/90">Add a lesson</h2>
        <div className="mt-3 flex gap-2 text-sm">
          {(["text", "youtube"] as const).map((k) => (
            <button type="button" key={k} onClick={() => setAddKind(k)}
              className={`px-3 py-1.5 rounded-md ${addKind === k ? "bg-cyan-400 text-black" : "bg-white/10 text-white/70"}`}>
              {k === "text" ? "Text / notes" : "YouTube video"}
            </button>
          ))}
        </div>

        <input value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="Lesson title"
          className="mt-3 w-full h-10 px-3 rounded-lg bg-black/40 border border-white/10" />

        {addKind === "text" ? (
          <textarea value={body} onChange={(e) => setBody(e.target.value)} required minLength={20}
            placeholder="Paste your lesson content. It will be automatically split into segments and indexed for the AI tutor."
            rows={12}
            className="mt-3 w-full px-3 py-2 rounded-lg bg-black/40 border border-white/10 font-mono text-sm" />
        ) : (
          <>
            <input value={url} onChange={(e) => setUrl(e.target.value)} required placeholder="https://youtube.com/watch?v=…"
              className="mt-3 w-full h-10 px-3 rounded-lg bg-black/40 border border-white/10" />
            <label className="mt-3 block text-xs text-white/60">Video length (seconds)</label>
            <input type="number" min={30} max={21600} value={duration} onChange={(e) => setDuration(+e.target.value)}
              className="mt-1 w-40 h-10 px-3 rounded-lg bg-black/40 border border-white/10" />
            <p className="mt-2 text-xs text-white/40">The video will be split into 15-second attention windows so we can pinpoint the exact moment students lose focus.</p>
          </>
        )}

        <button disabled={busy} className="mt-4 w-full h-10 rounded-lg bg-cyan-400 text-black font-semibold hover:bg-cyan-300 disabled:opacity-50">
          {busy ? "Adding…" : "Add lesson"}
        </button>
        {err && <div className="mt-3 text-sm text-red-400">{err}</div>}
        {msg && <div className="mt-3 text-sm text-emerald-300">{msg}</div>}
      </form>
    </div>
  );
}

function InsightsTab({ courseId }: { courseId: string }) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    getCourseInsights({ data: { courseId } }).then(setData).catch((e) => setErr(e.message));
  }, [courseId]);

  if (err) return <div className="mt-6 text-red-400">{err}</div>;
  if (!data) return <div className="mt-6 text-white/50">Loading insights…</div>;

  const statsBySeg = new Map(data.stats.map((s: any) => [s.segment_id, s]));
  const lessonsWithSegs = data.lessons.map((l: any) => ({
    ...l,
    segments: data.segments.filter((s: any) => s.lesson_id === l.id),
  }));

  return (
    <div className="mt-6 space-y-6">
      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/70">
        <div className="flex flex-wrap gap-6">
          <div><div className="text-white/40">Enrolled students</div><div className="text-white text-lg font-semibold">{data.enrollmentCount}</div></div>
          <div><div className="text-white/40">Segments with data</div><div className="text-white text-lg font-semibold">{data.stats.length}</div></div>
        </div>
        <p className="mt-3 text-xs text-white/40">Privacy: aggregate rows are only shown for segments where at least 3 different students contributed samples.</p>
      </div>

      {lessonsWithSegs.map((l: any) => (
        <div key={l.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <div className="font-semibold">{l.title}</div>
          <div className="text-xs text-white/40 mb-3">{l.kind}</div>
          <div className="grid gap-1">
            {l.segments.map((seg: any) => {
              const stat: any = statsBySeg.get(seg.id);
              const conf = stat?.confused_ratio ?? 0;
              const over = stat?.overloaded_ratio ?? 0;
              const stress = stat?.stressed_ratio ?? 0;
              const trouble = conf + over + stress;
              const hasData = !!stat;
              const preview = (seg.text ?? "").slice(0, 120);
              return (
                <div key={seg.id} className={`rounded-md border ${trouble > 0.35 ? "border-red-500/40 bg-red-500/5" : trouble > 0.2 ? "border-amber-500/40 bg-amber-500/5" : "border-white/5 bg-black/20"} p-3`}>
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-xs text-white/40">
                        #{seg.order_index + 1}
                        {seg.page_number != null && ` · p.${seg.page_number}`}
                        {seg.start_sec != null && ` · ${fmt(seg.start_sec)}–${fmt(seg.end_sec)}`}
                      </div>
                      <div className="text-sm text-white/80 truncate">{preview}{seg.text?.length > 120 && "…"}</div>
                    </div>
                    <div className="text-xs text-right shrink-0">
                      {hasData ? (
                        <>
                          <div className="text-white/60">n={stat.student_count}</div>
                          <div className="text-red-300">confused {(conf * 100).toFixed(0)}%</div>
                          <div className="text-amber-300">overload {(over * 100).toFixed(0)}%</div>
                        </>
                      ) : (
                        <div className="text-white/30">no data yet</div>
                      )}
                    </div>
                  </div>
                  {trouble > 0.35 && (
                    <div className="mt-2 text-xs text-red-200">
                      💡 Consider rewriting this segment — {(trouble * 100).toFixed(0)}% of samples showed confusion/overload/stress.
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function fmt(n: number | null | undefined) {
  if (n == null) return "";
  const m = Math.floor(n / 60), s = n % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}
