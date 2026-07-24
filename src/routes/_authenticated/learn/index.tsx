import { createFileRoute, Link, useSearch, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { getCoursePaymentInfoFromClient, searchClassroomsFromClient, submitEnrollmentRequestFromClient } from "@/lib/client-classroom";
import { getStudentDashboardResilient } from "@/lib/client-dashboards";
import { useAuth } from "@/lib/use-auth";

const defaultWeek = { minutes: 0, sessions: 0, focusRate: 0 };

function lastSevenDays() {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.now() - (6 - i) * 24 * 3600 * 1000);
    return { day: d.toISOString().slice(0, 10), minutes: 0, focusRate: 0 };
  });
}

function normalizeDashboard(data: any) {
  const sparkline = Array.isArray(data?.sparkline) && data.sparkline.length > 0
    ? data.sparkline.map((d: any) => ({
        day: String(d?.day ?? ""),
        minutes: Number.isFinite(Number(d?.minutes)) ? Number(d.minutes) : 0,
        focusRate: Number.isFinite(Number(d?.focusRate)) ? Number(d.focusRate) : 0,
      }))
    : lastSevenDays();

  return {
    classrooms: Array.isArray(data?.classrooms) ? data.classrooms : [],
    continueCard: data?.continueCard ?? null,
    week: {
      minutes: Number.isFinite(Number(data?.week?.minutes)) ? Number(data.week.minutes) : defaultWeek.minutes,
      sessions: Number.isFinite(Number(data?.week?.sessions)) ? Number(data.week.sessions) : defaultWeek.sessions,
      focusRate: Number.isFinite(Number(data?.week?.focusRate)) ? Number(data.week.focusRate) : defaultWeek.focusRate,
    },
    sparkline,
    streak: Number.isFinite(Number(data?.streak)) ? Number(data.streak) : 0,
    reviewCount: Number.isFinite(Number(data?.reviewCount)) ? Number(data.reviewCount) : 0,
    achievements: Array.isArray(data?.achievements) ? data.achievements : [],
    accessRequests: Array.isArray(data?.accessRequests) ? data.accessRequests : [],
  };
}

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
  const [joinOpen, setJoinOpen] = useState(false);
  const [joinMsg, setJoinMsg] = useState<string | null>(null);

  async function load() {
    try { setData(await getStudentDashboardResilient()); }
    catch (e: any) { setErr(e?.message ?? String(e)); }
  }
  useEffect(() => { void load(); }, []);

  useEffect(() => {
    if (search.join) {
      setJoinMsg("Classrooms now require a transaction ID. Use 'Join classroom' to submit a request.");
      nav({ to: "/learn", replace: true });
    } else if (search.course) {
      setJoinMsg("Open access is disabled. Use 'Join classroom' to submit your transaction ID.");
      nav({ to: "/learn", replace: true });
    }
  }, [search.join, search.course]);

  if (err) return <div className="max-w-5xl mx-auto p-8 text-red-400">{err}</div>;
  if (!data) return <div className="max-w-5xl mx-auto p-8 text-muted-foreground">Loading your dashboard…</div>;

  const { classrooms, continueCard, week, sparkline, streak, reviewCount, achievements, accessRequests } = normalizeDashboard(data);
  const maxMin = Math.max(1, ...sparkline.map((d: any) => d.minutes));


  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10">
      {/* Header */}
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
        <div className="min-w-0">
          <div className="text-[10px] uppercase tracking-[0.28em] text-primary">Learner dashboard</div>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Welcome back{displayName ? `, ${displayName.split(" ")[0]}` : ""}.
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            FlowState is tracking your focus, mapping what you understand, and building your review pack in real time.
          </p>
        </div>
        <StreakBadge streak={streak} />
      </header>

      {/* Top row: continue + week */}
      <div className="grid gap-4 md:grid-cols-[1.6fr_1fr]">
        {continueCard ? (
          <Link
            to="/learn/lessons/$lessonId"
            params={{ lessonId: continueCard.lesson.id }}
            className="glass-strong specular group relative flex flex-col justify-between overflow-hidden rounded-3xl p-6 transition-transform hover:-translate-y-px"
          >
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 opacity-70"
              style={{
                background:
                  "radial-gradient(ellipse 60% 60% at 100% 0%, color-mix(in oklab, var(--cyan) 18%, transparent), transparent 60%)",
              }}
            />
            <div className="relative">
              <div className="text-[10px] uppercase tracking-[0.28em] text-primary">Continue learning</div>
              <div className="mt-2 text-xs uppercase tracking-[0.22em] text-muted-foreground">{continueCard.courseTitle}</div>
              <div className="mt-2 font-display text-2xl font-semibold tracking-tight text-foreground">{continueCard.lesson.title}</div>
            </div>
            <div className="relative mt-8 flex flex-wrap items-center gap-5">
              <ProgressRing percent={continueCard.percent} />
              <div className="min-w-[140px] flex-1">
                <div className="text-sm text-muted-foreground">
                  <span className="font-medium tabular-nums text-foreground">{continueCard.percent}%</span> complete
                </div>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-foreground/10">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${continueCard.percent}%`,
                      background: "var(--gradient-cyan)",
                      boxShadow: "0 0 12px -2px var(--cyan-glow)",
                    }}
                  />
                </div>
              </div>
              <span
                className="specular inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition-transform group-hover:translate-x-0.5"
                style={{ boxShadow: "var(--shadow-glow)" }}
              >
                Resume →
              </span>
            </div>
          </Link>
        ) : (
          <div className="glass flex flex-col justify-between rounded-3xl p-6">
            <div>
              <div className="text-[10px] uppercase tracking-[0.28em] text-primary">Continue learning</div>
              <div className="mt-3 font-display text-xl font-semibold text-foreground">Nothing in progress yet</div>
              <p className="mt-2 text-sm text-muted-foreground">Join a classroom below to start your first lesson.</p>
            </div>
          </div>
        )}

        <div className="glass rounded-3xl p-6">
          <div className="text-[10px] uppercase tracking-[0.28em] text-primary">This week</div>
          <div className="mt-4 grid grid-cols-3 gap-3">
            <Stat label="Focus" value={`${Math.round(week.focusRate * 100)}%`} />
            <Stat label="Minutes" value={`${week.minutes}`} />
            <Stat label="Sessions" value={`${week.sessions}`} />
          </div>
          <div className="mt-5 flex h-16 items-end justify-between gap-1.5">
            {sparkline.map((d: any) => {
              const h = Math.max(6, (d.minutes / maxMin) * 100);
              const tone =
                d.focusRate >= 0.7 ? "var(--state-focused)" :
                d.focusRate >= 0.4 ? "var(--cyan)" :
                "color-mix(in oklab, var(--foreground) 20%, transparent)";
              return (
                <div key={d.day} className="flex flex-1 flex-col items-center gap-1.5">
                  <div
                    className="w-full rounded-md transition-all"
                    style={{ height: `${h}%`, background: tone, boxShadow: d.minutes > 0 ? `0 0 10px -3px ${tone}` : "none" }}
                    title={`${d.day}: ${d.minutes} min · focus ${Math.round(d.focusRate * 100)}%`}
                  />
                  <div className="font-mono text-[9px] text-muted-foreground">{d.day.slice(-2)}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Review + join */}
      <div className="grid gap-4 md:grid-cols-2">
        <ReviewCard count={reviewCount} />
        <section className="glass-strong specular relative flex flex-col justify-between overflow-hidden rounded-3xl p-6">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-80"
            style={{
              background:
                "radial-gradient(ellipse 70% 60% at 0% 100%, color-mix(in oklab, var(--cyan) 16%, transparent), transparent 60%)",
            }}
          />
          <div className="relative">
            <div className="text-[10px] uppercase tracking-[0.28em] text-primary">Join a classroom</div>
            <div className="mt-2 font-display text-xl font-semibold tracking-tight text-foreground">
              Enroll with a payment transaction ID
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Search your teacher, then submit your payment transaction ID for verified enrollment.
            </p>
          </div>
          <div className="relative mt-6 flex flex-wrap items-center gap-3">
            <button
              onClick={() => setJoinOpen(true)}
              className="specular inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition-transform hover:-translate-y-px"
              style={{ boxShadow: "var(--shadow-glow)" }}
            >
              Join classroom →
            </button>
            {joinMsg && <div className="text-xs text-muted-foreground">{joinMsg}</div>}
          </div>
        </section>
      </div>


      {/* Classrooms */}
      <section>
        <h2 className="font-display text-lg font-semibold tracking-tight text-foreground">Your classrooms</h2>
        {classrooms.length === 0 ? (
          <div className="mt-3 rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            No classrooms yet. Search for your teacher and submit your transaction ID.
          </div>
        ) : (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {classrooms.map((c: any) => {
              const pct = c.totalLessons > 0 ? (c.completedLessons / c.totalLessons) * 100 : 0;
              return (
                <Link
                  key={c.course.id}
                  to="/learn/classrooms/$courseId"
                  params={{ courseId: c.course.id }}
                  className="glass specular block rounded-2xl p-5 transition-transform hover:-translate-y-px"
                >
                  <div className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
                    {c.course.subject || "Classroom"}{c.course.level && ` · ${c.course.level}`}
                  </div>
                  <div className="mt-1 font-display text-lg font-semibold tracking-tight text-foreground">{c.course.title}</div>
                  <div className="text-xs text-muted-foreground">by {c.course.teacher_name ?? "Instructor"}</div>
                  <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-foreground/10">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, background: "var(--gradient-cyan)" }} />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                    <span className="tabular-nums">{c.completedLessons} / {c.totalLessons} lessons</span>
                    {c.avgFocus != null && (
                      <span className="tabular-nums text-primary">Focus {Math.round(c.avgFocus * 100)}%</span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>


      {accessRequests?.length > 0 && (
        <section>
          <h2 className="text-lg font-semibold mb-3">Access requests</h2>
          <div className="grid gap-2">
            {accessRequests.map((r: any) => (
              <div key={r.id} className="rounded-xl border border-border bg-foreground/5 p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium">{r.course?.title ?? "Classroom"}</div>
                  <div className="text-xs text-foreground/45">by {r.course?.teacher_name ?? "Instructor"} · requested {new Date(r.createdAt).toLocaleDateString()}</div>
                  <div className="mt-1 font-mono text-[11px] text-foreground/35 break-all">{r.transactionId}</div>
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
          <div className="text-sm text-muted-foreground/60">Study your first lesson to start unlocking badges.</div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {achievements.map((a: any) => <BadgeChip key={a.code} code={a.code} meta={a.meta} />)}
          </div>
        )}
      </section>

      {joinOpen && (
        <JoinClassroomModal
          onClose={() => setJoinOpen(false)}
          onJoined={async (msg) => { setJoinMsg(msg); setJoinOpen(false); await load(); }}
        />
      )}
    </div>
  );
}

// ==================== Two-step Join Modal ====================

type Step = "search" | "hasTx" | "pay" | "enterTx";

function JoinClassroomModal({ onClose, onJoined }: { onClose: () => void; onJoined: (msg: string) => void }) {
  const [step, setStep] = useState<Step>("search");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<any[]>([]);
  const [selected, setSelected] = useState<any | null>(null);
  const [transactionId, setTransactionId] = useState("");
  const [payInfo, setPayInfo] = useState<any | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  async function doSearch(e: React.FormEvent) {
    e.preventDefault();
    if (query.trim().length < 2) return;
    setBusy(true); setErr(null); setStatusMsg(null);
    try {
      const rows = await searchClassroomsFromClient(query);
      setResults(rows as any[]);
      if ((rows as any[]).length === 0) setStatusMsg("No matching classroom found.");
    } catch (e: any) { setErr(e?.message ?? String(e)); }
    finally { setBusy(false); }
  }

  function pick(c: any) {
    setSelected(c);
    setStep("hasTx");
  }

  async function loadPay() {
    if (!selected) return;
    setBusy(true); setErr(null);
    try {
      const info = await getCoursePaymentInfoFromClient(selected.id);
      setPayInfo(info);
      setStep("pay");
    } catch (e: any) { setErr(e?.message ?? String(e)); }
    finally { setBusy(false); }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || transactionId.trim().length < 3) return;
    setBusy(true); setErr(null);
    try {
      const r = await submitEnrollmentRequestFromClient(selected.id, transactionId);
      if (r.status === "approved") { onJoined(r.message ?? "Joined!"); }
      else { setStatusMsg(r.message ?? "Request submitted."); }
    } catch (e: any) { setErr(e?.message ?? String(e)); }
    finally { setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="max-w-xl w-full rounded-2xl border border-primary/20 bg-card p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-primary/80">
              {step === "search" ? "Step 1 · Find classroom" : step === "hasTx" ? "Step 2 · Verification" : step === "pay" ? "Payment details" : "Enter transaction ID"}
            </div>
            <h3 className="text-lg font-semibold mt-0.5">
              {step === "search" ? "Search your classroom"
                : step === "hasTx" ? "Submit your payment transaction ID"
                : step === "pay" ? `Send money to ${payInfo?.course.teacherName ?? "the teacher"}`
                : `Paste your transaction ID`}
            </h3>
          </div>
          <button onClick={onClose} className="text-muted-foreground/60 hover:text-foreground text-xl leading-none">×</button>
        </div>

        {selected && step !== "search" && (
          <div className="mt-3 rounded-lg border border-primary/15 bg-primary/[0.04] p-2 text-xs">
            <span className="text-muted-foreground/70">Classroom:</span> <span className="font-medium">{selected.title}</span>
            <span className="text-muted-foreground/60"> · by {selected.teacher_name ?? "Instructor"}</span>
          </div>
        )}

        {step === "search" && (
          <div className="mt-4">
            <form onSubmit={doSearch} className="flex gap-2">
              <input value={query} onChange={(e) => setQuery(e.target.value)} autoFocus
                placeholder="Search teacher name or classroom" maxLength={80}
                className="flex-1 h-11 px-3 rounded-lg bg-foreground/10 border border-border text-sm" />
              <button disabled={busy || query.trim().length < 2}
                className="h-11 px-5 rounded-lg bg-primary text-primary-foreground font-semibold hover:bg-primary disabled:opacity-50">
                {busy ? "…" : "Search"}
              </button>
            </form>
            {results.length > 0 && (
              <div className="mt-3 grid gap-2 max-h-72 overflow-auto pr-1">
                {results.map((r) => (
                  <button key={r.id} type="button" onClick={() => pick(r)}
                    className="text-left rounded-lg border border-border bg-foreground/5 hover:border-primary/40 p-3">
                    <div className="font-medium">{r.title}</div>
                    <div className="text-xs text-muted-foreground/70">by {r.teacher_name ?? "Instructor"}{r.subject && ` · ${r.subject}`}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {step === "hasTx" && (
          <div className="mt-5 grid grid-cols-2 gap-3">
            <button onClick={() => setStep("enterTx")}
              className="rounded-xl border border-primary/40 bg-primary/[0.06] hover:bg-primary/[0.12] p-5 text-left">
              <div className="text-2xl">✅</div>
              <div className="mt-2 font-semibold">I have a transaction ID</div>
              <div className="text-xs text-muted-foreground/70 mt-1">Paste it to request access.</div>
            </button>
            <button onClick={loadPay} disabled={busy}
              className="rounded-xl border border-border bg-foreground/5 hover:bg-foreground/10 p-5 text-left disabled:opacity-50">
              <div className="text-2xl">💸</div>
              <div className="mt-2 font-semibold">View payment details</div>
              <div className="text-xs text-muted-foreground/70 mt-1">Available after you submit a request.</div>
            </button>
          </div>
        )}

        {step === "pay" && payInfo && (
          <div className="mt-4 space-y-3">
            {payInfo.locked ? (
              <div className="rounded-lg border border-amber-400/20 bg-amber-400/[0.05] p-4 text-sm text-amber-100">
                Payment account details are protected. Submit your transaction ID first; if it needs teacher review, payment details become available with your request status.
              </div>
            ) : payInfo.methods.length === 0 ? (
              <div className="rounded-lg border border-amber-400/20 bg-amber-400/[0.05] p-4 text-sm text-amber-100">
                The teacher hasn't added any payment methods yet. Contact them directly.
              </div>
            ) : (
              <div className="grid gap-2">
                {payInfo.methods.map((m: any) => (
                  <div key={m.id} className="rounded-lg border border-primary/20 bg-primary/[0.04] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[10px] uppercase tracking-widest text-primary/90">{m.provider}</div>
                        <div className="font-mono text-base text-foreground truncate">{m.account_number}</div>
                        {m.account_name && <div className="text-xs text-muted-foreground">{m.account_name}</div>}
                      </div>
                      <button onClick={() => navigator.clipboard?.writeText(m.account_number)}
                        className="h-8 px-3 rounded-md bg-foreground/10 hover:bg-foreground/10 text-xs shrink-0">Copy</button>
                    </div>
                    {m.expected_amount && (
                      <div className="mt-2 text-sm text-amber-300">Send {m.currency ?? "BDT"} {m.expected_amount}</div>
                    )}
                    {m.instructions && <div className="mt-1 text-xs text-foreground/55">{m.instructions}</div>}
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-between">
              <button onClick={() => setStep("hasTx")} className="text-xs text-muted-foreground/70 hover:text-foreground">← Back</button>
              <button onClick={() => setStep("enterTx")}
                className="h-10 px-5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary">
                Enter transaction ID
              </button>
            </div>
          </div>
        )}

        {step === "enterTx" && (
          <form onSubmit={submit} className="mt-4 space-y-3">
            <input value={transactionId} onChange={(e) => setTransactionId(e.target.value)} autoFocus
              placeholder="Payment transaction ID" maxLength={160}
              className="w-full h-11 px-3 rounded-lg bg-foreground/10 border border-border text-sm font-mono" />
            <div className="flex justify-between items-center">
              <button type="button" onClick={() => setStep("hasTx")} className="text-xs text-muted-foreground/70 hover:text-foreground">← Back</button>
              <button disabled={busy || transactionId.trim().length < 3}
                className="h-10 px-5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary disabled:opacity-50">
                {busy ? "Submitting…" : "Submit request"}
              </button>
            </div>
            <p className="text-[11px] text-foreground/45">
              If your ID matches the teacher's list you'll be enrolled instantly. Otherwise it stays pending and auto-approves the moment the teacher confirms it.
            </p>
          </form>
        )}

        {err && <div className="mt-3 text-xs text-red-400">{err}</div>}
        {statusMsg && <div className="mt-3 text-xs text-amber-200">{statusMsg}</div>}
      </div>
    </div>
  );
}


function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="font-display text-2xl font-semibold tabular-nums text-foreground">{value}</div>
      <div className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">{label}</div>
    </div>
  );
}

function ProgressRing({ percent }: { percent: number }) {
  const size = 56;
  const stroke = 5;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, percent));
  return (
    <svg width={size} height={size} className="shrink-0" role="img" aria-label={`${p}% complete`}>
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="color-mix(in oklab, var(--foreground) 12%, transparent)"
        strokeWidth={stroke}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--cyan)"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - p / 100)}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{ filter: "drop-shadow(0 0 6px color-mix(in oklab, var(--cyan) 55%, transparent))" }}
      />
      <text
        x="50%"
        y="52%"
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize="12"
        fontFamily="Sora, Inter, sans-serif"
        fontWeight={600}
        fill="var(--foreground)"
      >
        {p}%
      </text>
    </svg>
  );
}


function StreakBadge({ streak }: { streak: number }) {
  const on = streak > 0;
  return (
    <div
      className={`glass flex items-center gap-3 rounded-full px-4 py-2 ${
        on ? "text-foreground" : "text-muted-foreground"
      }`}
      style={
        on
          ? {
              background: "color-mix(in oklab, var(--state-overloaded) 12%, var(--glass-bg))",
              borderColor: "color-mix(in oklab, var(--state-overloaded) 40%, transparent)",
            }
          : undefined
      }
    >
      <span
        className="grid h-8 w-8 place-items-center rounded-full text-base"
        style={{
          background: on
            ? "color-mix(in oklab, var(--state-overloaded) 22%, transparent)"
            : "color-mix(in oklab, var(--foreground) 6%, transparent)",
        }}
      >
        🔥
      </span>
      <div className="leading-tight">
        <div className="font-display text-base font-semibold tabular-nums">{streak}</div>
        <div className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">day streak</div>
      </div>
    </div>
  );
}

function ReviewCard({ count }: { count: number }) {
  const hasWork = count > 0;
  return (
    <Link
      to="/learn/review"
      className="glass specular block rounded-2xl p-5 transition-transform hover:-translate-y-px"
      style={
        hasWork
          ? { borderColor: "color-mix(in oklab, var(--state-stressed) 40%, transparent)" }
          : undefined
      }
    >
      <div
        className="text-[10px] uppercase tracking-[0.22em]"
        style={{ color: hasWork ? "var(--state-stressed)" : "var(--muted-foreground)" }}
      >
        Review queue
      </div>
      <div className="mt-1 font-display text-xl font-semibold tracking-tight text-foreground">
        {hasWork ? `${count} segments to review` : "You're all caught up"}
      </div>
      <div className="mt-1 text-xs text-muted-foreground">
        {hasWork
          ? "Spaced repetition on the moments where you got stuck. Five minutes locks it in."
          : "New review items appear after each study session."}
      </div>
      {hasWork && (
        <div
          className="mt-3 inline-flex items-center gap-1 text-sm font-medium"
          style={{ color: "var(--state-stressed)" }}
        >
          Start review →
        </div>
      )}
    </Link>
  );
}

function RequestStatus({ status }: { status: string }) {
  const tone =
    status === "approved" ? "var(--state-focused)" :
    status === "pending" ? "var(--state-confused)" :
    "var(--destructive)";
  return (
    <span
      className="shrink-0 rounded-full border px-2.5 py-1 text-[10px] uppercase tracking-widest text-foreground"
      style={{
        borderColor: `color-mix(in oklab, ${tone} 45%, transparent)`,
        background: `color-mix(in oklab, ${tone} 14%, transparent)`,
      }}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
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
    <div className="px-3 py-1.5 rounded-full border border-primary/25 bg-primary/[0.05] text-sm flex items-center gap-2">
      <span>{b.emoji}</span>
      <span>{b.label}</span>
      {meta?.streak && <span className="text-xs text-muted-foreground/70">×{meta.streak}</span>}
      {meta?.minutes && <span className="text-xs text-muted-foreground/70">{meta.minutes}m</span>}
    </div>
  );
}
