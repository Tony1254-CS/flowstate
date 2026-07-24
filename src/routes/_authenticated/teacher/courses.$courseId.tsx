import { createFileRoute, Link, useNavigate, useParams } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  addCourseTransactionIdFromClient,
  bulkImportTransactionIdsFromClient,
  deleteCourseTransactionIdFromClient,
  deleteLessonFromClient,
  deletePaymentMethodFromClient,
  getClassroomOverviewFromClient,
  getCourseInsightsFromClient,
  getLessonStatsFromClient,
  listClassroomStudentsFromClient,
  listCourseAccessFromClient,
  listPaymentMethodsForTeacherFromClient,
  publishCourseFromClient,
  removeStudentFromClient,
  updateCourseFromClient,
  upsertPaymentMethodFromClient,
} from "@/lib/client-classroom";
import {
  rewriteSegmentWithAI, applySegmentRewrite,
} from "@/lib/teacher.functions";
import { LessonUploadModal } from "@/components/LessonUploadModal";
import { useAuth } from "@/lib/use-auth";
import { getTeacherCourseFromClient } from "@/lib/client-courses";


export const Route = createFileRoute("/_authenticated/teacher/courses/$courseId")({
  component: CoursePage,
});

type Tab = "overview" | "lessons" | "students" | "access" | "insights" | "settings";

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function CoursePage() {
  const { courseId } = useParams({ from: "/_authenticated/teacher/courses/$courseId" });
  const nav = useNavigate();
  const { user, loading } = useAuth();
  const [tab, setTab] = useState<Tab>("overview");
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [showUpload, setShowUpload] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const validCourseId = isUuid(courseId);

  useEffect(() => {
    if (!validCourseId) return;
    if (loading) return;
    let cancelled = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    setErr(null);
    setTimedOut(false);
    setData(null);
    timeout = setTimeout(() => {
      if (!cancelled) {
        setTimedOut(true);
        setErr("Classroom is taking too long to open. Go back and try again, or refresh the page.");
      }
    }, 12_000);

    getTeacherCourseFromClient(courseId)
      .then((result) => {
        if (cancelled) return;
        if (timeout) clearTimeout(timeout);
        setTimedOut(false);
        setData(result);
      })
      .catch((e) => {
        if (cancelled) return;
        if (timeout) clearTimeout(timeout);
        setErr(e?.message ?? String(e));
      });
    return () => {
      cancelled = true;
      if (timeout) clearTimeout(timeout);
    };
  }, [courseId, validCourseId, refreshKey, loading]);

  if (!validCourseId) {
    return (
      <div className="max-w-4xl mx-auto p-8 text-muted-foreground">
        <div className="text-red-300 font-medium">Invalid classroom link.</div>
        <button onClick={() => nav({ to: "/teacher" })}
          className="mt-4 h-10 px-4 rounded-lg bg-cyan-400 text-primary-foreground font-semibold hover:bg-cyan-300">
          Back to classrooms
        </button>
      </div>
    );
  }
  if (loading) return <div className="max-w-4xl mx-auto p-8 text-muted-foreground">Loading…</div>;
  if (err) {
    return (
      <div className="max-w-4xl mx-auto p-8 text-muted-foreground">
        <div className="text-red-300 font-medium">{err}</div>
        <div className="mt-4 flex gap-2">
          <button onClick={() => nav({ to: "/teacher" })}
            className="h-10 px-4 rounded-lg bg-cyan-400 text-primary-foreground font-semibold hover:bg-cyan-300">
            Back to classrooms
          </button>
          {timedOut && (
            <button onClick={() => setRefreshKey((k) => k + 1)}
              className="h-10 px-4 rounded-lg bg-foreground/10 text-foreground hover:bg-foreground/10">
              Try again
            </button>
          )}
        </div>
      </div>
    );
  }
  if (!data?.course) return <div className="max-w-4xl mx-auto p-8 text-muted-foreground">Loading…</div>;

  async function togglePublish() {
    await publishCourseFromClient(courseId, !data.course.is_published);
    setRefreshKey((k) => k + 1);
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-10">
      <Link to="/teacher" className="text-sm text-muted-foreground/70 hover:text-foreground">← Command center</Link>
      <div className="mt-3 flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="text-xs text-muted-foreground/60 uppercase tracking-widest">
            {data.course.subject || "Classroom"}{data.course.level && ` · ${data.course.level}`}
          </div>
          <h1 className="text-3xl font-semibold mt-1">{data.course.title}</h1>
          <p className="text-muted-foreground mt-1">{data.course.description}</p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="rounded-lg border border-cyan-400/20 bg-cyan-400/[0.04] px-3 py-2 text-xs text-cyan-100">
            Access is transaction-verified from the Payments tab.
          </div>
          <div className="flex gap-2">
            <Link to="/teacher/live/$courseId" params={{ courseId }}
              className="h-9 px-3 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/30 text-emerald-200 text-sm font-medium flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> Live
            </Link>
            <button onClick={togglePublish}
              className={`h-9 px-4 rounded-lg font-medium ${data.course.is_published ? "bg-foreground/10 text-foreground" : "bg-cyan-400 text-primary-foreground"}`}>
              {data.course.is_published ? "Unpublish" : "Publish"}
            </button>
          </div>
        </div>
      </div>

      <div className="mt-6 flex gap-2 border-b border-border overflow-x-auto">
        {(["overview", "lessons", "students", "access", "insights", "settings"] as Tab[]).map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm border-b-2 -mb-px whitespace-nowrap ${tab === t ? "border-cyan-300 text-foreground" : "border-transparent text-muted-foreground/70 hover:text-foreground/80"}`}>
            {tabLabel(t)}
          </button>
        ))}
      </div>

      {tab === "overview" && <OverviewTab courseId={courseId} onRefresh={() => setRefreshKey((k) => k + 1)} />}
      {tab === "lessons" && (
        <LessonsTab courseId={courseId} lessons={data.lessons} onAdd={() => setShowUpload(true)} onChange={() => setRefreshKey((k) => k + 1)} />
      )}
      {tab === "students" && <StudentsTab courseId={courseId} />}
      {tab === "access" && <AccessTab courseId={courseId} />}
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
  return t === "overview" ? "Overview"
    : t === "lessons" ? "Lessons"
    : t === "students" ? "Students"
    : t === "access" ? "Payments / Requests"
    : t === "insights" ? "Attention insights"
    : "Settings";
}

// ==================== OVERVIEW ====================

function OverviewTab({ courseId, onRefresh }: { courseId: string; onRefresh: () => void }) {
  const [ov, setOv] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [rewriting, setRewriting] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ segmentId: string; original: string; suggestion: string } | null>(null);
  const [applying, setApplying] = useState(false);

  async function load() {
    try { setOv(await getClassroomOverviewFromClient(courseId)); } catch (e: any) { setErr(e?.message); }
  }
  useEffect(() => { load(); }, [courseId]);

  async function suggestRewrite(segmentId: string) {
    setRewriting(segmentId); setPreview(null);
    try {
      const r = await rewriteSegmentWithAI({ data: { segmentId } });
      setPreview({ segmentId, original: r.original, suggestion: r.suggestion });
    } catch (e: any) { alert(e?.message ?? "AI unavailable"); }
    finally { setRewriting(null); }
  }
  async function applyRewrite() {
    if (!preview) return;
    setApplying(true);
    try {
      await applySegmentRewrite({ data: { segmentId: preview.segmentId, newText: preview.suggestion } });
      setPreview(null); onRefresh(); load();
    } catch (e: any) { alert(e?.message); }
    finally { setApplying(false); }
  }

  if (err) return <div className="mt-6 text-red-400">{err}</div>;
  if (!ov) return <div className="mt-6 text-muted-foreground/70">Loading overview…</div>;

  const maxMin = Math.max(1, ...ov.sparkline.map((d: any) => d.minutes));

  return (
    <div className="mt-6 space-y-6">
      <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <MiniKpi label="Enrolled" value={ov.enrolled} />
        <MiniKpi label="Active students" value={ov.studentsActive} />
        <MiniKpi label="Avg focus" value={`${ov.avgFocusPct}%`} />
        <MiniKpi label="Total minutes" value={ov.totalMinutes} />
      </section>

      {/* Sparkline */}
      <section className="rounded-2xl border border-border bg-foreground/5 p-5">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Last 7 days · study minutes</h3>
          <div className="text-xs text-muted-foreground/70">Focus % per day</div>
        </div>
        <div className="mt-4 flex items-end gap-2 h-32">
          {ov.sparkline.map((d: any, i: number) => (
            <div key={i} className="flex-1 flex flex-col items-center gap-1">
              <div className="text-[9px] text-muted-foreground/70">{d.focusPct}%</div>
              <div className="w-full rounded-t bg-gradient-to-t from-cyan-500 to-cyan-300"
                   style={{ height: `${(d.minutes / maxMin) * 90}%`, minHeight: 2 }} />
              <div className="text-[10px] text-muted-foreground/60">{d.day.slice(5)}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Hotspots */}
      <section className="rounded-2xl border border-border bg-foreground/5 p-5">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Top confusion hotspots</h3>
          <span className="text-xs text-muted-foreground/60">live synced from student playback</span>
        </div>
        {ov.hotspots.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground/70">No hotspots yet — students may not have reached a difficult window.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {ov.hotspots.map((h: any) => (
              <li key={h.segmentId} className="rounded-lg border border-red-500/20 bg-red-500/5 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] text-muted-foreground/70">In "{h.lessonTitle}" · {h.studentCount} students</div>
                    <div className="text-sm text-foreground/90 mt-1 line-clamp-3">{h.preview}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-red-300 text-lg font-semibold">{h.troublePct}%</div>
                    <div className="text-[10px] text-muted-foreground/70">of samples</div>
                  </div>
                </div>
                <div className="mt-3 flex gap-2">
                  <button onClick={() => suggestRewrite(h.segmentId)}
                    disabled={rewriting === h.segmentId}
                    className="h-8 px-3 rounded-md bg-cyan-400 text-primary-foreground text-xs font-semibold hover:bg-cyan-300 disabled:opacity-50">
                    {rewriting === h.segmentId ? "Rewriting…" : "✨ AI Rewrite"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {ov.heatmap?.length > 0 && (
        <section className="rounded-2xl border border-border bg-foreground/5 p-5">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <h3 className="font-semibold">Video attention heatmap</h3>
            <span className="text-xs text-muted-foreground/60">Red windows = confused + overloaded + stressed</span>
          </div>
          <div className="mt-4 space-y-5">
            {ov.heatmap.map((lesson: any) => (
              <div key={lesson.lessonId}>
                <div className="text-sm font-medium text-foreground/85">{lesson.title}</div>
                <div className="mt-2 grid gap-1" style={{ gridTemplateColumns: `repeat(${Math.min(lesson.windows.length, 24)}, minmax(18px, 1fr))` }}>
                  {lesson.windows.map((w: any) => {
                    const trouble = Math.min(100, w.troublePct);
                    const bg = trouble >= 50 ? "bg-red-500" : trouble >= 30 ? "bg-orange-400" : trouble >= 15 ? "bg-amber-300" : w.studentCount > 0 ? "bg-emerald-400" : "bg-foreground/10";
                    return (
                      <div key={w.segmentId}
                        title={`${w.label}: ${w.troublePct}% trouble, ${w.studentCount} students`}
                        className={`h-8 rounded-sm border border-black/20 ${bg}`}
                        style={{ opacity: w.studentCount > 0 ? Math.max(0.35, trouble / 100) : 0.35 }} />
                    );
                  })}
                </div>
                <div className="mt-2 flex flex-wrap gap-2 text-[10px] text-foreground/45">
                  {lesson.windows.filter((w: any) => w.troublePct >= 25).slice(0, 4).map((w: any) => (
                    <span key={w.segmentId} className="rounded border border-red-400/20 bg-red-400/10 px-2 py-1">
                      {w.label} · {w.troublePct}%
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Engagement grid */}
      {ov.grid.rows.length > 0 && (
        <section className="rounded-2xl border border-border bg-foreground/5 p-5 overflow-x-auto">
          <h3 className="font-semibold">Engagement grid</h3>
          <p className="text-xs text-muted-foreground/70">Each cell = a student's focus % on a lesson. Empty = not started.</p>
          <table className="mt-4 border-separate border-spacing-1 text-xs">
            <thead>
              <tr>
                <th className="text-left text-muted-foreground/60 font-normal pr-2">Student</th>
                {ov.grid.lessons.map((l: any) => (
                  <th key={l.id} className="text-muted-foreground/60 font-normal px-1 max-w-[80px]">
                    <div className="truncate">L{l.order_index + 1}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ov.grid.rows.map((r: any) => (
                <tr key={r.studentId}>
                  <td className="pr-3 text-foreground/80 whitespace-nowrap">{r.displayName}</td>
                  {r.cells.map((c: any) => (
                    <td key={c.lessonId} className="text-center">
                      <div className={`w-7 h-7 rounded flex items-center justify-center text-[10px] font-semibold ${
                        c.focusPct == null ? "bg-foreground/5 text-foreground/30"
                          : c.focusPct >= 70 ? "bg-emerald-500/30 text-emerald-200"
                          : c.focusPct >= 40 ? "bg-amber-500/30 text-amber-200"
                          : "bg-red-500/30 text-red-200"
                      }`} title={c.focusPct == null ? "not started" : `${c.focusPct}% focus`}>
                        {c.focusPct == null ? "·" : c.focusPct}
                      </div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* AI rewrite modal */}
      {preview && (
        <div className="fixed inset-0 z-50 bg-foreground/70 flex items-center justify-center p-4" onClick={() => setPreview(null)}>
          <div className="max-w-3xl w-full rounded-2xl border border-border bg-[#0f1216] p-6" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-semibold text-lg">AI-suggested rewrite</h3>
            <p className="text-xs text-muted-foreground/70 mt-1">Compare, tweak if you like, then apply.</p>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div>
                <div className="text-[11px] uppercase tracking-widest text-muted-foreground/60 mb-1">Original</div>
                <div className="rounded-lg bg-foreground/10 border border-border p-3 text-sm text-muted-foreground whitespace-pre-wrap max-h-60 overflow-auto">{preview.original}</div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-widest text-cyan-300 mb-1">Suggested rewrite</div>
                <textarea value={preview.suggestion} onChange={(e) => setPreview({ ...preview, suggestion: e.target.value })}
                  className="w-full rounded-lg bg-foreground/10 border border-cyan-400/30 p-3 text-sm text-foreground h-60" />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setPreview(null)} className="h-9 px-4 rounded-lg bg-foreground/10 hover:bg-foreground/10 text-sm">Discard</button>
              <button onClick={applyRewrite} disabled={applying}
                className="h-9 px-4 rounded-lg bg-cyan-400 text-primary-foreground text-sm font-semibold hover:bg-cyan-300 disabled:opacity-50">
                {applying ? "Applying…" : "Apply rewrite"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MiniKpi({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl border border-border bg-foreground/5 p-4">
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground/70">{label}</div>
      <div className="text-2xl font-semibold mt-1">{value}</div>
    </div>
  );
}

// ==================== LESSONS ====================

function LessonsTab({ courseId, lessons, onAdd, onChange }: { courseId: string; lessons: any[]; onAdd: () => void; onChange: () => void }) {
  const [stats, setStats] = useState<Record<string, any>>({});
  useEffect(() => { getLessonStatsFromClient(courseId).then(setStats).catch(() => {}); }, [courseId]);

  async function remove(id: string) {
    if (!confirm("Delete this lesson? Attention data stays but becomes unlinked.")) return;
    await deleteLessonFromClient(id);
    onChange();
  }
  return (
    <div className="mt-6">
      <div className="flex justify-between items-center">
        <h2 className="font-semibold text-foreground/90">Lessons ({lessons.length})</h2>
        <button onClick={onAdd} className="h-9 px-4 rounded-lg bg-cyan-400 text-primary-foreground font-semibold hover:bg-cyan-300">
          + Add lesson
        </button>
      </div>
      {lessons.length === 0 && (
        <div className="mt-4 rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground/70">
          No lessons yet. Add PDFs, videos, images, or notes.
        </div>
      )}
      <ul className="mt-4 space-y-2">
        {lessons.map((l) => {
          const st = stats[l.id];
          return (
            <li key={l.id} className="rounded-lg border border-border bg-foreground/5 p-3 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-xs text-muted-foreground/60">#{l.order_index + 1} · {kindLabel(l.kind)}</div>
                <div className="font-medium truncate">{l.title}</div>
                {st && (
                  <div className="mt-1 flex gap-3 text-[11px] text-muted-foreground/70 flex-wrap">
                    <span>👤 {st.viewers} viewer{st.viewers === 1 ? "" : "s"}</span>
                    <span>🎯 {Math.round((st.avgFocus || 0) * 100)}% focus</span>
                    <span>✅ {st.completed} completed</span>
                    <span>⏱ {Math.round(st.totalSeconds / 60)}m watched</span>
                    {st.hotspots > 0 && <span className="text-red-300">🔥 {st.hotspots} hotspot{st.hotspots === 1 ? "" : "s"}</span>}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <Link to="/learn/lessons/$lessonId" params={{ lessonId: l.id }} className="text-xs text-cyan-300 hover:text-cyan-100">
                  Preview
                </Link>
                <button onClick={() => remove(l.id)} className="text-xs text-muted-foreground/60 hover:text-red-400">Delete</button>
              </div>
            </li>
          );
        })}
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

// ==================== STUDENTS ====================

function StudentsTab({ courseId }: { courseId: string }) {
  const [rows, setRows] = useState<any[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  useEffect(() => {
    listClassroomStudentsFromClient(courseId).then(setRows).catch((e) => setErr(e.message));
  }, [courseId, refreshKey]);

  async function remove(studentId: string) {
    if (!confirm("Remove this student from the classroom?")) return;
    await removeStudentFromClient(courseId, studentId);
    setRefreshKey((k) => k + 1);
  }

  return (
    <div className="mt-6">
      {err && <div className="text-sm text-red-400">{err}</div>}
      {!rows && <div className="text-muted-foreground/70">Loading…</div>}
      {rows?.length === 0 && (
        <div className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground/70">
          No students yet. Add transaction IDs in Payments / Requests so students can request access.
        </div>
      )}
      <ul className="grid gap-2">
        {rows?.map((s) => (
          <li key={s.studentId} className="rounded-lg border border-border bg-foreground/5 p-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-cyan-300 to-cyan-700 flex items-center justify-center text-primary-foreground text-sm font-bold">
                {(s.displayName?.[0] ?? "S").toUpperCase()}
              </div>
              <div>
                <div className="font-medium">{s.displayName}</div>
                <div className="text-xs text-muted-foreground/60">
                  Joined {new Date(s.joinedAt).toLocaleDateString()}
                  {s.lastActive && ` · active ${new Date(s.lastActive).toLocaleDateString()}`}
                </div>
                <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-foreground/45">
                  <span>🎯 {s.avgFocus == null ? "—" : `${Math.round(s.avgFocus * 100)}%`} focus</span>
                  <span>⏱ {s.totalMinutes ?? 0}m</span>
                  <span>✅ {s.completedLessons ?? 0} completed</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Link to="/teacher/students/$courseId/$studentId" params={{ courseId, studentId: s.studentId }}
                className="text-xs text-cyan-300 hover:underline">View progress →</Link>
              <button onClick={() => remove(s.studentId)} className="text-xs text-muted-foreground/60 hover:text-red-400">Remove</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ==================== ACCESS / REQUESTS ====================

function AccessTab({ courseId }: { courseId: string }) {
  const [data, setData] = useState<any | null>(null);
  const [methods, setMethods] = useState<any[]>([]);
  const [transactionId, setTransactionId] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [sheetUrl, setSheetUrl] = useState("");
  const [importingSheet, setImportingSheet] = useState(false);
  const [showMethodForm, setShowMethodForm] = useState(false);
  const [editingMethod, setEditingMethod] = useState<any | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function load() {
    try {
      const [access, m] = await Promise.all([
        listCourseAccessFromClient(courseId),
        listPaymentMethodsForTeacherFromClient(courseId),
      ]);
      setData(access); setMethods(m as any[]);
    } catch (e: any) { setErr(e?.message ?? String(e)); }
  }
  useEffect(() => { void load(); }, [courseId]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (transactionId.trim().length < 3) return;
    setSaving(true); setErr(null); setMsg(null);
    try {
      await addCourseTransactionIdFromClient(courseId, transactionId);
      setTransactionId("");
      await load();
      setMsg("Transaction ID added.");
    } catch (e: any) { setErr(e?.message ?? String(e)); }
    finally { setSaving(false); }
  }

  async function remove(id: string) {
    if (!confirm("Remove this unused transaction ID?")) return;
    await deleteCourseTransactionIdFromClient(courseId, id);
    await load();
  }

  async function handleFile(f: File) {
    setImporting(true); setErr(null); setMsg(null);
    try {
      const XLSX = await import("xlsx");
      const buf = await f.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<any>(sheet, { defval: "" });
      const ids = extractIdsFromRows(rows);
      if (ids.length === 0) throw new Error("No transaction IDs found. Add a column named 'transaction_id', 'trx_id', 'txn', or 'reference'.");
      const r = await bulkImportTransactionIdsFromClient(courseId, ids);
      await load();
      setMsg(`Imported ${r.added} new · skipped ${r.skipped} duplicates · auto-approved ${r.approvedRequests} pending request${r.approvedRequests === 1 ? "" : "s"}.`);
    } catch (e: any) { setErr(e?.message ?? String(e)); }
    finally { setImporting(false); if (fileRef.current) fileRef.current.value = ""; }
  }

  async function importFromSheet(e: React.FormEvent) {
    e.preventDefault();
    if (!sheetUrl.trim()) return;
    setImportingSheet(true); setErr(null); setMsg(null);
    try {
      const ids = await transactionIdsFromGoogleSheet(sheetUrl.trim());
      const r = await bulkImportTransactionIdsFromClient(courseId, ids);
      setSheetUrl("");
      await load();
      setMsg(`Imported ${r.added} new · skipped ${r.skipped} · auto-approved ${r.approvedRequests}.`);
    } catch (e: any) { setErr(e?.message ?? String(e)); }
    finally { setImportingSheet(false); }
  }

  async function removeMethod(id: string) {
    if (!confirm("Remove this payment method?")) return;
    await deletePaymentMethodFromClient(courseId, id);
    await load();
  }

  if (!data && !err) return <div className="mt-6 text-muted-foreground/70">Loading access…</div>;

  return (
    <div className="mt-6 space-y-6">
      {/* Payment methods */}
      <section className="rounded-2xl border border-border bg-foreground/5 p-5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h3 className="font-semibold">Payment receiving methods</h3>
            <p className="mt-1 text-xs text-muted-foreground/70">Students who don't have a transaction ID yet see these numbers with instructions to send money.</p>
          </div>
          <button onClick={() => { setEditingMethod(null); setShowMethodForm(true); }}
            className="h-9 px-4 rounded-lg bg-cyan-400 text-primary-foreground text-sm font-semibold hover:bg-cyan-300">
            + Add method
          </button>
        </div>
        <div className="mt-4 grid gap-2 md:grid-cols-2">
          {methods.length === 0 && (
            <div className="text-sm text-muted-foreground/60 col-span-full">No payment methods yet. Add Bkash, Nagad, bank, etc. so students know where to send money.</div>
          )}
          {methods.map((m) => (
            <div key={m.id} className="rounded-lg border border-border bg-foreground/5 p-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[10px] uppercase tracking-widest text-cyan-300/80">{m.provider}</div>
                  <div className="font-mono text-sm text-foreground/90 truncate">{m.account_number}</div>
                  {m.account_name && <div className="text-xs text-muted-foreground/70 truncate">{m.account_name}</div>}
                  {m.expected_amount && <div className="text-xs text-amber-300 mt-0.5">Send {m.currency ?? "BDT"} {m.expected_amount}</div>}
                  {m.instructions && <div className="text-xs text-muted-foreground/70 mt-1">{m.instructions}</div>}
                </div>
                <div className="flex flex-col gap-1 shrink-0">
                  <button onClick={() => { setEditingMethod(m); setShowMethodForm(true); }} className="text-xs text-cyan-300 hover:underline">Edit</button>
                  <button onClick={() => removeMethod(m.id)} className="text-xs text-muted-foreground/60 hover:text-red-300">Remove</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {msg && <div className="text-xs text-emerald-300">{msg}</div>}
      {err && <div className="text-xs text-red-400">{err}</div>}

      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        {/* Transaction IDs (add + bulk import) */}
        <section className="rounded-2xl border border-border bg-foreground/5 p-5">
          <h3 className="font-semibold">Approved transaction IDs</h3>
          <p className="mt-1 text-xs text-muted-foreground/70">Students auto-enroll the moment their submitted ID matches any of these.</p>

          <form onSubmit={add} className="mt-4 flex gap-2">
            <input value={transactionId} onChange={(e) => setTransactionId(e.target.value)}
              placeholder="Paste transaction ID manually" maxLength={160}
              className="flex-1 h-10 px-3 rounded-lg bg-foreground/10 border border-border text-sm" />
            <button disabled={saving || transactionId.trim().length < 3}
              className="h-10 px-4 rounded-lg bg-cyan-400 text-primary-foreground text-sm font-semibold disabled:opacity-50">
              {saving ? "Adding…" : "Add"}
            </button>
          </form>

          {/* Bulk import */}
          <div className="mt-5 rounded-lg border border-dashed border-cyan-400/25 bg-cyan-400/[0.03] p-3">
            <div className="text-xs font-semibold text-cyan-200">Bulk import</div>
            <p className="mt-1 text-[11px] text-muted-foreground/70">Excel / CSV or a shared Google Sheet. Detects columns named transaction_id, trx_id, txn, reference, etc.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={() => fileRef.current?.click()} disabled={importing}
                className="h-9 px-3 rounded-md bg-foreground/10 hover:bg-foreground/10 text-xs">
                {importing ? "Importing…" : "📄 Upload Excel / CSV"}
              </button>
              <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleFile(f); }}
                className="hidden" />
            </div>
            <form onSubmit={importFromSheet} className="mt-2 flex gap-2">
              <input value={sheetUrl} onChange={(e) => setSheetUrl(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/… (shared)" maxLength={500}
                className="flex-1 h-9 px-3 rounded-md bg-foreground/10 border border-border text-xs" />
              <button disabled={importingSheet || !sheetUrl.trim()}
                className="h-9 px-3 rounded-md bg-cyan-400 text-primary-foreground text-xs font-semibold disabled:opacity-50">
                {importingSheet ? "…" : "Import Sheet"}
              </button>
            </form>
          </div>

          <div className="mt-4 space-y-2 max-h-96 overflow-auto pr-1">
            {data?.transactionIds.length === 0 && <div className="text-sm text-muted-foreground/60">No transaction IDs added yet.</div>}
            {data?.transactionIds.map((tx: any) => (
              <div key={tx.id} className="rounded-lg border border-border bg-foreground/5 p-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-mono text-sm text-foreground/80 truncate">{tx.transactionId}</div>
                  <div className="text-xs text-muted-foreground/60">
                    {tx.usedBy ? `Used by ${tx.usedBy.displayName}` : "Available"}
                  </div>
                </div>
                {!tx.usedBy && <button onClick={() => remove(tx.id)} className="text-xs text-muted-foreground/60 hover:text-red-300">Remove</button>}
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-foreground/5 p-5">
          <h3 className="font-semibold">Student requests</h3>
          <p className="mt-1 text-xs text-muted-foreground/70">Approved requests are enrolled automatically after a matching transaction ID is found.</p>
          <div className="mt-4 space-y-2 max-h-[500px] overflow-auto pr-1">
            {data?.requests.length === 0 && <div className="text-sm text-muted-foreground/60">No requests yet.</div>}
            {data?.requests.map((r: any) => (
              <div key={r.id} className="rounded-lg border border-border bg-foreground/5 p-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium">{r.student.displayName}</div>
                    <div className="text-xs text-muted-foreground/60">Requested {new Date(r.createdAt).toLocaleString()}</div>
                  </div>
                  <StatusBadge status={r.status} />
                </div>
                <div className="mt-2 font-mono text-xs text-foreground/55 break-all">{r.transactionId}</div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {showMethodForm && (
        <PaymentMethodForm
          courseId={courseId}
          initial={editingMethod}
          onClose={() => { setShowMethodForm(false); setEditingMethod(null); }}
          onSaved={async () => { setShowMethodForm(false); setEditingMethod(null); await load(); }}
        />
      )}
    </div>
  );
}

function extractIdsFromRows(rows: any[]): string[] {
  if (rows.length === 0) return [];
  const keys = Object.keys(rows[0] ?? {});
  const normKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const candidates = ["transactionid","trxid","txnid","txn","trx","transaction","paymentid","refid","reference","id"];
  const matched = keys.find((k) => candidates.includes(normKey(k)));
  if (matched) return rows.map((r) => String(r[matched] ?? "").trim()).filter(Boolean);
  // No header match — if single column, take that
  if (keys.length === 1) return rows.map((r) => String(r[keys[0]] ?? "").trim()).filter(Boolean);
  // Otherwise flatten every cell that looks like an ID (>=6 chars alphanumeric)
  const out: string[] = [];
  for (const row of rows) for (const k of keys) {
    const v = String(row[k] ?? "").trim();
    if (/^[A-Za-z0-9-]{6,40}$/.test(v)) out.push(v);
  }
  return out;
}

async function transactionIdsFromGoogleSheet(url: string) {
  const csvUrl = toGoogleSheetCsvUrl(url);
  const response = await fetch(csvUrl);
  if (!response.ok) throw new Error("Could not read the Google Sheet. Make sure it is shared with anyone who has the link.");
  const text = await response.text();
  const rows = parseCsvRows(text);
  return extractIdsFromRows(rows);
}

function toGoogleSheetCsvUrl(rawUrl: string) {
  const url = new URL(rawUrl);
  const match = url.pathname.match(/\/spreadsheets\/d\/([^/]+)/);
  if (!match?.[1]) throw new Error("Paste a valid Google Sheets link.");
  const gid = url.hash.match(/gid=(\d+)/)?.[1] ?? url.searchParams.get("gid") ?? "0";
  return `https://docs.google.com/spreadsheets/d/${match[1]}/export?format=csv&gid=${gid}`;
}

function parseCsvRows(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quote = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i + 1];
    if (char === '"' && quote && next === '"') { cell += '"'; i++; continue; }
    if (char === '"') { quote = !quote; continue; }
    if (char === "," && !quote) { row.push(cell); cell = ""; continue; }
    if ((char === "\n" || char === "\r") && !quote) {
      if (char === "\r" && next === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = ""; continue;
    }
    cell += char;
  }
  row.push(cell); rows.push(row);
  const [header = [], ...body] = rows.filter((r) => r.some((c) => c.trim()));
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h.trim() || `column_${i + 1}`, r[i] ?? ""])));
}

function PaymentMethodForm({ courseId, initial, onClose, onSaved }: { courseId: string; initial: any | null; onClose: () => void; onSaved: () => void }) {
  const [provider, setProvider] = useState(initial?.provider ?? "bkash");
  const [accountNumber, setAccountNumber] = useState(initial?.account_number ?? "");
  const [accountName, setAccountName] = useState(initial?.account_name ?? "");
  const [instructions, setInstructions] = useState(initial?.instructions ?? "");
  const [expectedAmount, setExpectedAmount] = useState<string>(initial?.expected_amount != null ? String(initial.expected_amount) : "");
  const [currency, setCurrency] = useState(initial?.currency ?? "BDT");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true); setErr(null);
    try {
      await upsertPaymentMethodFromClient({
        id: initial?.id,
        courseId,
        provider,
        accountNumber,
        accountName: accountName || undefined,
        instructions: instructions || undefined,
        expectedAmount: expectedAmount ? Number(expectedAmount) : null,
        currency: currency || "BDT",
      });
      onSaved();
    } catch (e: any) { setErr(e?.message ?? String(e)); }
    finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-50 bg-foreground/70 flex items-center justify-center p-4" onClick={onClose}>
      <form onClick={(e) => e.stopPropagation()} onSubmit={save}
        className="max-w-md w-full rounded-2xl border border-border bg-[#0f1216] p-6 space-y-3">
        <h3 className="font-semibold text-lg">{initial ? "Edit payment method" : "Add payment method"}</h3>
        <label className="text-xs text-muted-foreground block">Provider
          <select value={provider} onChange={(e) => setProvider(e.target.value)}
            className="mt-1 w-full h-10 px-3 rounded-lg bg-foreground/10 border border-border text-sm">
            <option value="bkash">Bkash</option>
            <option value="nagad">Nagad</option>
            <option value="rocket">Rocket</option>
            <option value="upay">Upay</option>
            <option value="bank">Bank</option>
            <option value="paypal">PayPal</option>
            <option value="wise">Wise</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label className="text-xs text-muted-foreground block">Account / phone number *
          <input value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} required maxLength={120}
            className="mt-1 w-full h-10 px-3 rounded-lg bg-foreground/10 border border-border text-sm font-mono" />
        </label>
        <label className="text-xs text-muted-foreground block">Account holder name
          <input value={accountName} onChange={(e) => setAccountName(e.target.value)} maxLength={120}
            className="mt-1 w-full h-10 px-3 rounded-lg bg-foreground/10 border border-border text-sm" />
        </label>
        <div className="grid grid-cols-[1fr_100px] gap-2">
          <label className="text-xs text-muted-foreground block">Expected amount
            <input value={expectedAmount} onChange={(e) => setExpectedAmount(e.target.value)} type="number" min="0" step="0.01"
              className="mt-1 w-full h-10 px-3 rounded-lg bg-foreground/10 border border-border text-sm" />
          </label>
          <label className="text-xs text-muted-foreground block">Currency
            <input value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} maxLength={6}
              className="mt-1 w-full h-10 px-3 rounded-lg bg-foreground/10 border border-border text-sm" />
          </label>
        </div>
        <label className="text-xs text-muted-foreground block">Instructions
          <textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} rows={2} maxLength={500}
            placeholder="e.g. Send as Personal (not Merchant). Reference: your name."
            className="mt-1 w-full px-3 py-2 rounded-lg bg-foreground/10 border border-border text-sm" />
        </label>
        {err && <div className="text-xs text-red-400">{err}</div>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="h-9 px-4 rounded-lg bg-foreground/10 hover:bg-foreground/10 text-sm">Cancel</button>
          <button disabled={saving} className="h-9 px-4 rounded-lg bg-cyan-400 text-primary-foreground text-sm font-semibold disabled:opacity-50">
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </div>
  );
}


function StatusBadge({ status }: { status: string }) {
  const cls = status === "approved" ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
    : status === "pending" ? "border-amber-400/30 bg-amber-400/10 text-amber-200"
    : "border-red-400/30 bg-red-400/10 text-red-200";
  return <span className={`rounded-full border px-2 py-1 text-[10px] uppercase tracking-widest ${cls}`}>{status.replace(/_/g, " ")}</span>;
}

// ==================== SETTINGS ====================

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
      await updateCourseFromClient({ courseId: course.id, title, description, subject, level });
      setMsg("Saved."); onChange();
    } catch (e: any) { setErr(e?.message ?? String(e)); }
  }

  return (
    <div className="mt-6 grid gap-6">
      <form onSubmit={save} className="grid gap-3">
        <label className="text-xs text-muted-foreground">Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} required
            className="mt-1 w-full h-10 px-3 rounded-lg bg-foreground/10 border border-border" />
        </label>
        <label className="text-xs text-muted-foreground">Subject
          <input value={subject} onChange={(e) => setSubject(e.target.value)}
            className="mt-1 w-full h-10 px-3 rounded-lg bg-foreground/10 border border-border" />
        </label>
        <label className="text-xs text-muted-foreground">Level
          <input value={level} onChange={(e) => setLevel(e.target.value)}
            className="mt-1 w-full h-10 px-3 rounded-lg bg-foreground/10 border border-border" />
        </label>
        <label className="text-xs text-muted-foreground">Description
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4}
            className="mt-1 w-full px-3 py-2 rounded-lg bg-foreground/10 border border-border" />
        </label>
        <div className="flex gap-3 items-center">
          <button className="h-10 px-4 rounded-lg bg-cyan-400 text-primary-foreground font-semibold hover:bg-cyan-300">Save changes</button>
        </div>
        {msg && <div className="text-sm text-emerald-300">{msg}</div>}
        {err && <div className="text-sm text-red-400">{err}</div>}
      </form>

    </div>
  );
}

// ==================== INSIGHTS (existing, kept) ====================

function InsightsTab({ courseId }: { courseId: string }) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    getCourseInsightsFromClient(courseId).then(setData).catch((e) => setErr(e.message));
  }, [courseId]);

  if (err) return <div className="mt-6 text-red-400">{err}</div>;
  if (!data) return <div className="mt-6 text-muted-foreground/70">Loading insights…</div>;

  const statsBySeg = new Map(data.stats.map((s: any) => [s.segment_id, s]));
  const lessonsWithSegs = data.lessons.map((l: any) => ({
    ...l,
    segments: data.segments.filter((s: any) => s.lesson_id === l.id),
  }));

  return (
    <div className="mt-6 space-y-6">
      <div className="rounded-xl border border-border bg-foreground/5 p-4 text-sm text-muted-foreground">
        <div className="flex flex-wrap gap-6">
          <div><div className="text-muted-foreground/60">Enrolled students</div><div className="text-foreground text-lg font-semibold">{data.enrollmentCount}</div></div>
          <div><div className="text-muted-foreground/60">Segments with data</div><div className="text-foreground text-lg font-semibold">{data.stats.length}</div></div>
        </div>
        <p className="mt-3 text-xs text-muted-foreground/60">Playback samples sync here as students study, so teachers can see attention windows without waiting for a large cohort.</p>
      </div>

      {lessonsWithSegs.map((l: any) => (
        <div key={l.id} className="rounded-2xl border border-border bg-foreground/5 p-5">
          <div className="font-semibold">{l.title}</div>
          <div className="text-xs text-muted-foreground/60 mb-3">{kindLabel(l.kind)}</div>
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
                <div key={seg.id} className={`rounded-md border ${trouble > 0.35 ? "border-red-500/40 bg-red-500/5" : trouble > 0.2 ? "border-amber-500/40 bg-amber-500/5" : "border-border/60 bg-foreground/5"} p-3`}>
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-xs text-muted-foreground/60">
                        #{seg.order_index + 1}
                        {seg.page_number != null && ` · p.${seg.page_number}`}
                        {seg.start_sec != null && ` · ${fmt(seg.start_sec)}–${fmt(seg.end_sec)}`}
                      </div>
                      <div className="text-sm text-foreground/80 truncate">{preview}{seg.text?.length > 120 && "…"}</div>
                    </div>
                    <div className="text-xs text-right shrink-0">
                      {hasData ? (
                        <>
                          <div className="text-muted-foreground">n={stat.student_count}</div>
                          <div className="text-red-300">confused {(conf * 100).toFixed(0)}%</div>
                          <div className="text-amber-300">overload {(over * 100).toFixed(0)}%</div>
                        </>
                      ) : (
                        <div className="text-foreground/30">no data yet</div>
                      )}
                    </div>
                  </div>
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
