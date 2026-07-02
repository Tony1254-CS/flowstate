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
    await context.supabase.from("study_sessions").update({ ended_at: new Date().toISOString() }).eq("id", data.sessionId);
    return { ok: true };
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
    }),
  ).max(120),
});

export const flushSamples = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => sampleSchema.parse(data))
  .handler(async ({ data, context }) => {
    if (data.batch.length === 0) return { inserted: 0 };
    const rows = data.batch.map((b) => ({ ...b, session_id: data.sessionId }));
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
