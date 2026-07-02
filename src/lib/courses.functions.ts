import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

function slugify(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48) + "-" + Math.random().toString(36).slice(2, 7);
}

// Chunk text on paragraph boundaries, ~800 chars per chunk
function chunkText(text: string, target = 800): string[] {
  const paras = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const out: string[] = [];
  let buf = "";
  for (const p of paras) {
    if ((buf + "\n\n" + p).length > target && buf) {
      out.push(buf);
      buf = p;
    } else {
      buf = buf ? buf + "\n\n" + p : p;
    }
  }
  if (buf) out.push(buf);
  return out;
}

export const listMyCourses = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("courses")
      .select("id, title, slug, description, is_published, created_at")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const listPublishedCourses = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("courses")
      .select("id, title, slug, description, created_at, teacher_id, profiles:teacher_id(display_name)")
      .eq("is_published", true)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const createCourse = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { title: string; description?: string }) =>
    z.object({ title: z.string().trim().min(1).max(120), description: z.string().max(2000).optional() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: row, error } = await supabase
      .from("courses")
      .insert({ teacher_id: userId, title: data.title, description: data.description ?? null, slug: slugify(data.title) })
      .select("id, slug")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const publishCourse = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string; isPublished: boolean }) =>
    z.object({ courseId: z.string().uuid(), isPublished: z.boolean() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("courses")
      .update({ is_published: data.isPublished })
      .eq("id", data.courseId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getCourseForTeacher = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string }) => z.object({ courseId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const [{ data: course }, { data: lessons }] = await Promise.all([
      supabase.from("courses").select("id, title, description, slug, is_published").eq("id", data.courseId).single(),
      supabase.from("lessons").select("id, title, kind, order_index, source_url").eq("course_id", data.courseId).order("order_index"),
    ]);
    if (!course) throw new Error("Course not found");
    return { course, lessons: lessons ?? [] };
  });

export const addTextLesson = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string; title: string; body: string }) =>
    z.object({
      courseId: z.string().uuid(),
      title: z.string().trim().min(1).max(160),
      body: z.string().trim().min(20).max(200_000),
    }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: lesson, error: le } = await supabase
      .from("lessons")
      .insert({ course_id: data.courseId, title: data.title, kind: "text" })
      .select("id")
      .single();
    if (le) throw new Error(le.message);

    const chunks = chunkText(data.body);
    const segRows = chunks.map((text, i) => ({
      lesson_id: lesson.id,
      order_index: i,
      kind: "text_chunk" as const,
      text,
    }));
    if (segRows.length > 0) {
      const { error: se } = await supabase.from("segments").insert(segRows);
      if (se) throw new Error(se.message);
    }
    // Fire and forget embedding
    return { lessonId: lesson.id, segmentCount: chunks.length };
  });

export const addYoutubeLesson = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string; title: string; url: string; durationSec: number; transcript?: string }) =>
    z.object({
      courseId: z.string().uuid(),
      title: z.string().trim().min(1).max(160),
      url: z.string().url(),
      durationSec: z.number().int().min(30).max(60 * 60 * 6),
      transcript: z.string().max(200_000).optional(),
    }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: lesson, error: le } = await supabase
      .from("lessons")
      .insert({ course_id: data.courseId, title: data.title, kind: "video_youtube", source_url: data.url, transcript: data.transcript ?? null })
      .select("id")
      .single();
    if (le) throw new Error(le.message);

    // 15s windows
    const windows = Math.ceil(data.durationSec / 15);
    const rows = Array.from({ length: windows }, (_, i) => {
      const start = i * 15;
      const end = Math.min(data.durationSec, start + 15);
      const textSlice = data.transcript
        ? sliceTranscript(data.transcript, start, end, data.durationSec)
        : `Video window ${i + 1} (${fmt(start)}–${fmt(end)})`;
      return {
        lesson_id: lesson.id,
        order_index: i,
        kind: "video_window" as const,
        start_sec: start,
        end_sec: end,
        text: textSlice,
      };
    });
    if (rows.length > 0) {
      const { error: se } = await supabase.from("segments").insert(rows);
      if (se) throw new Error(se.message);
    }
    return { lessonId: lesson.id, segmentCount: rows.length };
  });

function fmt(n: number) {
  const m = Math.floor(n / 60);
  const s = n % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function sliceTranscript(t: string, start: number, end: number, total: number) {
  // Rough proportional slice for user-pasted transcripts without timestamps
  const from = Math.floor((start / total) * t.length);
  const to = Math.floor((end / total) * t.length);
  return t.slice(from, to).trim() || `[transcript segment ${start}s-${end}s]`;
}

// Student side
export const enrollInCourse = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string }) => z.object({ courseId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("enrollments")
      .insert({ student_id: context.userId, course_id: data.courseId });
    if (error && !/duplicate|already exists/i.test(error.message)) throw new Error(error.message);
    return { ok: true };
  });

export const listMyEnrollments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("enrollments")
      .select("course_id, created_at, courses:course_id(id, title, description, slug, teacher_id, profiles:teacher_id(display_name))")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const getLessonForStudent = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { lessonId: string }) => z.object({ lessonId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: lesson, error } = await supabase
      .from("lessons")
      .select("id, title, kind, source_url, course_id, courses:course_id(id, title)")
      .eq("id", data.lessonId)
      .single();
    if (error) throw new Error(error.message);
    const { data: segments } = await supabase
      .from("segments")
      .select("id, order_index, kind, text, page_number, start_sec, end_sec")
      .eq("lesson_id", data.lessonId)
      .order("order_index");
    return { lesson, segments: segments ?? [] };
  });
