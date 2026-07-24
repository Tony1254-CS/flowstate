import { createFileRoute, Link, useNavigate, useParams } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { getLiveClassroomFromClient } from "@/lib/client-classroom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/use-auth";

export const Route = createFileRoute("/_authenticated/teacher/live/$courseId")({
  component: LiveClassroom,
});

function LiveClassroom() {
  const { courseId } = useParams({ from: "/_authenticated/teacher/live/$courseId" });
  const nav = useNavigate();
  const { role, loading } = useAuth();
  const [snap, setSnap] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const nudgeRef = useRef(0);

  async function refresh() {
    try { setSnap(await getLiveClassroomFromClient(courseId)); }
    catch (e: any) { setErr(e?.message); }
  }
  useEffect(() => {
    if (loading) return;
    if (role !== "teacher") {
      nav({ to: "/learn", replace: true });
      return;
    }
    refresh();
    const t = setInterval(refresh, 2_000);
    return () => clearInterval(t);
  }, [courseId, loading, role, nav]);

  // Realtime nudge: samples are RLS-filtered to this teacher's classrooms; debounce lightly
  // so the live board tracks student attention within a couple seconds.
  useEffect(() => {
    const channel = supabase
      .channel(`live-classroom-${courseId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "attention_samples" }, () => {
        const now = Date.now();
        if (now - nudgeRef.current > 500) { nudgeRef.current = now; setTick((n) => n + 1); }
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "study_sessions" }, () => {
        const now = Date.now();
        if (now - nudgeRef.current > 500) { nudgeRef.current = now; setTick((n) => n + 1); }
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [courseId]);
  useEffect(() => { if (tick > 0) refresh(); }, [tick]);

  if (loading || role !== "teacher") return <div className="max-w-5xl mx-auto p-8 text-muted-foreground">Redirecting…</div>;
  if (err) return <div className="max-w-5xl mx-auto p-8 text-red-400">{err}</div>;
  if (!snap) return <div className="max-w-5xl mx-auto p-8 text-muted-foreground">Connecting to live view…</div>;

  const counts = { focused: 0, confused: 0, overloaded: 0, stressed: 0 };
  for (const s of snap.students) if ((counts as any)[s.state] !== undefined) (counts as any)[s.state]++;

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <Link to="/teacher/courses/$courseId" params={{ courseId }} className="text-sm text-muted-foreground/70 hover:text-foreground">
        ← Back to classroom
      </Link>
      <div className="mt-3 flex items-start justify-between flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <div className="text-xs uppercase tracking-widest text-emerald-300">Live classroom</div>
          </div>
          <h1 className="text-3xl font-semibold mt-1">{snap.students.length} student{snap.students.length === 1 ? "" : "s"} studying now</h1>
          <p className="text-muted-foreground text-sm mt-1">Cognitive state and exact lesson window refresh as each student's sensor emits samples.</p>
        </div>
        <div className="flex gap-2">
          <Chip label="focused" count={counts.focused} color="emerald" />
          <Chip label="confused" count={counts.confused} color="red" />
          <Chip label="overloaded" count={counts.overloaded} color="amber" />
          <Chip label="stressed" count={counts.stressed} color="violet" />
        </div>
      </div>

      {snap.students.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-border p-12 text-center text-muted-foreground/70">
          <div className="text-lg">Nobody is studying right now.</div>
          <div className="text-sm mt-2">This page updates automatically as students open lessons.</div>
        </div>
      ) : (
        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {snap.students.map((s: any) => (
            <div key={s.sessionId} className={`rounded-2xl border p-4 ${cardStyle(s.state)}`}>
              <div className="flex items-center justify-between">
                <div className="text-[10px] uppercase tracking-widest text-muted-foreground/70">{s.lessonTitle}</div>
                <span className={`text-[10px] font-semibold uppercase tracking-widest ${textFor(s.state)}`}>{s.state}</span>
              </div>
              <div className="mt-3 flex items-center gap-3">
                <div className={`w-12 h-12 rounded-full flex items-center justify-center text-primary-foreground font-bold ${bgFor(s.state)}`}>
                  {(s.displayName?.[0] ?? "S").toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="font-semibold truncate">{s.displayName}</div>
                  <div className="text-[11px] text-muted-foreground/60">
                    Started {new Date(s.startedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </div>
                </div>
              </div>
              <div className="mt-4 rounded-lg border border-border bg-foreground/5 p-3">
                <div className="flex items-center justify-between">
                  <div className="text-[10px] uppercase tracking-widest text-muted-foreground/60">Current window</div>
                  {typeof s.videoTimeSec === "number" && (
                    <div className="text-[10px] font-mono text-muted-foreground">
                      ▶ {Math.floor(s.videoTimeSec / 60)}:{String(s.videoTimeSec % 60).padStart(2, "0")}
                    </div>
                  )}
                </div>
                <div className="mt-1 text-sm text-foreground/85">{s.currentSegment?.label ?? "Waiting for segment"}</div>
                {s.currentSegment?.preview && (
                  <div className="mt-1 text-xs text-foreground/45 line-clamp-2">{s.currentSegment.preview}</div>
                )}
              </div>
              {Array.isArray(s.recentStates) && s.recentStates.length > 0 && (
                <div className="mt-3">
                  <div className="text-[10px] uppercase tracking-widest text-muted-foreground/60 mb-1 flex items-center justify-between">
                    <span>Last {s.recentStates.length}s · {Math.round((s.recentFocusRate ?? 0) * 100)}% focused</span>
                    {(s.recentSkipCount ?? 0) > 0 && (
                      <span className="rounded bg-orange-500/20 text-orange-200 px-1.5 py-0.5 text-[10px] font-semibold">
                        ⏭ {s.recentSkipCount} skip{s.recentSkipCount === 1 ? "" : "s"} · {s.recentSkipSeconds}s
                      </span>
                    )}
                  </div>
                  <div className="flex gap-[2px] h-2">
                    {s.recentStates.map((st: string, i: number) => (
                      <div key={i} className={`flex-1 rounded-sm ${bgFor(st)}`} title={st} />
                    ))}
                  </div>
                </div>
              )}
              <div className="mt-3 text-[11px] text-foreground/35">
                Last sample {new Date(s.lastSampleAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="mt-8 text-xs text-muted-foreground/60 text-center">
        Last update: {new Date(snap.updatedAt).toLocaleTimeString()}
      </div>
    </div>
  );
}

function Chip({ label, count, color }: { label: string; count: number; color: string }) {
  const map: Record<string, string> = {
    emerald: "bg-emerald-500/15 text-emerald-200 border-emerald-500/30",
    red: "bg-red-500/15 text-red-200 border-red-500/30",
    amber: "bg-amber-500/15 text-amber-200 border-amber-500/30",
    violet: "bg-violet-500/15 text-violet-200 border-violet-500/30",
  };
  return (
    <div className={`rounded-lg border px-3 py-1.5 text-xs ${map[color]}`}>
      <span className="font-semibold">{count}</span> {label}
    </div>
  );
}

function cardStyle(state: string) {
  return state === "focused" ? "border-emerald-500/30 bg-emerald-500/[0.06]"
    : state === "confused" ? "border-red-500/30 bg-red-500/[0.06]"
    : state === "overloaded" ? "border-amber-500/30 bg-amber-500/[0.06]"
    : "border-violet-500/30 bg-violet-500/[0.06]";
}
function textFor(s: string) {
  return s === "focused" ? "text-emerald-300"
    : s === "confused" ? "text-red-300"
    : s === "overloaded" ? "text-amber-300" : "text-violet-300";
}
function bgFor(s: string) {
  return s === "focused" ? "bg-emerald-400"
    : s === "confused" ? "bg-red-400"
    : s === "overloaded" ? "bg-amber-400" : "bg-violet-400";
}
