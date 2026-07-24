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
  if (!data) return <div className="max-w-4xl mx-auto p-8 text-white/60">Loading…</div>;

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
      <Link to="/teacher/courses/$courseId" params={{ courseId }} className="text-sm text-white/50 hover:text-white">
        ← Back to classroom
      </Link>

      <div className="mt-3 flex items-center gap-4">
        <div className="w-16 h-16 rounded-full bg-gradient-to-br from-cyan-300 to-cyan-700 flex items-center justify-center text-black text-2xl font-bold">
          {(data.student.displayName?.[0] ?? "S").toUpperCase()}
        </div>
        <div>
          <h1 className="text-2xl font-semibold">{data.student.displayName}</h1>
          <p className="text-sm text-white/50">Per-student progress · private to you</p>
        </div>
      </div>

      {/* State distribution */}
      <section className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h3 className="font-semibold">Cognitive state distribution</h3>
        <p className="text-xs text-white/50">Across their last {Math.min(20, data.sessions.length)} sessions.</p>
        {total === 0 ? (
          <p className="mt-3 text-sm text-white/50">No attention samples yet.</p>
        ) : (
          <div className="mt-4 flex w-full h-6 rounded-lg overflow-hidden border border-white/10">
            <div className="bg-emerald-500" style={{ width: `${pct(data.stateDistribution.focused)}%` }} title={`focused ${pct(data.stateDistribution.focused)}%`} />
            <div className="bg-red-500" style={{ width: `${pct(data.stateDistribution.confused)}%` }} title={`confused ${pct(data.stateDistribution.confused)}%`} />
            <div className="bg-amber-500" style={{ width: `${pct(data.stateDistribution.overloaded)}%` }} title={`overloaded ${pct(data.stateDistribution.overloaded)}%`} />
            <div className="bg-violet-500" style={{ width: `${pct(data.stateDistribution.stressed)}%` }} title={`stressed ${pct(data.stateDistribution.stressed)}%`} />
          </div>
        )}
        <div className="mt-3 grid grid-cols-4 gap-2 text-xs">
          <StatePill label="Focused" pct={pct(data.stateDistribution.focused)} color="text-emerald-300" />
          <StatePill label="Confused" pct={pct(data.stateDistribution.confused)} color="text-red-300" />
          <StatePill label="Overload" pct={pct(data.stateDistribution.overloaded)} color="text-amber-300" />
          <StatePill label="Stressed" pct={pct(data.stateDistribution.stressed)} color="text-violet-300" />
        </div>
      </section>

      {/* Automatic report */}
      <section className="mt-6 rounded-2xl border border-cyan-400/20 bg-cyan-400/[0.035] p-5">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h3 className="font-semibold">Automatic attention report</h3>
            <p className="text-xs text-white/50">Generated from synced video windows and cognitive sensor samples.</p>
          </div>
          <div className="text-right text-xs text-white/45">
            {total} sample{total === 1 ? "" : "s"} captured
          </div>
        </div>
        {data.weakSegments.length === 0 ? (
          <p className="mt-4 text-sm text-white/55">No weak segments yet. Reports appear after the learner studies with the camera sensor active.</p>
        ) : (
          <div className="mt-4 grid gap-3">
            {data.weakSegments.map((seg: any) => (
              <div key={seg.segmentId} className="rounded-lg border border-white/10 bg-black/25 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] uppercase tracking-widest text-cyan-200">{seg.lessonTitle} · {seg.label}</div>
                    <div className="mt-1 text-sm text-white/80 line-clamp-2">{seg.preview || "Untitled segment"}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xl font-semibold text-red-300">{seg.troublePct}%</div>
                    <div className="text-[10px] text-white/45">attention drop</div>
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
      <section className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h3 className="font-semibold">Per-lesson progress</h3>
        <ul className="mt-3 space-y-2">
          {data.lessons.map((l: any) => {
            const p = progressByLesson[l.id];
            const pctSeen = p?.segments_total ? Math.round((p.segments_seen / p.segments_total) * 100) : 0;
            return (
              <li key={l.id} className="rounded-lg bg-black/30 border border-white/10 p-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] text-white/40">Lesson {l.order_index + 1}</div>
                    <div className="font-medium truncate">{l.title}</div>
                  </div>
                  <div className="text-xs text-right shrink-0">
                    {p ? (
                      <>
                        <div className="text-white/70">{Math.round((p.focus_rate || 0) * 100)}% focus</div>
                        <div className="text-white/40">{Math.round((p.total_seconds || 0) / 60)}m watched</div>
                        {p.completed_at && <div className="text-emerald-300">✓ Completed</div>}
                      </>
                    ) : <div className="text-white/30">not started</div>}
                  </div>
                </div>
                {p && (
                  <div className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div className="h-full bg-cyan-400" style={{ width: `${pctSeen}%` }} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* Recent sessions */}
      <section className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h3 className="font-semibold">Recent study sessions</h3>
        {data.sessions.length === 0 ? (
          <p className="mt-3 text-sm text-white/50">No sessions yet.</p>
        ) : (
          <ul className="mt-3 space-y-1 text-sm">
            {data.sessionReports.slice(0, 10).map((s: any) => {
              const activeMinutes = Math.round((s.sampleCount || 0) / 60);
              return (
                <li key={s.id} className="rounded-lg border border-white/10 bg-black/25 p-3 text-white/70">
                  <div className="flex justify-between gap-3">
                    <span className="font-medium text-white/85">{s.lessonTitle}</span>
                    <span className="text-white/40">{new Date(s.startedAt).toLocaleString([], { dateStyle: "short", timeStyle: "short" })} · {activeMinutes ? `${activeMinutes}m active` : s.endedAt ? "0m active" : "live"}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-3 text-xs text-white/45">
                    <span className="text-emerald-300">{s.focusPct}% focus</span>
                    <span>{s.sampleCount} samples</span>
                    <span>{s.confusedPct}% confused</span>
                    <span>{s.overloadedPct}% overloaded</span>
                    <span>{s.stressedPct}% stressed</span>
                  </div>
                  {s.mainSegment && (
                    <div className="mt-2 text-xs text-white/45">
                      Most watched: <span className="text-white/70">{s.mainSegment.label}</span> · {s.mainSegment.preview}
                    </div>
                  )}
                  {s.windows?.length > 0 && (
                    <div className="mt-3">
                      <div className="mb-1 text-[10px] uppercase tracking-widest text-white/35">Window heatmap</div>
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
      <section className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h3 className="font-semibold">Private notes</h3>
        <p className="text-xs text-white/50">Only you can see these.</p>
        <div className="mt-3 flex gap-2">
          <input value={newNote} onChange={(e) => setNewNote(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") addNote(); }}
            placeholder="Add a note about this student…"
            className="flex-1 h-10 px-3 rounded-lg bg-black/40 border border-white/10" />
          <button onClick={addNote} disabled={saving || !newNote.trim()}
            className="h-10 px-4 rounded-lg bg-cyan-400 text-black font-semibold hover:bg-cyan-300 disabled:opacity-50">
            {saving ? "Saving…" : "Add"}
          </button>
        </div>
        <ul className="mt-4 space-y-2">
          {data.notes.map((n: any) => (
            <li key={n.id} className="rounded-lg bg-black/30 border border-white/10 p-3 flex items-start gap-3">
              <div className="flex-1">
                <div className="text-sm whitespace-pre-wrap">{n.body}</div>
                <div className="text-[11px] text-white/40 mt-1">{new Date(n.created_at).toLocaleString()}</div>
              </div>
              <button onClick={() => delNote(n.id)} className="text-xs text-white/40 hover:text-red-400">Delete</button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function StatePill({ label, pct, color }: { label: string; pct: number; color: string }) {
  return (
    <div className="rounded-lg bg-black/30 border border-white/10 p-2 text-center">
      <div className={`text-lg font-semibold ${color}`}>{pct}%</div>
      <div className="text-[10px] text-white/50 uppercase tracking-widest">{label}</div>
    </div>
  );
}

function ReportMetric({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="rounded-md bg-white/[0.04] border border-white/10 p-2 text-center">
      <div className={`font-semibold ${tone}`}>{value}</div>
      <div className="mt-0.5 uppercase tracking-widest text-white/35">{label}</div>
    </div>
  );
}
