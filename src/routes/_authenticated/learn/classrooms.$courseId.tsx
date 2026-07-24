import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { getClassroomDetailFromClient } from "@/lib/client-classroom";

export const Route = createFileRoute("/_authenticated/learn/classrooms/$courseId")({
  component: ClassroomDetail,
});

function ClassroomDetail() {
  const { courseId } = useParams({ from: "/_authenticated/learn/classrooms/$courseId" });
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    getClassroomDetailFromClient(courseId).then(setData).catch((e) => setErr(e.message ?? String(e)));
  }, [courseId]);

  if (err) return <div className="max-w-5xl mx-auto p-8 text-red-400">{err}</div>;
  if (!data) return <div className="max-w-5xl mx-auto p-8 text-muted-foreground">Loading…</div>;

  const { course, lessons } = data;
  const completed = lessons.filter((l: any) => l.progress?.completed_at).length;
  const totalMin = Math.round(lessons.reduce((a: number, l: any) => a + ((l.progress?.total_seconds ?? 0) / 60), 0));
  const focusRates = lessons.map((l: any) => l.progress?.focus_rate).filter((n: any) => n != null);
  const avgFocus = focusRates.length ? focusRates.reduce((a: number, b: number) => a + b, 0) / focusRates.length : null;

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <Link to="/learn" className="text-sm text-muted-foreground/70 hover:text-foreground">← Dashboard</Link>

      <div className="mt-3 rounded-2xl border border-border bg-gradient-to-br from-cyan-500/[0.06] to-transparent p-6">
        <div className="text-[10px] uppercase tracking-widest text-cyan-300/70">
          {course.subject || "Classroom"}{course.level && ` · ${course.level}`}
        </div>
        <h1 className="text-2xl font-semibold mt-1">{course.title}</h1>
        <div className="text-sm text-muted-foreground">by {course.teacher_name}</div>
        {course.description && <p className="mt-2 text-muted-foreground max-w-2xl">{course.description}</p>}
        <div className="mt-4 grid grid-cols-3 gap-3 max-w-md">
          <Metric label="Lessons" value={`${completed}/${lessons.length}`} />
          <Metric label="Minutes" value={`${totalMin}`} />
          <Metric label="Avg focus" value={avgFocus != null ? `${Math.round(avgFocus * 100)}%` : "—"} />
        </div>
      </div>

      <h2 className="mt-8 text-lg font-semibold">Lessons</h2>
      <div className="mt-3 space-y-2">
        {lessons.length === 0 && <div className="text-sm text-muted-foreground/60">No lessons published yet.</div>}
        {lessons.map((l: any, i: number) => {
          const p = l.progress;
          const percent = p && p.segments_total > 0 ? Math.round(100 * p.segments_seen / p.segments_total) : 0;
          const status = p?.completed_at ? (p.focus_rate >= 0.8 ? "mastered" : "completed")
                       : percent > 0 ? "in_progress" : "not_started";
          return (
            <Link key={l.id} to="/learn/lessons/$lessonId" params={{ lessonId: l.id }}
              className="block rounded-xl border border-border bg-foreground/5 p-4 hover:border-cyan-300/40 transition-colors">
              <div className="flex items-center gap-4">
                <div className="w-8 h-8 rounded-full grid place-items-center text-xs font-mono border border-border bg-foreground/10">
                  {i + 1}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">{l.title}</div>
                  <div className="text-xs text-muted-foreground/70 capitalize">{l.kind.replace(/_/g, " ")}</div>
                  {p && p.segments_total > 0 && (
                    <div className="mt-2 h-1 rounded-full bg-foreground/10 overflow-hidden">
                      <div className="h-full bg-cyan-400" style={{ width: `${percent}%` }} />
                    </div>
                  )}
                </div>
                <StatusPill status={status} />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function Metric({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <div className={`text-base font-semibold ${mono ? "font-mono tracking-widest" : ""}`}>{value}</div>
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground/60">{label}</div>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const map: Record<string, { text: string; cls: string }> = {
    mastered: { text: "★ Mastered", cls: "border-amber-300/40 bg-amber-300/10 text-amber-200" },
    completed: { text: "Completed", cls: "border-emerald-300/40 bg-emerald-300/10 text-emerald-200" },
    in_progress: { text: "In progress", cls: "border-cyan-300/40 bg-cyan-300/10 text-cyan-200" },
    not_started: { text: "Start", cls: "border-border bg-foreground/5 text-muted-foreground" },
  };
  const m = map[status];
  return <span className={`text-[10px] uppercase tracking-widest px-2 py-1 rounded-full border ${m.cls}`}>{m.text}</span>;
}
