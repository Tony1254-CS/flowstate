import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const startStudySession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { lessonId: string }) => z.object({ lessonId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("study_sessions")
      .insert({ student_id: context.userId, lesson_id: data.lessonId })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { sessionId: row.id as string };
  });

export const endStudySession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { sessionId: string }) => z.object({ sessionId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await supabase.from("study_sessions").update({ ended_at: new Date().toISOString() }).eq("id", data.sessionId);

    // Session context
    const { data: sess } = await supabase.from("study_sessions")
      .select("id, lesson_id, started_at, ended_at").eq("id", data.sessionId).maybeSingle();
    if (!sess) return { ok: true };

    const { data: lesson } = await supabase.from("lessons")
      .select("id, course_id").eq("id", sess.lesson_id).maybeSingle();
    if (!lesson) return { ok: true };

    // Attention samples for this session
    const { data: samples } = await supabase.from("attention_samples")
      .select("segment_id, stable_state").eq("session_id", data.sessionId);
    const rows = samples ?? [];
    const total = rows.length;
    const focused = rows.filter((r: any) => r.stable_state === "focused").length;
    const focusRate = total > 0 ? focused / total : 0;
    const totalSeconds = total;

    const { data: allSegs } = await supabase.from("segments")
      .select("id").eq("lesson_id", sess.lesson_id);
    const segmentsTotal = (allSegs ?? []).length;
    const segmentsSeen = new Set(rows.map((r: any) => r.segment_id)).size;

    // Upsert lesson_progress (keep best)
    const { data: prev } = await supabase.from("lesson_progress")
      .select("segments_seen, focus_rate, total_seconds, completed_at")
      .eq("student_id", userId).eq("lesson_id", sess.lesson_id).maybeSingle();

    const bestSeen = Math.max(prev?.segments_seen ?? 0, segmentsSeen);
    const bestFocus = Math.max(prev?.focus_rate ?? 0, focusRate);
    const cumSeconds = (prev?.total_seconds ?? 0) + totalSeconds;
    const completedAt = bestSeen >= segmentsTotal && segmentsTotal > 0
      ? (prev?.completed_at ?? new Date().toISOString()) : null;

    await supabase.from("lesson_progress").upsert({
      student_id: userId, lesson_id: sess.lesson_id, course_id: lesson.course_id,
      segments_seen: bestSeen, segments_total: segmentsTotal,
      focus_rate: bestFocus, total_seconds: cumSeconds,
      completed_at: completedAt,
    }, { onConflict: "student_id,lesson_id" });

    // Seed review items for hard segments (confused+overloaded+stressed >= 30% of samples in that segment, min 3 samples)
    const perSeg: Record<string, { total: number; hard: number }> = {};
    for (const r of rows as any[]) {
      const k = r.segment_id as string;
      perSeg[k] ||= { total: 0, hard: 0 };
      perSeg[k].total++;
      if (r.stable_state === "confused" || r.stable_state === "overloaded" || r.stable_state === "stressed") perSeg[k].hard++;
    }
    const hardSegs = Object.entries(perSeg)
      .filter(([, v]) => v.total >= 3 && v.hard / v.total >= 0.3)
      .map(([id, v]) => ({ id, difficulty: v.hard / v.total }));

    if (hardSegs.length) {
      const reviewRows = hardSegs.map((h) => ({
        student_id: userId, segment_id: h.id, lesson_id: sess.lesson_id,
        course_id: lesson.course_id, difficulty: h.difficulty,
        interval_days: 1, due_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      }));
      await supabase.from("review_items").upsert(reviewRows, { onConflict: "student_id,segment_id" });
    }

    // Achievements
    const unlocks: Array<{ code: string; meta: any }> = [];
    const durMin = totalSeconds / 60;
    if (durMin >= 25) unlocks.push({ code: "deep_work_25", meta: { minutes: Math.round(durMin) } });
    if (durMin >= 60) unlocks.push({ code: "deep_work_60", meta: { minutes: Math.round(durMin) } });
    if (focusRate >= 0.8 && total >= 60) unlocks.push({ code: "laser_focus", meta: { focus: focusRate } });
    if (completedAt) unlocks.push({ code: "first_lesson_complete", meta: {} });

    // streak: consecutive days ending today with ≥5 active-study minutes
    const { data: recentSessions } = await supabase.from("study_sessions")
      .select("id, started_at").eq("student_id", userId)
      .gte("started_at", new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString())
      .order("started_at", { ascending: false });
    const recentSessionIds = (recentSessions ?? []).map((s: any) => s.id);
    const { data: recentSamples } = recentSessionIds.length
      ? await supabase.from("attention_samples").select("session_id").in("session_id", recentSessionIds)
      : { data: [] };
    const samplesBySession = new Map<string, number>();
    for (const sample of recentSamples ?? []) {
      samplesBySession.set(sample.session_id, (samplesBySession.get(sample.session_id) ?? 0) + 1);
    }
    const samplesByDay = new Map<string, number>();
    for (const s of recentSessions ?? []) {
      const day = new Date(s.started_at).toISOString().slice(0, 10);
      samplesByDay.set(day, (samplesByDay.get(day) ?? 0) + (samplesBySession.get(s.id) ?? 0));
    }
    const daySet = new Set(Array.from(samplesByDay.entries()).filter(([, samples]) => samples >= 300).map(([day]) => day));
    let streak = 0;
    for (let i = 0; i < 30; i++) {
      const d = new Date(Date.now() - i * 24 * 3600 * 1000).toISOString().slice(0, 10);
      if (daySet.has(d)) streak++;
      else if (i > 0) break;
    }
    if (streak >= 3) unlocks.push({ code: "streak_3", meta: { streak } });
    if (streak >= 7) unlocks.push({ code: "streak_7", meta: { streak } });
    if (streak >= 30) unlocks.push({ code: "streak_30", meta: { streak } });

    if (unlocks.length) {
      await supabase.from("achievements").upsert(
        unlocks.map((u) => ({ student_id: userId, code: u.code, meta: u.meta })),
        { onConflict: "student_id,code", ignoreDuplicates: true },
      );
    }

    return { ok: true, focusRate, segmentsSeen, segmentsTotal, durMin, streak };
  });

const sampleSchema = z.object({
  sessionId: z.string().uuid(),
  batch: z.array(
    z.object({
      segment_id: z.string().uuid(),
      second_index: z.number().int().min(0),
      stable_state: z.enum(["focused", "confused", "overloaded", "stressed"]),
      confidence: z.number().min(0).max(1),
      raw_scores: z.record(z.string(), z.number()).optional().nullable(),
      video_time_sec: z.number().int().min(0).nullable().optional(),
    }),
  ).max(240),
});

export const flushSamples = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => sampleSchema.parse(data))
  .handler(async ({ data, context }) => {
    if (data.batch.length === 0) return { inserted: 0 };
    const { data: sessionRow, error: sessionError } = await context.supabase
      .from("study_sessions")
      .select("id, lesson_id, student_id")
      .eq("id", data.sessionId)
      .eq("student_id", context.userId)
      .maybeSingle();
    if (sessionError) throw new Error(sessionError.message);
    if (!sessionRow) throw new Error("Study session not found.");

    const segmentIds = Array.from(new Set(data.batch.map((b) => b.segment_id)));
    const { data: validSegments, error: segmentError } = await context.supabase
      .from("segments")
      .select("id")
      .eq("lesson_id", sessionRow.lesson_id)
      .in("id", segmentIds);
    if (segmentError) throw new Error(segmentError.message);
    const validIds = new Set((validSegments ?? []).map((s: any) => s.id));
    const rows = data.batch
      .filter((b) => validIds.has(b.segment_id))
      .map((b) => ({ ...b, session_id: data.sessionId }));
    if (rows.length === 0) return { inserted: 0 };
    const { error } = await context.supabase.from("attention_samples").insert(rows);
    if (error) throw new Error(error.message);
    return { inserted: rows.length };
  });

export const logIntervention = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { sessionId: string; segmentId: string; triggerState: string; action: string; taken: boolean }) =>
    z.object({
      sessionId: z.string().uuid(),
      segmentId: z.string().uuid(),
      triggerState: z.string().max(40),
      action: z.string().max(40),
      taken: z.boolean(),
    }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("intervention_events").insert({
      session_id: data.sessionId,
      segment_id: data.segmentId,
      trigger_state: data.triggerState,
      action: data.action,
      taken: data.taken,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const logStateCorrection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { sessionId: string; segmentId?: string; reportedState: string; sensorState?: string }) =>
    z.object({
      sessionId: z.string().uuid(),
      segmentId: z.string().uuid().optional(),
      reportedState: z.string().max(40),
      sensorState: z.string().max(40).optional(),
    }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("state_corrections").insert({
      session_id: data.sessionId,
      segment_id: data.segmentId ?? null,
      reported_state: data.reportedState,
      sensor_state: data.sensorState ?? null,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
