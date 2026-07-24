import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  getStudentProgressFromClient,
  upsertStudentNoteFromClient,
  deleteStudentNoteFromClient,
} from "@/lib/client-classroom";

export const Route = createFileRoute("/_authenticated/teacher/students/$courseId/$studentId")({
  component: StudentDrilldown,
});

const EMPTY_DIST = { focused: 0, confused: 0, overloaded: 0, stressed: 0 };

function StudentDrilldown() {
  const { courseId, studentId } = useParams({ from: "/_authenticated/teacher/students/$courseId/$studentId" });
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [newNote, setNewNote] = useState("");
  const [saving, setSaving] = useState(false);

  async function refresh() {
    try {
      setErr(null);
      setData(await getStudentProgressFromClient(courseId, studentId));
    } catch (e: any) { setErr(e?.message ?? "Failed to load progress"); }
  }
  useEffect(() => { refresh(); }, [courseId, studentId]);

  async function addNote() {
    if (!newNote.trim()) return;
    setSaving(true);
    try { await upsertStudentNoteFromClient({ courseId, studentId, body: newNote }); setNewNote(""); await refresh(); }
    catch (e: any) { setErr(e?.message ?? "Failed to save note"); }
    finally { setSaving(false); }
  }
  async function delNote(id: string) {
    if (!confirm("Delete this note?")) return;
    await deleteStudentNoteFromClient(id);
    refresh();
  }

  if (err) return <div className="max-w-4xl mx-auto p-8 text-red-400">{err}</div>;
  if (!data) return <div className="max-w-4xl mx-auto p-8 text-muted-foreground">Loading…</div>;

  const dist = data.stateDistribution ?? EMPTY_DIST;
  const total = dist.focused + dist.confused + dist.overloaded + dist.stressed;
  const pct = (n: number) => total ? Math.round((n / total) * 100) : 0;
  const weakSegments = data.weakSegments ?? [];
  const sessionReports = data.sessionReports ?? [];
  const sessionsList = data.sessions ?? [];
  const lessonsList = data.lessons ?? [];
  const notesList = data.notes ?? [];
  const progressList = data.progress ?? [];
  const progressByLesson: Record<string, any> = Object.fromEntries(progressList.map((p: any) => [p.lesson_id, p]));

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <Link to="/teacher/courses/$courseId" params={{ courseId }} className="text-sm text-muted-foreground/70 hover:text-foreground">
        ← Back to classroom
      </Link>

      <div className="mt-3 flex items-center gap-4">
        <div className="w-16 h-16 rounded-full bg-gradient-to-br from-cyan-300 to-cyan-700 flex items-center justify-center text-primary-foreground text-2xl font-bold">
          {(data.student.displayName?.[0] ?? "S").toUpperCase()}
        </div>
        <div>
          <h1 className="text-2xl font-semibold">{data.student.displayName}</h1>
          <p className="text-sm text-muted-foreground/70">Per-student progress · private to you</p>
        </div>
      </div>

      {/* State distribution */}
      <section className="mt-8 rounded-2xl border border-border bg-foreground/5 p-5">
        <h3 className="font-semibold">Cognitive state distribution</h3>
        <p className="text-xs text-muted-foreground/70">Across their last {Math.min(20, sessionsList.length)} sessions.</p>
        {total === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground/70">No attention samples yet.</p>
        ) : (
          <div className="mt-4 flex w-full h-6 rounded-lg overflow-hidden border border-border">
            <div className="bg-emerald-500" style={{ width: `${pct(dist.focused)}%` }} title={`focused ${pct(dist.focused)}%`} />
            <div className="bg-red-500" style={{ width: `${pct(dist.confused)}%` }} title={`confused ${pct(dist.confused)}%`} />
            <div className="bg-amber-500" style={{ width: `${pct(dist.overloaded)}%` }} title={`overloaded ${pct(dist.overloaded)}%`} />
            <div className="bg-violet-500" style={{ width: `${pct(dist.stressed)}%` }} title={`stressed ${pct(dist.stressed)}%`} />
          </div>
        )}
        <div className="mt-3 grid grid-cols-4 gap-2 text-xs">
          <StatePill label="Focused" pct={pct(dist.focused)} color="text-emerald-300" />
          <StatePill label="Confused" pct={pct(dist.confused)} color="text-red-300" />
          <StatePill label="Overload" pct={pct(dist.overloaded)} color="text-amber-300" />
          <StatePill label="Stressed" pct={pct(dist.stressed)} color="text-violet-300" />
        </div>
      </section>

      {/* Automatic report */}
      <section className="mt-6 rounded-2xl border border-cyan-400/20 bg-cyan-400/[0.035] p-5">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h3 className="font-semibold">Automatic attention report</h3>
            <p className="text-xs text-muted-foreground/70">Generated from synced video windows and cognitive sensor samples.</p>
          </div>
          <div className="text-right text-xs text-foreground/45">
            {total} sample{total === 1 ? "" : "s"} captured
          </div>
        </div>
        {weakSegments.length === 0 ? (
          <p className="mt-4 text-sm text-foreground/55">No weak segments yet. Reports appear after the learner studies with the camera sensor active.</p>
        ) : (
          <div className="mt-4 grid gap-3">
            {weakSegments.map((seg: any) => (
              <div key={seg.segmentId} className="rounded-lg border border-border bg-foreground/5 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] uppercase tracking-widest text-cyan-200">{seg.lessonTitle} · {seg.label}</div>
                    <div className="mt-1 text-sm text-foreground/80 line-clamp-2">{seg.preview || "Untitled segment"}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xl font-semibold text-red-300">{seg.troublePct}%</div>
                    <div className="text-[10px] text-foreground/45">attention drop</div>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-4 gap-2 text-[11px]">
                  <ReportMetric label="focus" value={`${seg.focusPct}%`} tone="text-emerald-300" />
                  <ReportMetric label="confused" value={`${seg.confusedPct}%`} tone="text-red-300" />
                  <ReportMetric label="overload" value={`${seg.overloadedPct}%`} tone="text-amber-300" />
                  <ReportMetric label="stress" value={`${seg.stressedPct}%`} tone="text-violet-300" />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Per-lesson progress */}
      <section className="mt-6 rounded-2xl border border-border bg-foreground/5 p-5">
        <h3 className="font-semibold">Per-lesson progress</h3>
        <ul className="mt-3 space-y-2">
          {lessonsList.map((l: any) => {
            const p = progressByLesson[l.id];
            const pctSeen = p?.segments_total ? Math.round((p.segments_seen / p.segments_total) * 100) : 0;
            return (
              <li key={l.id} className="rounded-lg bg-foreground/5 border border-border p-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] text-muted-foreground/60">Lesson {l.order_index + 1}</div>
                    <div className="font-medium truncate">{l.title}</div>
                  </div>
                  <div className="text-xs text-right shrink-0">
                    {p ? (
                      <>
                        <div className="text-muted-foreground">{Math.round((p.focus_rate || 0) * 100)}% focus</div>
                        <div className="text-muted-foreground/60">{Math.round((p.total_seconds || 0) / 60)}m watched</div>
                        {p.completed_at && <div className="text-emerald-300">✓ Completed</div>}
                      </>
                    ) : <div className="text-foreground/30">not started</div>}
                  </div>
                </div>
                {p && (
                  <div className="mt-2 h-1.5 rounded-full bg-foreground/10 overflow-hidden">
                    <div className="h-full bg-cyan-400" style={{ width: `${pctSeen}%` }} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* Recent sessions */}
      <section className="mt-6 rounded-2xl border border-border bg-foreground/5 p-5">
        <h3 className="font-semibold">Recent study sessions</h3>
        {sessionsList.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground/70">No sessions yet.</p>
        ) : (
          <ul className="mt-3 space-y-1 text-sm">
            {sessionReports.slice(0, 10).map((s: any) => {
              const activeMinutes = Math.round((s.sampleCount || 0) / 60);
              return (
                <li key={s.id} className="rounded-lg border border-border bg-foreground/5 p-3 text-muted-foreground">
                  <div className="flex justify-between gap-3">
                    <span className="font-medium text-foreground/85">{s.lessonTitle}</span>
                    <span className="text-muted-foreground/60">{new Date(s.startedAt).toLocaleString([], { dateStyle: "short", timeStyle: "short" })} · {activeMinutes ? `${activeMinutes}m active` : s.endedAt ? "0m active" : "live"}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-3 text-xs text-foreground/45">
                    <span className="text-emerald-300">{s.focusPct}% focus</span>
                    <span>{s.sampleCount} samples</span>
                    <span>{s.confusedPct}% confused</span>
                    <span>{s.overloadedPct}% overloaded</span>
                    <span>{s.stressedPct}% stressed</span>
                  </div>
                  {s.mainSegment && (
                    <div className="mt-2 text-xs text-foreground/45">
                      Most watched: <span className="text-muted-foreground">{s.mainSegment.label}</span> · {s.mainSegment.preview}
                    </div>
                  )}
                  {s.windows?.length > 0 && (
                    <div className="mt-3">
                      <div className="mb-1 text-[10px] uppercase tracking-widest text-foreground/35">Window heatmap</div>
                      <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${Math.min(s.windows.length, 24)}, minmax(16px, 1fr))` }}>
                        {s.windows.map((w: any) => {
                          const bg = w.troublePct >= 50 ? "bg-red-500" : w.troublePct >= 30 ? "bg-orange-400" : w.troublePct >= 15 ? "bg-amber-300" : "bg-emerald-400";
                          return (
                            <div key={w.segmentId}
                              title={`${w.label}: ${w.troublePct}% trouble, ${w.samples} samples`}
                              className={`h-6 rounded-sm ${bg}`}
                              style={{ opacity: Math.max(0.35, w.troublePct / 100) }} />
                          );
                        })}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Private notes */}
      <section className="mt-6 rounded-2xl border border-border bg-foreground/5 p-5">
        <h3 className="font-semibold">Private notes</h3>
        <p className="text-xs text-muted-foreground/70">Only you can see these.</p>
        <div className="mt-3 flex gap-2">
          <input value={newNote} onChange={(e) => setNewNote(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") addNote(); }}
            placeholder="Add a note about this student…"
            className="flex-1 h-10 px-3 rounded-lg bg-foreground/10 border border-border" />
          <button onClick={addNote} disabled={saving || !newNote.trim()}
            className="h-10 px-4 rounded-lg bg-cyan-400 text-primary-foreground font-semibold hover:bg-cyan-300 disabled:opacity-50">
            {saving ? "Saving…" : "Add"}
          </button>
        </div>
        <ul className="mt-4 space-y-2">
          {notesList.map((n: any) => (
            <li key={n.id} className="rounded-lg bg-foreground/5 border border-border p-3 flex items-start gap-3">
              <div className="flex-1">
                <div className="text-sm whitespace-pre-wrap">{n.body}</div>
                <div className="text-[11px] text-muted-foreground/60 mt-1">{new Date(n.created_at).toLocaleString()}</div>
              </div>
              <button onClick={() => delNote(n.id)} className="text-xs text-muted-foreground/60 hover:text-red-400">Delete</button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function StatePill({ label, pct, color }: { label: string; pct: number; color: string }) {
  return (
    <div className="rounded-lg bg-foreground/5 border border-border p-2 text-center">
      <div className={`text-lg font-semibold ${color}`}>{pct}%</div>
      <div className="text-[10px] text-muted-foreground/70 uppercase tracking-widest">{label}</div>
    </div>
  );
}

function ReportMetric({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="rounded-md bg-foreground/5 border border-border p-2 text-center">
      <div className={`font-semibold ${tone}`}>{value}</div>
      <div className="mt-0.5 uppercase tracking-widest text-foreground/35">{label}</div>
    </div>
  );
}
