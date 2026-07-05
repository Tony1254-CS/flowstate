import { createFileRoute, Link, useSearch, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { searchClassrooms, submitEnrollmentRequest, getCoursePaymentInfo } from "@/lib/courses.functions";
import { getStudentDashboard } from "@/lib/learner.functions";
import { useAuth } from "@/lib/use-auth";

export const Route = createFileRoute("/_authenticated/learn/")({
  validateSearch: z.object({
    course: z.string().uuid().optional(),
    join: z.string().max(12).optional(),
  }).parse,
  component: LearnHome,
});


function LearnHome() {
  const search = useSearch({ from: "/_authenticated/learn/" });
  const nav = useNavigate();
  const { displayName } = useAuth();
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<any[]>([]);
  const [selected, setSelected] = useState<any | null>(null);
  const [transactionId, setTransactionId] = useState("");
  const [searching, setSearching] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [joinMsg, setJoinMsg] = useState<string | null>(null);

  async function load() {
    try { setData(await getStudentDashboard()); }
    catch (e: any) { setErr(e?.message ?? String(e)); }
  }
  useEffect(() => { void load(); }, []);

  useEffect(() => {
    if (search.join) {
      setJoinMsg("Classrooms now require a transaction ID. Search for the classroom and submit a request.");
      nav({ to: "/learn", replace: true });
    } else if (search.course) {
      setJoinMsg("Open access is disabled. Search for the classroom and submit your transaction ID.");
      nav({ to: "/learn", replace: true });
    }
  }, [search.join, search.course]);

  async function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    if (query.trim().length < 2) return;
    setSearching(true); setJoinMsg(null); setErr(null);
    try {
      const rows = await searchClassrooms({ data: { query } });
      setResults(rows as any[]);
      if ((rows as any[]).length === 0) setJoinMsg("No matching classroom found.");
    } catch (e: any) { setErr(e?.message ?? String(e)); }
    finally { setSearching(false); }
  }

  async function submitRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || transactionId.trim().length < 3) return;
    setRequesting(true); setJoinMsg(null); setErr(null);
    try {
      const r = await submitEnrollmentRequest({ data: { courseId: selected.id, transactionId } });
      setJoinMsg(r.message ?? "Request submitted.");
      setTransactionId("");
      if (r.status === "approved") {
        setSelected(null);
        setResults([]);
        await load();
      }
    } catch (e: any) { setErr(e?.message ?? String(e)); }
    finally { setRequesting(false); }
  }

  if (err) return <div className="max-w-5xl mx-auto p-8 text-red-400">{err}</div>;
  if (!data) return <div className="max-w-5xl mx-auto p-8 text-white/60">Loading your dashboard…</div>;

  const { classrooms, continueCard, week, sparkline, streak, reviewCount, achievements, accessRequests } = data;
  const maxMin = Math.max(1, ...sparkline.map((d: any) => d.minutes));

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      {/* Header */}
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <div className="text-xs uppercase tracking-widest text-white/40">Learner dashboard</div>
          <h1 className="text-3xl font-semibold">Welcome back{displayName ? `, ${displayName.split(" ")[0]}` : ""}</h1>
          <p className="text-white/60 text-sm mt-1">
            FlowState is tracking your focus, mapping what you understand, and building your review pack in real time.
          </p>
        </div>
        <StreakBadge streak={streak} />
      </div>

      {/* Top row: continue + week */}
      <div className="grid md:grid-cols-[1.6fr_1fr] gap-4">
        {continueCard ? (
          <Link to="/learn/lessons/$lessonId" params={{ lessonId: continueCard.lesson.id }}
            className="rounded-2xl border border-cyan-300/25 bg-gradient-to-br from-cyan-500/[0.08] via-transparent to-transparent p-5 hover:border-cyan-300/50 transition-all group">
            <div className="text-[10px] uppercase tracking-widest text-cyan-300/70">Continue learning</div>
            <div className="mt-1 text-xs text-white/50">{continueCard.courseTitle}</div>
            <div className="mt-1 text-xl font-semibold">{continueCard.lesson.title}</div>
            <div className="mt-4 h-2 rounded-full bg-white/10 overflow-hidden">
              <div className="h-full bg-gradient-to-r from-cyan-400 to-cyan-200" style={{ width: `${continueCard.percent}%` }} />
            </div>
            <div className="mt-2 flex items-center justify-between text-sm">
              <span className="text-white/60">{continueCard.percent}% complete</span>
              <span className="text-cyan-300 group-hover:translate-x-0.5 transition-transform">Resume →</span>
            </div>
          </Link>
        ) : (
          <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
            <div className="text-[10px] uppercase tracking-widest text-white/40">Continue learning</div>
            <div className="mt-3 text-white/60 text-sm">Join a classroom below to start studying.</div>
          </div>
        )}

        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
          <div className="text-[10px] uppercase tracking-widest text-white/40">This week</div>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            <Stat label="Focus" value={`${Math.round(week.focusRate * 100)}%`} />
            <Stat label="Minutes" value={`${week.minutes}`} />
            <Stat label="Sessions" value={`${week.sessions}`} />
          </div>
          <div className="mt-4 flex items-end justify-between gap-1 h-14">
            {sparkline.map((d: any) => (
              <div key={d.day} className="flex-1 flex flex-col items-center gap-1">
                <div className="w-full rounded-t bg-cyan-400/70"
                  style={{ height: `${(d.minutes / maxMin) * 100}%`, minHeight: 2 }}
                  title={`${d.day}: ${d.minutes} min`} />
                <div className="text-[9px] text-white/40">{d.day.slice(-2)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Review + join */}
      <div className="grid md:grid-cols-[1fr_1fr] gap-4">
        <ReviewCard count={reviewCount} />
        <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
          <div className="text-[10px] uppercase tracking-widest text-white/40">Request classroom access</div>
          <form onSubmit={submitSearch} className="mt-3 flex gap-2">
            <input value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder="Search teacher or classroom" maxLength={80}
              className="flex-1 h-11 px-3 rounded-lg bg-black/40 border border-white/10 text-sm" />
            <button disabled={searching || query.trim().length < 2}
              className="h-11 px-5 rounded-lg bg-cyan-400 text-black font-semibold hover:bg-cyan-300 disabled:opacity-50">
              {searching ? "…" : "Search"}
            </button>
          </form>
          {results.length > 0 && (
            <div className="mt-3 grid gap-2">
              {results.map((r) => (
                <button key={r.id} type="button" onClick={() => setSelected(r)}
                  className={`text-left rounded-lg border p-3 transition-colors ${selected?.id === r.id ? "border-cyan-300/60 bg-cyan-300/[0.08]" : "border-white/10 bg-black/20 hover:border-cyan-300/30"}`}>
                  <div className="font-medium">{r.title}</div>
                  <div className="text-xs text-white/50">by {r.teacher_name ?? "Instructor"}{r.subject && ` · ${r.subject}`}</div>
                </button>
              ))}
            </div>
          )}
          {selected && (
            <form onSubmit={submitRequest} className="mt-3 rounded-lg border border-cyan-400/20 bg-cyan-400/[0.04] p-3">
              <div className="text-xs text-cyan-200">Transaction ID for {selected.title}</div>
              <div className="mt-2 flex gap-2">
                <input value={transactionId} onChange={(e) => setTransactionId(e.target.value)}
                  placeholder="Payment transaction ID" maxLength={160}
                  className="flex-1 h-10 px-3 rounded-lg bg-black/40 border border-white/10 text-sm" />
                <button disabled={requesting || transactionId.trim().length < 3}
                  className="h-10 px-4 rounded-lg bg-cyan-400 text-black text-sm font-semibold disabled:opacity-50">
                  {requesting ? "…" : "Request"}
                </button>
              </div>
            </form>
          )}
          {joinMsg && <div className="mt-2 text-xs text-emerald-300">{joinMsg}</div>}
        </section>
      </div>

      {/* Classrooms */}
      <section>
        <h2 className="text-lg font-semibold mb-3">Your classrooms</h2>
        {classrooms.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 p-8 text-center text-white/50">
            No classrooms yet. Search for your teacher or classroom and submit your transaction ID.
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-3">
            {classrooms.map((c: any) => (
              <Link key={c.course.id} to="/learn/classrooms/$courseId" params={{ courseId: c.course.id }}
                className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 hover:border-cyan-300/40 transition-colors block">
                <div className="text-[10px] uppercase tracking-widest text-white/40">
                  {c.course.subject || ""}{c.course.level && ` · ${c.course.level}`}
                </div>
                <div className="font-semibold mt-0.5">{c.course.title}</div>
                <div className="text-xs text-white/50">by {c.course.teacher_name ?? "Instructor"}</div>
                <div className="mt-3 h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full bg-cyan-400"
                    style={{ width: `${c.totalLessons > 0 ? (c.completedLessons / c.totalLessons) * 100 : 0}%` }} />
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-white/60">
                  <span>{c.completedLessons} / {c.totalLessons} lessons</span>
                  {c.avgFocus != null && <span className="text-cyan-300">Focus {Math.round(c.avgFocus * 100)}%</span>}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {accessRequests?.length > 0 && (
        <section>
          <h2 className="text-lg font-semibold mb-3">Access requests</h2>
          <div className="grid gap-2">
            {accessRequests.map((r: any) => (
              <div key={r.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium">{r.course?.title ?? "Classroom"}</div>
                  <div className="text-xs text-white/45">by {r.course?.teacher_name ?? "Instructor"} · requested {new Date(r.createdAt).toLocaleDateString()}</div>
                  <div className="mt-1 font-mono text-[11px] text-white/35 break-all">{r.transactionId}</div>
                </div>
                <RequestStatus status={r.status} />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Achievements */}
      <section>
        <h2 className="text-lg font-semibold mb-3">Achievements</h2>
        {achievements.length === 0 ? (
          <div className="text-sm text-white/40">Study your first lesson to start unlocking badges.</div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {achievements.map((a: any) => <BadgeChip key={a.code} code={a.code} meta={a.meta} />)}
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-lg font-semibold">{value}</div>
      <div className="text-[10px] uppercase tracking-widest text-white/40">{label}</div>
    </div>
  );
}

function StreakBadge({ streak }: { streak: number }) {
  const on = streak > 0;
  return (
    <div className={`rounded-full px-4 py-2 border ${on ? "border-orange-400/40 bg-orange-400/10 text-orange-200" : "border-white/10 bg-white/[0.03] text-white/50"} flex items-center gap-2`}>
      <span className="text-lg">🔥</span>
      <div>
        <div className="text-lg font-semibold leading-none">{streak}</div>
        <div className="text-[10px] uppercase tracking-widest opacity-70">day streak</div>
      </div>
    </div>
  );
}

function ReviewCard({ count }: { count: number }) {
  return (
    <Link to="/learn/review"
      className={`rounded-2xl border p-5 block transition-colors ${count > 0
        ? "border-fuchsia-400/30 bg-fuchsia-500/[0.06] hover:border-fuchsia-400/60"
        : "border-white/10 bg-white/[0.02]"}`}>
      <div className="text-[10px] uppercase tracking-widest text-fuchsia-300/80">Review queue</div>
      <div className="mt-1 text-xl font-semibold">
        {count > 0 ? `${count} segments to review` : "You're all caught up"}
      </div>
      <div className="mt-1 text-xs text-white/60">
        {count > 0
          ? "Spaced repetition on the moments where you got stuck. 5 minutes locks it in."
          : "New review items appear after each study session."}
      </div>
      {count > 0 && <div className="mt-3 text-sm text-fuchsia-200">Start review →</div>}
    </Link>
  );
}

function RequestStatus({ status }: { status: string }) {
  const cls = status === "approved" ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
    : status === "pending" ? "border-amber-400/30 bg-amber-400/10 text-amber-200"
    : "border-red-400/30 bg-red-400/10 text-red-200";
  return <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] uppercase tracking-widest ${cls}`}>{status.replace(/_/g, " ")}</span>;
}

const BADGE_LABEL: Record<string, { label: string; emoji: string }> = {
  deep_work_25: { label: "Deep Work 25", emoji: "🧘" },
  deep_work_60: { label: "Deep Work 60", emoji: "🏆" },
  laser_focus: { label: "Laser Focus", emoji: "🎯" },
  first_lesson_complete: { label: "First Lesson", emoji: "🎓" },
  streak_3: { label: "3-Day Streak", emoji: "🔥" },
  streak_7: { label: "7-Day Streak", emoji: "🔥" },
  streak_30: { label: "30-Day Streak", emoji: "🔥" },
};
function BadgeChip({ code, meta }: { code: string; meta: any }) {
  const b = BADGE_LABEL[code] ?? { label: code, emoji: "⭐" };
  return (
    <div className="px-3 py-1.5 rounded-full border border-cyan-300/25 bg-cyan-300/[0.05] text-sm flex items-center gap-2">
      <span>{b.emoji}</span>
      <span>{b.label}</span>
      {meta?.streak && <span className="text-xs text-white/50">×{meta.streak}</span>}
      {meta?.minutes && <span className="text-xs text-white/50">{meta.minutes}m</span>}
    </div>
  );
}
