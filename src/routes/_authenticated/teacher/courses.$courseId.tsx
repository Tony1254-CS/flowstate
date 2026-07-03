import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  getCourseForTeacher, publishCourse, updateCourse, regenerateJoinCode,
  listClassroomStudents, removeStudent, deleteLesson,
} from "@/lib/courses.functions";
import { getCourseInsights } from "@/lib/insights.functions";
import { LessonUploadModal } from "@/components/LessonUploadModal";
import { useAuth } from "@/lib/use-auth";

export const Route = createFileRoute("/_authenticated/teacher/courses/$courseId")({
  component: CoursePage,
});

type Tab = "lessons" | "students" | "insights" | "settings";

function CoursePage() {
  const { courseId } = useParams({ from: "/_authenticated/teacher/courses/$courseId" });
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("lessons");
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [showUpload, setShowUpload] = useState(false);

  useEffect(() => {
    getCourseForTeacher({ data: { courseId } }).then(setData).catch((e) => setErr(e.message));
  }, [courseId, refreshKey]);

  if (err) return <div className="max-w-4xl mx-auto p-8 text-red-400">{err}</div>;
  if (!data) return <div className="max-w-4xl mx-auto p-8 text-white/60">Loading…</div>;

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const shareUrl = `${origin}/learn?join=${data.course.join_code}`;

  async function togglePublish() {
    await publishCourse({ data: { courseId, isPublished: !data.course.is_published } });
    setRefreshKey((k) => k + 1);
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <Link to="/teacher" className="text-sm text-white/50 hover:text-white">← All classrooms</Link>
      <div className="mt-3 flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="text-xs text-white/40 uppercase tracking-widest">
            {data.course.subject || "Classroom"}{data.course.level && ` · ${data.course.level}`}
          </div>
          <h1 className="text-3xl font-semibold mt-1">{data.course.title}</h1>
          <p className="text-white/60 mt-1">{data.course.description}</p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] p-2">
            <div className="text-xs text-white/50 pl-1">Join code</div>
            <code className="px-2 py-1 rounded bg-black/40 font-mono tracking-widest text-cyan-300">
              {data.course.join_code}
            </code>
            <button onClick={() => navigator.clipboard.writeText(data.course.join_code)}
              className="text-xs text-white/60 hover:text-white px-2">Copy</button>
            <button onClick={() => navigator.clipboard.writeText(shareUrl)}
              className="text-xs text-white/60 hover:text-white px-2 border-l border-white/10">Copy link</button>
          </div>
          <button onClick={togglePublish}
            className={`h-9 px-4 rounded-lg font-medium ${data.course.is_published ? "bg-white/10 text-white" : "bg-cyan-400 text-black"}`}>
            {data.course.is_published ? "Unpublish" : "Publish"}
          </button>
        </div>
      </div>

      <div className="mt-6 flex gap-2 border-b border-white/10 overflow-x-auto">
        {(["lessons", "students", "insights", "settings"] as Tab[]).map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm border-b-2 -mb-px whitespace-nowrap ${tab === t ? "border-cyan-300 text-white" : "border-transparent text-white/50 hover:text-white/80"}`}>
            {tabLabel(t)}
          </button>
        ))}
      </div>

      {tab === "lessons" && (
        <LessonsTab lessons={data.lessons} onAdd={() => setShowUpload(true)} onChange={() => setRefreshKey((k) => k + 1)} />
      )}
      {tab === "students" && <StudentsTab courseId={courseId} />}
      {tab === "insights" && <InsightsTab courseId={courseId} />}
      {tab === "settings" && <SettingsTab course={data.course} onChange={() => setRefreshKey((k) => k + 1)} />}

      {showUpload && user && (
        <LessonUploadModal
          courseId={courseId}
          userId={user.id}
          onClose={() => setShowUpload(false)}
          onDone={() => { setShowUpload(false); setRefreshKey((k) => k + 1); }}
        />
      )}
    </div>
  );
}

function tabLabel(t: Tab) {
  return t === "lessons" ? "Lessons" : t === "students" ? "Students" : t === "insights" ? "Attention insights" : "Settings";
}

function LessonsTab({ lessons, onAdd, onChange }: { lessons: any[]; onAdd: () => void; onChange: () => void }) {
  async function remove(id: string) {
    if (!confirm("Delete this lesson? All student attention data for it will remain but become unlinked.")) return;
    await deleteLesson({ data: { lessonId: id } });
    onChange();
  }
  return (
    <div className="mt-6">
      <div className="flex justify-between items-center">
        <h2 className="font-semibold text-white/90">Lessons ({lessons.length})</h2>
        <button onClick={onAdd} className="h-9 px-4 rounded-lg bg-cyan-400 text-black font-semibold hover:bg-cyan-300">
          + Add lesson
        </button>
      </div>
      {lessons.length === 0 && (
        <div className="mt-4 rounded-xl border border-dashed border-white/10 p-8 text-center text-white/50">
          No lessons yet. Add PDFs, videos, images, or notes.
        </div>
      )}
      <ul className="mt-4 space-y-2">
        {lessons.map((l) => (
          <li key={l.id} className="rounded-lg border border-white/10 bg-white/[0.03] p-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs text-white/40">#{l.order_index + 1} · {kindLabel(l.kind)}</div>
              <div className="font-medium truncate">{l.title}</div>
              {l.source_url && <a href={l.source_url} target="_blank" rel="noreferrer" className="text-xs text-cyan-300 hover:underline truncate block">{l.source_url}</a>}
            </div>
            <button onClick={() => remove(l.id)} className="text-xs text-white/40 hover:text-red-400">Delete</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function kindLabel(k: string) {
  const map: Record<string, string> = {
    text: "Text", pdf: "PDF", slides: "Slides", image_gallery: "Images",
    video_youtube: "YouTube", video_upload: "Video",
  };
  return map[k] ?? k;
}

function StudentsTab({ courseId }: { courseId: string }) {
  const [rows, setRows] = useState<any[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  useEffect(() => {
    listClassroomStudents({ data: { courseId } }).then(setRows).catch((e) => setErr(e.message));
  }, [courseId, refreshKey]);

  async function remove(studentId: string) {
    if (!confirm("Remove this student from the classroom?")) return;
    await removeStudent({ data: { courseId, studentId } });
    setRefreshKey((k) => k + 1);
  }

  return (
    <div className="mt-6">
      {err && <div className="text-sm text-red-400">{err}</div>}
      {!rows && <div className="text-white/50">Loading…</div>}
      {rows?.length === 0 && (
        <div className="rounded-xl border border-dashed border-white/10 p-8 text-center text-white/50">
          No students yet. Share your join code to invite them.
        </div>
      )}
      <ul className="grid gap-2">
        {rows?.map((s) => (
          <li key={s.studentId} className="rounded-lg border border-white/10 bg-white/[0.03] p-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-cyan-300 to-cyan-700 flex items-center justify-center text-black text-sm font-bold">
                {(s.displayName?.[0] ?? "S").toUpperCase()}
              </div>
              <div>
                <div className="font-medium">{s.displayName}</div>
                <div className="text-xs text-white/40">Joined {new Date(s.joinedAt).toLocaleDateString()}</div>
              </div>
            </div>
            <button onClick={() => remove(s.studentId)} className="text-xs text-white/40 hover:text-red-400">Remove</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SettingsTab({ course, onChange }: { course: any; onChange: () => void }) {
  const [title, setTitle] = useState(course.title);
  const [description, setDescription] = useState(course.description ?? "");
  const [subject, setSubject] = useState(course.subject ?? "");
  const [level, setLevel] = useState(course.level ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setMsg(null);
    try {
      await updateCourse({ data: { courseId: course.id, title, description, subject, level } });
      setMsg("Saved.");
      onChange();
    } catch (e: any) { setErr(e?.message ?? String(e)); }
  }

  async function regen() {
    if (!confirm("Regenerate the join code? The old code will stop working.")) return;
    await regenerateJoinCode({ data: { courseId: course.id } });
    onChange();
  }

  return (
    <form onSubmit={save} className="mt-6 max-w-xl grid gap-3">
      <label className="text-xs text-white/60">Title
        <input value={title} onChange={(e) => setTitle(e.target.value)} required
          className="mt-1 w-full h-10 px-3 rounded-lg bg-black/40 border border-white/10" />
      </label>
      <label className="text-xs text-white/60">Subject
        <input value={subject} onChange={(e) => setSubject(e.target.value)}
          className="mt-1 w-full h-10 px-3 rounded-lg bg-black/40 border border-white/10" />
      </label>
      <label className="text-xs text-white/60">Level
        <input value={level} onChange={(e) => setLevel(e.target.value)}
          className="mt-1 w-full h-10 px-3 rounded-lg bg-black/40 border border-white/10" />
      </label>
      <label className="text-xs text-white/60">Description
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4}
          className="mt-1 w-full px-3 py-2 rounded-lg bg-black/40 border border-white/10" />
      </label>
      <div className="flex gap-3 items-center">
        <button className="h-10 px-4 rounded-lg bg-cyan-400 text-black font-semibold hover:bg-cyan-300">Save changes</button>
        <button type="button" onClick={regen} className="h-10 px-4 rounded-lg bg-white/10 hover:bg-white/15 text-sm">Regenerate join code</button>
      </div>
      {msg && <div className="text-sm text-emerald-300">{msg}</div>}
      {err && <div className="text-sm text-red-400">{err}</div>}
    </form>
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
          <div className="text-xs text-white/40 mb-3">{kindLabel(l.kind)}</div>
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
