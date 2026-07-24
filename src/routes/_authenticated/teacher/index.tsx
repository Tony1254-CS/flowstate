import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { getTeacherDashboardResilient } from "@/lib/client-dashboards";
import { createCourseFromClient } from "@/lib/client-courses";

export const Route = createFileRoute("/_authenticated/teacher/")({
  component: TeacherHome,
});

type Dash = Awaited<ReturnType<typeof getTeacherDashboardResilient>>;

function isUuid(value: unknown) {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function normalizeDashboard(dash: any): Dash {
  return {
    courses: Array.isArray(dash?.courses) ? dash.courses : [],
    kpis: {
      activeStudents7d: Number.isFinite(Number(dash?.kpis?.activeStudents7d)) ? Number(dash.kpis.activeStudents7d) : 0,
      studyMinutes7d: Number.isFinite(Number(dash?.kpis?.studyMinutes7d)) ? Number(dash.kpis.studyMinutes7d) : 0,
      avgFocus7d: Number.isFinite(Number(dash?.kpis?.avgFocus7d)) ? Number(dash.kpis.avgFocus7d) : 0,
      hotspots: Number.isFinite(Number(dash?.kpis?.hotspots)) ? Number(dash.kpis.hotspots) : 0,
      lessonsPublished: Number.isFinite(Number(dash?.kpis?.lessonsPublished)) ? Number(dash.kpis.lessonsPublished) : 0,
    },
    liveNow: Array.isArray(dash?.liveNow) ? dash.liveNow : [],
    needsAttention: Array.isArray(dash?.needsAttention) ? dash.needsAttention : [],
    perCourse: Array.isArray(dash?.perCourse) ? dash.perCourse : [],
  } as Dash;
}

function TeacherHome() {
  const nav = useNavigate();
  const [dash, setDash] = useState<Dash | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [subject, setSubject] = useState("");
  const [level, setLevel] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    try { setDash(await getTeacherDashboardResilient()); } catch (e: any) { setErr(e?.message ?? String(e)); }
  }
  useEffect(() => { refresh(); const t = setInterval(refresh, 20_000); return () => clearInterval(t); }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      const c = await createCourseFromClient({
        title, description: desc || undefined, subject: subject || undefined, level: level || undefined,
      });
      if (!isUuid(c?.id)) throw new Error("Classroom was created but the app could not open it. Refresh and try again.");
      nav({ to: "/teacher/courses/$courseId", params: { courseId: c.id } });
    } catch (e: any) { setErr(e?.message ?? String(e)); }
    finally { setBusy(false); }
  }

  if (err && !dash) return <div className="max-w-5xl mx-auto p-8 text-red-400">{err}</div>;
  if (!dash) return <div className="max-w-5xl mx-auto p-8 text-muted-foreground">Loading…</div>;
  const safeDash = normalizeDashboard(dash);

  return (
    <div className="max-w-6xl mx-auto px-4 py-10 space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <div className="text-xs uppercase tracking-widest text-cyan-300">Teacher command center</div>
          <h1 className="text-3xl font-semibold">Welcome back</h1>
          <p className="text-muted-foreground mt-1">Everything happening across your classrooms — live.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setShowCreate((v) => !v)}
            className="h-10 px-4 rounded-lg bg-cyan-400 text-primary-foreground font-semibold hover:bg-cyan-300">
            {showCreate ? "Cancel" : "+ New classroom"}
          </button>
        </div>
      </div>

      {showCreate && (
        <form onSubmit={create} className="rounded-2xl border border-border bg-foreground/5 p-5 grid gap-3 sm:grid-cols-2">
          {err && (
            <div className="sm:col-span-2 rounded-lg border border-red-400/30 bg-red-400/10 px-3 py-2 text-sm text-red-100">
              {err}
            </div>
          )}
          <input required value={title} onChange={(e) => setTitle(e.target.value)}
            placeholder="Classroom name (e.g. Physics 101)"
            className="h-10 px-3 rounded-lg bg-foreground/10 border border-border sm:col-span-2" />
          <input value={subject} onChange={(e) => setSubject(e.target.value)}
            placeholder="Subject" className="h-10 px-3 rounded-lg bg-foreground/10 border border-border" />
          <input value={level} onChange={(e) => setLevel(e.target.value)}
            placeholder="Level" className="h-10 px-3 rounded-lg bg-foreground/10 border border-border" />
          <textarea value={desc} onChange={(e) => setDesc(e.target.value)}
            placeholder="Description (optional)" rows={3}
            className="px-3 py-2 rounded-lg bg-foreground/10 border border-border sm:col-span-2" />
          <button disabled={busy || !title.trim()}
            className="h-10 px-4 rounded-lg bg-cyan-400 text-primary-foreground font-semibold hover:bg-cyan-300 disabled:opacity-50 sm:col-span-2">
            {busy ? "Creating…" : "Create classroom"}
          </button>
        </form>
      )}

      {/* KPI strip */}
      <section className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Kpi label="Active students · 7d" value={safeDash.kpis.activeStudents7d} accent="cyan" />
        <Kpi label="Study minutes · 7d" value={safeDash.kpis.studyMinutes7d} accent="blue" />
        <Kpi label="Average focus" value={`${safeDash.kpis.avgFocus7d}%`} accent="emerald" />
        <Kpi label="Confusion hotspots" value={safeDash.kpis.hotspots} accent="amber" />
        <Kpi label="Lessons published" value={safeDash.kpis.lessonsPublished} accent="violet" />
      </section>

      {/* Live now */}
      <section className="rounded-2xl border border-border bg-gradient-to-br from-emerald-500/[0.06] to-transparent p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <h2 className="font-semibold">Live now — {safeDash.liveNow.length} student{safeDash.liveNow.length === 1 ? "" : "s"} studying</h2>
          </div>
          <div className="text-xs text-muted-foreground/60">Auto-refreshes every 20s</div>
        </div>
        {safeDash.liveNow.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground/70">Nobody is studying at this instant. When a student opens a lesson, they appear here.</p>
        ) : (
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {safeDash.liveNow.slice(0, 9).map((s) => (
              <div key={s.sessionId} className="rounded-lg bg-foreground/5 border border-border p-3 flex items-center gap-3">
                <StateDot state={s.state} />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium truncate">{s.studentName}</div>
                  <div className="text-[11px] text-muted-foreground/70 truncate">{s.lessonTitle}</div>
                </div>
                <span className={`text-[10px] uppercase tracking-widest ${stateColor(s.state)}`}>{s.state}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Needs your attention */}
      {safeDash.needsAttention.length > 0 && (
        <section className="rounded-2xl border border-border bg-foreground/5 p-5">
          <h2 className="font-semibold">Needs your attention</h2>
          <ul className="mt-3 space-y-2">
            {safeDash.needsAttention.map((item, i) => (
              <li key={i} className="flex items-start gap-3 text-sm">
                <span className={`mt-1 w-1.5 h-1.5 rounded-full shrink-0 ${
                  item.kind === "hotspot" ? "bg-red-400" : item.kind === "draft" ? "bg-amber-400" : "bg-muted-foreground"
                }`} />
                <span className="text-foreground/80 flex-1">{item.message}</span>
                {item.courseId && (
                  <Link to="/teacher/courses/$courseId" params={{ courseId: item.courseId }}
                    className="text-cyan-300 hover:underline whitespace-nowrap">Open →</Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Classrooms */}
      <section>
        <h2 className="font-semibold mb-3">Your classrooms ({safeDash.courses.length})</h2>
        {safeDash.perCourse.length === 0 && (
          <div className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground/70">
            No classrooms yet. Click <span className="text-cyan-300">+ New classroom</span> to publish your first lesson.
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {safeDash.perCourse.map((c) => (
            <Link key={c.id} to="/teacher/courses/$courseId" params={{ courseId: c.id }}
              className="group rounded-xl border border-border bg-foreground/5 hover:bg-foreground/10 hover:border-border p-4 transition-colors">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold truncate">{c.title}</div>
                  <div className="text-[11px] text-muted-foreground/60 mt-0.5 truncate">
                    {c.subject || "—"}{c.level && ` · ${c.level}`}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[10px] mt-1">
                    {c.is_published
                      ? <span className="text-emerald-300">● Published</span>
                      : <span className="text-muted-foreground/60">○ Draft</span>}
                  </div>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-4 gap-2 text-center">
                <Metric label="Students" value={c.enrolled} />
                <Metric label="Lessons" value={c.lessonCount} />
                <Metric label="Focus" value={c.avgFocus == null ? "—" : `${c.avgFocus}%`} />
                <Metric label="Min · 7d" value={c.minutes} />
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

function Kpi({ label, value, accent }: { label: string; value: number | string; accent: string }) {
  const map: Record<string, string> = {
    cyan: "from-cyan-400/20 to-cyan-400/5 text-cyan-200 border-cyan-400/20",
    blue: "from-blue-400/20 to-blue-400/5 text-blue-200 border-blue-400/20",
    emerald: "from-emerald-400/20 to-emerald-400/5 text-emerald-200 border-emerald-400/20",
    amber: "from-amber-400/20 to-amber-400/5 text-amber-200 border-amber-400/20",
    violet: "from-violet-400/20 to-violet-400/5 text-violet-200 border-violet-400/20",
  };
  return (
    <div className={`rounded-xl border bg-gradient-to-br ${map[accent]} p-4`}>
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className="text-2xl font-semibold mt-1">{value}</div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number | string }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground/60">{label}</div>
      <div className="text-sm font-semibold text-foreground/90 mt-0.5">{value}</div>
    </div>
  );
}

function StateDot({ state }: { state: string }) {
  const c = stateColorBg(state);
  return <span className={`w-3 h-3 rounded-full shrink-0 ${c}`} />;
}
function stateColor(s: string) {
  return s === "focused" ? "text-emerald-300"
    : s === "confused" ? "text-red-300"
    : s === "overloaded" ? "text-amber-300"
    : "text-violet-300";
}
function stateColorBg(s: string) {
  return s === "focused" ? "bg-emerald-400"
    : s === "confused" ? "bg-red-400"
    : s === "overloaded" ? "bg-amber-400"
    : "bg-violet-400";
}
