import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { getSessionSummary } from "@/lib/learner.functions";

const BADGE_LABEL: Record<string, string> = {
  deep_work_25: "🧘 Deep Work 25",
  deep_work_60: "🏆 Deep Work 60",
  laser_focus: "🎯 Laser Focus",
  first_lesson_complete: "🎓 First Lesson",
  streak_3: "🔥 3-Day Streak",
  streak_7: "🔥 7-Day Streak",
  streak_30: "🔥 30-Day Streak",
};

export function SessionSummaryModal({ sessionId, onClose }: { sessionId: string; onClose: () => void }) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Small delay to let endStudySession side-effects settle
    const t = setTimeout(() => {
      getSessionSummary({ data: { sessionId } })
        .then((r) => { if (!cancelled) setData(r); })
        .catch((e) => { if (!cancelled) setErr(e.message); });
    }, 400);
    return () => { cancelled = true; clearTimeout(t); };
  }, [sessionId]);

  return (
    <div className="fixed inset-0 z-50 bg-foreground/70 backdrop-blur-sm grid place-items-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-gradient-to-b from-[#0e1520] to-[#0a0d13] p-6 shadow-2xl">
        {err && <div className="text-red-400 text-sm">{err}</div>}
        {!data && !err && <div className="text-muted-foreground text-sm py-8 text-center">Analyzing your session…</div>}
        {data && (
          <>
            <div className="text-[10px] uppercase tracking-widest text-cyan-300/70">Session complete</div>
            <h2 className="text-2xl font-semibold mt-1">
              {data.durMin > 0 ? `Great ${data.durMin}-min session` : "Session recorded"}
            </h2>

            <div className="mt-5 grid grid-cols-3 gap-3 text-center">
              <div>
                <div className="text-xl font-semibold">{Math.round(data.focusRate * 100)}%</div>
                <div className="text-[10px] uppercase tracking-widest text-muted-foreground/60">Focus</div>
              </div>
              <div>
                <div className="text-xl font-semibold">{data.segmentsSeen}/{data.segmentsTotal}</div>
                <div className="text-[10px] uppercase tracking-widest text-muted-foreground/60">Coverage</div>
              </div>
              <div>
                <div className="text-xl font-semibold">{data.durMin}m</div>
                <div className="text-[10px] uppercase tracking-widest text-muted-foreground/60">Time</div>
              </div>
            </div>

            <div className="mt-4 h-2 rounded-full bg-foreground/10 overflow-hidden">
              <div className="h-full bg-gradient-to-r from-cyan-400 to-emerald-300"
                style={{ width: `${Math.round(data.focusRate * 100)}%` }} />
            </div>

            {data.completed && (
              <div className="mt-4 rounded-lg border border-emerald-300/30 bg-emerald-300/10 p-3 text-sm text-emerald-100">
                ✓ Lesson complete
              </div>
            )}

            {data.hardestSegment && (
              <div className="mt-4 rounded-lg border border-fuchsia-300/25 bg-fuchsia-500/[0.06] p-3">
                <div className="text-[10px] uppercase tracking-widest text-fuchsia-300/80">You got stuck on</div>
                <div className="mt-1 text-sm text-foreground/85 line-clamp-3">
                  {data.hardestSegment.text?.slice(0, 200) ?? `Segment ${data.hardestSegment.page_number ?? ""}`}
                </div>
              </div>
            )}

            {data.unlockedAchievements?.length > 0 && (
              <div className="mt-4">
                <div className="text-[10px] uppercase tracking-widest text-muted-foreground/60 mb-2">Unlocked</div>
                <div className="flex flex-wrap gap-1.5">
                  {data.unlockedAchievements.map((a: any) => (
                    <span key={a.code} className="text-xs px-2 py-1 rounded-full border border-cyan-300/30 bg-cyan-300/10">
                      {BADGE_LABEL[a.code] ?? a.code}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-6 flex gap-2">
              <button onClick={onClose}
                className="flex-1 h-10 rounded-lg bg-foreground/10 hover:bg-foreground/10 text-sm">Close</button>
              <Link to="/learn/review" onClick={onClose}
                className="flex-1 h-10 rounded-lg bg-cyan-400 text-primary-foreground text-sm font-semibold grid place-items-center">
                Review pack →
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
