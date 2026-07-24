import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { getReviewPackFromClient, markReviewedFromClient, type ReviewItem } from "@/lib/client-review";
import { tutorReply } from "@/lib/tutor.functions";

export const Route = createFileRoute("/_authenticated/learn/review")({
  component: ReviewPage,
});

function ReviewPage() {
  const [items, setItems] = useState<ReviewItem[] | null>(null);
  const [idx, setIdx] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [hintBusy, setHintBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    setErr(null);
    setItems(null);
    setIdx(0);
    setDone(0);
    setHint(null);

    const timeout = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new Error("Taking too long to load. Check your connection and retry."));
      }, 10000);
    });

    Promise.race([getReviewPackFromClient(8), timeout])
      .then((r) => { if (!cancelled) setItems(r.items); })
      .catch((e) => { if (!cancelled) setErr(e?.message ?? String(e)); })
      .finally(() => { if (timeoutId) clearTimeout(timeoutId); });

    return () => {
      cancelled = true;
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [reloadTick]);

  if (err) return (
    <div className="max-w-2xl mx-auto p-8 text-center">
      <div className="text-red-400 mb-4">{err}</div>
      <div className="flex justify-center gap-3">
        <button onClick={() => setReloadTick((t) => t + 1)} className="px-4 py-2 rounded-lg bg-cyan-400 text-primary-foreground font-semibold">Retry</button>
        <Link to="/learn" className="px-4 py-2 rounded-lg border border-border hover:bg-foreground/5">Back to dashboard</Link>
      </div>
    </div>
  );
  if (!items) return <div className="max-w-2xl mx-auto p-8 text-muted-foreground">Loading review pack…</div>;
  if (items.length === 0) {
    return (
      <div className="max-w-2xl mx-auto p-10 text-center">
        <div className="text-5xl">🎉</div>
        <h1 className="text-2xl font-semibold mt-3">Nothing to review — you're all caught up!</h1>
        <p className="text-muted-foreground mt-2">New review items appear when the sensor catches you struggling.</p>
        <Link to="/learn" className="inline-block mt-6 px-5 py-2.5 rounded-lg bg-cyan-400 text-primary-foreground font-semibold">Back to dashboard</Link>
      </div>
    );
  }

  const cur = items[idx];
  if (!cur) {
    return (
      <div className="max-w-2xl mx-auto p-10 text-center">
        <div className="text-5xl">✨</div>
        <h1 className="text-2xl font-semibold mt-3">Review complete</h1>
        <p className="text-muted-foreground mt-2">{done} segment{done === 1 ? "" : "s"} reviewed. Come back tomorrow.</p>
        <Link to="/learn" className="inline-block mt-6 px-5 py-2.5 rounded-lg bg-cyan-400 text-primary-foreground font-semibold">Back to dashboard</Link>
      </div>
    );
  }

  async function requestHint() {
    if (!cur?.lesson?.course_id || !cur.segment?.id) return;
    setHintBusy(true); setHint(null);
    try {
      const r = await tutorReply({ data: {
        courseId: cur.lesson.course_id,
        segmentId: cur.segment.id,
        liveState: "confused",
        history: [{ role: "user", content: `Give me a two-sentence intuition for this: "${(cur.segment.text ?? "").slice(0, 400)}"` }],
      }});
      setHint(r.content);
    } catch (e: any) { setHint(`(couldn't fetch hint: ${e?.message ?? e})`); }
    finally { setHintBusy(false); }
  }

  async function mark(gotIt: boolean) {
    if (!cur) return;
    try { await markReviewedFromClient(cur.id, gotIt); } catch { /* noop */ }
    setDone((d) => d + 1); setHint(null); setIdx((i) => i + 1);
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <Link to="/learn" className="text-sm text-muted-foreground/70 hover:text-foreground">← Dashboard</Link>
      <div className="mt-2 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Review pack</h1>
        <div className="text-xs text-muted-foreground/70">{idx + 1} / {items.length}</div>
      </div>
      <div className="mt-4 h-1 rounded-full bg-foreground/10 overflow-hidden">
        <div className="h-full bg-fuchsia-400" style={{ width: `${(idx / items.length) * 100}%` }} />
      </div>

      <div className="mt-6 rounded-2xl border border-border bg-foreground/5 p-6">
        <div className="text-[10px] uppercase tracking-widest text-muted-foreground/60">From: {cur.lesson?.title}</div>
        <div className="mt-3 whitespace-pre-wrap text-foreground/90 leading-relaxed">{cur.segment?.text}</div>

        {hint && (
          <div className="mt-4 rounded-lg border border-cyan-300/25 bg-cyan-300/5 p-3 text-sm text-cyan-50 whitespace-pre-wrap">
            {hint}
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button onClick={requestHint} disabled={hintBusy}
          className="px-4 py-2 rounded-lg bg-foreground/10 hover:bg-foreground/10 text-sm disabled:opacity-50">
          {hintBusy ? "Thinking…" : "🪄 AI hint"}
        </button>
        <div className="flex-1" />
        <button onClick={() => mark(false)}
          className="px-4 py-2 rounded-lg border border-border hover:bg-foreground/5 text-sm">Still fuzzy</button>
        <button onClick={() => mark(true)}
          className="px-5 py-2 rounded-lg bg-emerald-400 text-primary-foreground font-semibold hover:bg-emerald-300 text-sm">Got it ✓</button>
      </div>
    </div>
  );
}
