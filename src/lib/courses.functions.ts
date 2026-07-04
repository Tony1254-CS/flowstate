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

const JOIN_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function genJoinCode() {
  let out = "";
  for (let i = 0; i < 6; i++) out += JOIN_ALPHABET[Math.floor(Math.random() * JOIN_ALPHABET.length)];
  return out;
}

function chunkText(text: string, target = 800): string[] {
  const paras = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const out: string[] = [];
  let buf = "";
  for (const p of paras) {
    if ((buf + "\n\n" + p).length > target && buf) { out.push(buf); buf = p; }
    else buf = buf ? buf + "\n\n" + p : p;
  }
  if (buf) out.push(buf);
  return out;
}

function normalizeTransactionId(value: string) {
  return value.trim().toUpperCase().replace(/\s+/g, "");
}

function cleanSearch(value: string) {
  return value.trim().replace(/[%,()]/g, "").slice(0, 80);
}

async function assertOwnsCourse(supabase: any, userId: string, courseId: string) {
  const { data, error } = await supabase
    .from("courses")
    .select("id, teacher_id")
    .eq("id", courseId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data || data.teacher_id !== userId) throw new Error("Not your classroom");
}

// ==================== Teacher: classroom CRUD ====================

export const listMyCourses = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("courses")
      .select("id, title, slug, description, is_published, join_code, subject, level, cover_url, created_at")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const listPublishedCourses = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("courses")
      .select("id, title, slug, description, subject, level, cover_url, created_at, teacher_id")
      .eq("is_published", true)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as any[];
    const teacherIds = Array.from(new Set(rows.map((r) => r.teacher_id).filter(Boolean)));
    let nameById: Record<string, string | null> = {};
    if (teacherIds.length) {
      const { data: profs } = await context.supabase
        .from("profiles").select("user_id, display_name").in("user_id", teacherIds);
      nameById = Object.fromEntries((profs ?? []).map((p: any) => [p.user_id, p.display_name]));
    }
    return rows.map((r) => ({ ...r, profiles: { display_name: nameById[r.teacher_id] ?? null } }));
  });

export const createCourse = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { title: string; description?: string; subject?: string; level?: string }) =>
    z.object({
      title: z.string().trim().min(1).max(120),
      description: z.string().max(2000).optional(),
      subject: z.string().max(80).optional(),
      level: z.string().max(40).optional(),
    }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // Try up to 5 times to avoid rare join_code collisions
    for (let attempt = 0; attempt < 5; attempt++) {
      const { data: row, error } = await supabase
        .from("courses")
        .insert({
          teacher_id: userId,
          title: data.title,
          description: data.description ?? null,
          slug: slugify(data.title),
          subject: data.subject ?? null,
          level: data.level ?? null,
          join_code: genJoinCode(),
        })
        .select("id, slug, join_code")
        .single();
      if (!error) return row;
      if (!/join_code/i.test(error.message)) throw new Error(error.message);
    }
    throw new Error("Could not generate a unique join code — please try again.");
  });

export const publishCourse = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string; isPublished: boolean }) =>
    z.object({ courseId: z.string().uuid(), isPublished: z.boolean() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("courses").update({ is_published: data.isPublished }).eq("id", data.courseId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const updateCourse = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string; title?: string; description?: string; subject?: string; level?: string }) =>
    z.object({
      courseId: z.string().uuid(),
      title: z.string().trim().min(1).max(120).optional(),
      description: z.string().max(2000).optional(),
      subject: z.string().max(80).optional(),
      level: z.string().max(40).optional(),
    }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const patch: {
      title?: string; description?: string | null; subject?: string | null; level?: string | null;
    } = {};
    if (data.title !== undefined) patch.title = data.title;
    if (data.description !== undefined) patch.description = data.description;
    if (data.subject !== undefined) patch.subject = data.subject;
    if (data.level !== undefined) patch.level = data.level;
    const { error } = await context.supabase.from("courses").update(patch).eq("id", data.courseId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const regenerateJoinCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string }) => z.object({ courseId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = genJoinCode();
      const { error } = await context.supabase
        .from("courses").update({ join_code: code }).eq("id", data.courseId);
      if (!error) return { joinCode: code };
      if (!/join_code/i.test(error.message)) throw new Error(error.message);
    }
    throw new Error("Try again");
  });

export const getCourseForTeacher = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string }) => z.object({ courseId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const [{ data: course }, { data: lessons }] = await Promise.all([
      supabase.from("courses")
        .select("id, title, description, slug, is_published, join_code, subject, level, cover_url")
        .eq("id", data.courseId).single(),
      supabase.from("lessons")
        .select("id, title, kind, order_index, source_url, source_storage_path")
        .eq("course_id", data.courseId).order("order_index"),
    ]);
    if (!course) throw new Error("Course not found");
    return { course, lessons: lessons ?? [] };
  });

// ==================== Teacher: lessons ====================

async function nextOrderIndex(supabase: any, courseId: string): Promise<number> {
  const { data } = await supabase
    .from("lessons").select("order_index").eq("course_id", courseId)
    .order("order_index", { ascending: false }).limit(1).maybeSingle();
  return (data?.order_index ?? -1) + 1;
}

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
    const order_index = await nextOrderIndex(supabase, data.courseId);
    const { data: lesson, error: le } = await supabase
      .from("lessons").insert({ course_id: data.courseId, title: data.title, kind: "text", order_index })
      .select("id").single();
    if (le) throw new Error(le.message);

    const chunks = chunkText(data.body);
    const rows = chunks.map((text, i) => ({
      lesson_id: lesson.id, order_index: i, kind: "text_chunk" as const, text,
    }));
    if (rows.length) {
      const { error: se } = await supabase.from("segments").insert(rows);
      if (se) throw new Error(se.message);
    }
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
    const order_index = await nextOrderIndex(supabase, data.courseId);
    const { data: lesson, error: le } = await supabase
      .from("lessons").insert({
        course_id: data.courseId, title: data.title, kind: "video_youtube",
        source_url: data.url, transcript: data.transcript ?? null, order_index,
      }).select("id").single();
    if (le) throw new Error(le.message);
    const rows = makeWindows(lesson.id, data.durationSec, data.transcript);
    if (rows.length) {
      const { error: se } = await supabase.from("segments").insert(rows);
      if (se) throw new Error(se.message);
    }
    return { lessonId: lesson.id, segmentCount: rows.length };
  });

export const addUploadedVideoLesson = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string; title: string; storagePath: string; durationSec: number; transcript?: string }) =>
    z.object({
      courseId: z.string().uuid(),
      title: z.string().trim().min(1).max(160),
      storagePath: z.string().min(1).max(500),
      durationSec: z.number().int().min(3).max(60 * 60 * 6),
      transcript: z.string().max(200_000).optional(),
    }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const order_index = await nextOrderIndex(supabase, data.courseId);
    const { data: lesson, error: le } = await supabase
      .from("lessons").insert({
        course_id: data.courseId, title: data.title, kind: "video_upload",
        source_storage_path: data.storagePath, transcript: data.transcript ?? null, order_index,
      }).select("id").single();
    if (le) throw new Error(le.message);
    const rows = makeWindows(lesson.id, data.durationSec, data.transcript);
    if (rows.length) {
      const { error: se } = await supabase.from("segments").insert(rows);
      if (se) throw new Error(se.message);
    }
    return { lessonId: lesson.id, segmentCount: rows.length };
  });

export const addPdfLesson = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string; title: string; storagePath: string; pages: { page: number; text: string }[] }) =>
    z.object({
      courseId: z.string().uuid(),
      title: z.string().trim().min(1).max(160),
      storagePath: z.string().min(1).max(500),
      pages: z.array(z.object({ page: z.number().int().min(1), text: z.string().max(20_000) })).min(1).max(500),
    }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const order_index = await nextOrderIndex(supabase, data.courseId);
    const { data: lesson, error: le } = await supabase
      .from("lessons").insert({
        course_id: data.courseId, title: data.title, kind: "pdf",
        source_storage_path: data.storagePath, order_index,
      }).select("id").single();
    if (le) throw new Error(le.message);
    const rows = data.pages.map((p, i) => ({
      lesson_id: lesson.id,
      order_index: i,
      kind: "pdf_page" as const,
      page_number: p.page,
      text: p.text || `Page ${p.page}`,
    }));
    const { error: se } = await supabase.from("segments").insert(rows);
    if (se) throw new Error(se.message);
    return { lessonId: lesson.id, segmentCount: rows.length };
  });

export const addImageGalleryLesson = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string; title: string; folderPath: string; images: { storagePath: string; caption: string }[] }) =>
    z.object({
      courseId: z.string().uuid(),
      title: z.string().trim().min(1).max(160),
      folderPath: z.string().min(1).max(500),
      images: z.array(z.object({
        storagePath: z.string().min(1).max(500),
        caption: z.string().max(2000),
      })).min(1).max(100),
    }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const order_index = await nextOrderIndex(supabase, data.courseId);
    const { data: lesson, error: le } = await supabase
      .from("lessons").insert({
        course_id: data.courseId, title: data.title, kind: "image_gallery",
        source_storage_path: data.folderPath, order_index,
      }).select("id").single();
    if (le) throw new Error(le.message);
    const rows = data.images.map((img, i) => ({
      lesson_id: lesson.id,
      order_index: i,
      kind: "image" as const,
      thumbnail_url: img.storagePath, // storage path, resolved to signed URL client-side
      text: img.caption || `Image ${i + 1}`,
    }));
    const { error: se } = await supabase.from("segments").insert(rows);
    if (se) throw new Error(se.message);
    return { lessonId: lesson.id, segmentCount: rows.length };
  });

export const deleteLesson = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { lessonId: string }) => z.object({ lessonId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("lessons").delete().eq("id", data.lessonId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

function makeWindows(lessonId: string, durationSec: number, transcript?: string) {
  const windows = Math.max(1, Math.ceil(durationSec / 15));
  return Array.from({ length: windows }, (_, i) => {
    const start = i * 15;
    const end = Math.min(durationSec, start + 15);
    const textSlice = transcript
      ? sliceTranscript(transcript, start, end, durationSec)
      : `Video window ${i + 1} (${fmt(start)}–${fmt(end)})`;
    return {
      lesson_id: lessonId,
      order_index: i,
      kind: "video_window" as const,
      start_sec: start,
      end_sec: end,
      text: textSlice,
    };
  });
}

function fmt(n: number) {
  const m = Math.floor(n / 60);
  const s = n % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function sliceTranscript(t: string, start: number, end: number, total: number) {
  const from = Math.floor((start / total) * t.length);
  const to = Math.floor((end / total) * t.length);
  return t.slice(from, to).trim() || `[transcript segment ${start}s-${end}s]`;
}

// ==================== Teacher: students in classroom ====================

export const listClassroomStudents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string }) => z.object({ courseId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: enrolls, error } = await supabase
      .from("enrollments")
      .select("student_id, created_at")
      .eq("course_id", data.courseId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);

    const studentIds = (enrolls ?? []).map((e: any) => e.student_id);
    const [{ data: profiles }, { data: progress }] = await Promise.all([
      studentIds.length
        ? supabase.from("profiles").select("user_id, display_name, avatar_url").in("user_id", studentIds)
        : Promise.resolve({ data: [] }),
      studentIds.length
        ? supabase.from("lesson_progress")
            .select("student_id, focus_rate, total_seconds, completed_at, updated_at")
            .eq("course_id", data.courseId)
            .in("student_id", studentIds)
        : Promise.resolve({ data: [] }),
    ]);

    const profileById = Object.fromEntries((profiles ?? []).map((p: any) => [p.user_id, p]));
    const progressByStudent = new Map<string, any[]>();
    for (const p of progress ?? []) {
      const rows = progressByStudent.get(p.student_id) ?? [];
      rows.push(p);
      progressByStudent.set(p.student_id, rows);
    }

    return (enrolls ?? []).map((e: any) => ({
      studentId: e.student_id,
      joinedAt: e.created_at,
      displayName: profileById[e.student_id]?.display_name ?? "Student",
      avatarUrl: profileById[e.student_id]?.avatar_url ?? null,
      avgFocus: average((progressByStudent.get(e.student_id) ?? []).map((p: any) => p.focus_rate)),
      totalMinutes: Math.round((progressByStudent.get(e.student_id) ?? []).reduce((sum: number, p: any) => sum + (p.total_seconds || 0), 0) / 60),
      completedLessons: (progressByStudent.get(e.student_id) ?? []).filter((p: any) => p.completed_at).length,
      lastActive: (progressByStudent.get(e.student_id) ?? [])
        .map((p: any) => p.updated_at)
        .sort()
        .reverse()[0] ?? null,
    }));
  });

function average(values: Array<number | null | undefined>) {
  const nums = values.filter((v): v is number => typeof v === "number");
  return nums.length ? nums.reduce((sum, v) => sum + v, 0) / nums.length : null;
}

export const removeStudent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string; studentId: string }) =>
    z.object({ courseId: z.string().uuid(), studentId: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("enrollments").delete()
      .eq("course_id", data.courseId).eq("student_id", data.studentId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ==================== Signed media URL (teacher-owned OR enrolled student) ====================

export const getMediaSignedUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { storagePath: string; expiresIn?: number }) =>
    z.object({ storagePath: z.string().min(1).max(500), expiresIn: z.number().int().min(60).max(60 * 60 * 4).optional() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: signed, error } = await context.supabase
      .storage.from("lesson-media").createSignedUrl(data.storagePath, data.expiresIn ?? 60 * 60);
    if (error) throw new Error(error.message);
    return { url: signed.signedUrl };
  });

// ==================== Student side ====================

export const joinByCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { code: string }) =>
    z.object({ code: z.string().trim().min(4).max(12) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const code = data.code.toUpperCase().replace(/\s+/g, "");
    const { data: course, error: ce } = await context.supabase
      .from("courses").select("id, title").eq("join_code", code).maybeSingle();
    if (ce) throw new Error(ce.message);
    if (!course) throw new Error("No classroom found with that code.");
    const { error } = await context.supabase
      .from("enrollments")
      .insert({ student_id: context.userId, course_id: course.id });
    if (error && !/duplicate|already exists/i.test(error.message)) throw new Error(error.message);
    return { courseId: course.id, title: course.title };
  });

export const enrollInCourse = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string }) => z.object({ courseId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("enrollments").insert({ student_id: context.userId, course_id: data.courseId });
    if (error && !/duplicate|already exists/i.test(error.message)) throw new Error(error.message);
    return { ok: true };
  });

export const listMyEnrollments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("enrollments")
      .select("course_id, created_at, courses:course_id(id, title, description, slug, subject, level, cover_url, teacher_id)")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as any[];
    const teacherIds = Array.from(
      new Set(rows.map((r) => r.courses?.teacher_id).filter(Boolean)),
    );
    let nameById: Record<string, string | null> = {};
    if (teacherIds.length) {
      const { data: profs } = await context.supabase
        .from("profiles")
        .select("user_id, display_name")
        .in("user_id", teacherIds);
      nameById = Object.fromEntries((profs ?? []).map((p: any) => [p.user_id, p.display_name]));
    }
    return rows.map((r) => ({
      ...r,
      courses: r.courses
        ? { ...r.courses, profiles: { display_name: nameById[r.courses.teacher_id] ?? null } }
        : null,
    }));
  });

export const getLessonForStudent = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { lessonId: string }) => z.object({ lessonId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: lesson, error } = await supabase
      .from("lessons")
      .select("id, title, kind, source_url, source_storage_path, course_id, courses:course_id(id, title)")
      .eq("id", data.lessonId).single();
    if (error) throw new Error(error.message);
    const { data: segments } = await supabase
      .from("segments")
      .select("id, order_index, kind, text, page_number, start_sec, end_sec, thumbnail_url")
      .eq("lesson_id", data.lessonId).order("order_index");
    return { lesson, segments: segments ?? [] };
  });
