import { supabase } from "@/integrations/supabase/client";

export type ReviewItem = {
  id: string;
  difficulty: number;
  segment: {
    id: string;
    text: string | null;
    page_number: number | null;
    start_sec: number | null;
    order_index: number;
  } | null;
  lesson: { id: string; title: string; course_id: string } | null;
};

export async function getReviewPackFromClient(limit = 8): Promise<{ items: ReviewItem[] }> {
  const { data: auth } = await supabase.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) throw new Error("Please sign in again.");

  const { data: items, error } = await supabase
    .from("review_items")
    .select("id, segment_id, lesson_id, course_id, difficulty, due_at")
    .eq("student_id", uid)
    .eq("archived", false)
    .lte("due_at", new Date().toISOString())
    .order("difficulty", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);

  const rows = items ?? [];
  if (rows.length === 0) return { items: [] };

  const segIds = rows.map((r) => r.segment_id);
  const lessonIds = Array.from(new Set(rows.map((r) => r.lesson_id)));

  const [{ data: segs, error: segErr }, { data: lessons, error: lessonErr }] = await Promise.all([
    supabase
      .from("segments")
      .select("id, text, page_number, start_sec, order_index")
      .in("id", segIds),
    supabase.from("lessons").select("id, title, course_id").in("id", lessonIds),
  ]);
  if (segErr) throw new Error(segErr.message);
  if (lessonErr) throw new Error(lessonErr.message);

  const segById = Object.fromEntries((segs ?? []).map((s) => [s.id, s]));
  const lessById = Object.fromEntries((lessons ?? []).map((l) => [l.id, l]));

  return {
    items: rows.map((r) => ({
      id: r.id,
      difficulty: r.difficulty,
      segment: segById[r.segment_id] ?? null,
      lesson: lessById[r.lesson_id] ?? null,
    })),
  };
}

export async function markReviewedFromClient(reviewItemId: string, gotIt: boolean) {
  const { data: auth } = await supabase.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) throw new Error("Please sign in again.");

  const { data: item, error: fetchErr } = await supabase
    .from("review_items")
    .select("interval_days, streak")
    .eq("id", reviewItemId)
    .eq("student_id", uid)
    .maybeSingle();
  if (fetchErr) throw new Error(fetchErr.message);
  if (!item) throw new Error("Not found");

  let newInterval = item.interval_days;
  let newStreak = item.streak;
  let archived = false;
  if (gotIt) {
    newStreak = item.streak + 1;
    newInterval = Math.min(60, Math.max(1, Math.round(item.interval_days * 2.2)));
    if (newStreak >= 3) archived = true;
  } else {
    newStreak = 0;
    newInterval = 1;
  }
  const dueAt = new Date(Date.now() + newInterval * 24 * 3600 * 1000).toISOString();

  const { error: updErr } = await supabase
    .from("review_items")
    .update({
      interval_days: newInterval,
      streak: newStreak,
      archived,
      due_at: dueAt,
      last_reviewed_at: new Date().toISOString(),
    })
    .eq("id", reviewItemId)
    .eq("student_id", uid);
  if (updErr) throw new Error(updErr.message);

  return { ok: true, archived };
}
