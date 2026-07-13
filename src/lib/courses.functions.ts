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
      .select("id, title, slug, description, is_published, subject, level, cover_url, created_at")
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
      const code = genJoinCode();
      const { data: row, error } = await supabase
        .from("courses")
        .insert({
          teacher_id: userId,
          title: data.title,
          description: data.description ?? null,
          slug: slugify(data.title),
          subject: data.subject ?? null,
          level: data.level ?? null,
          join_code: code,
        })
        .select("id, slug")
        .single();
      if (!error) {
        let resolved = row as { id?: string; slug?: string } | null;
        if (!resolved?.id) {
          // RLS/returning edge case — fetch the row we just inserted via admin.
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: fetched } = await (supabaseAdmin as any)
            .from("courses")
            .select("id, slug")
            .eq("teacher_id", userId)
            .eq("join_code", code)
            .maybeSingle();
          resolved = fetched ?? null;
        }
        if (!resolved?.id) throw new Error("Classroom created but could not be loaded — refresh and try again.");
        return { id: resolved.id, slug: resolved.slug, join_code: code };
      }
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
    const { supabase, userId } = context;
    const [{ data: course }, { data: lessons }] = await Promise.all([
      supabase.from("courses")
        .select("id, title, description, slug, is_published, subject, level, cover_url, teacher_id")
        .eq("id", data.courseId).single(),
      supabase.from("lessons")
        .select("id, title, kind, order_index, source_url, source_storage_path")
        .eq("course_id", data.courseId).order("order_index"),
    ]);
    if (!course) throw new Error("Course not found");
    let joinCode: string | null = null;
    if (course.teacher_id === userId) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: jc } = await supabaseAdmin
        .from("courses").select("join_code").eq("id", data.courseId).single();
      joinCode = jc?.join_code ?? null;
    }
    return { course: { ...course, join_code: joinCode }, lessons: lessons ?? [] };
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
    throw new Error("Classrooms now require a transaction-verified access request. Search for the classroom and submit your transaction ID.");
  });

export const enrollInCourse = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string }) => z.object({ courseId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    throw new Error("Classroom access requires a teacher-approved transaction ID request.");
  });

export const searchClassrooms = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { query: string }) =>
    z.object({ query: z.string().trim().min(2).max(80) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const q = cleanSearch(data.query);
    if (q.length < 2) return [];
    const pattern = `%${q}%`;
    const { data: rows, error } = await context.supabase
      .from("classroom_search" as any)
      .select("id, title, description, subject, level, teacher_name, cover_url, created_at")
      .or(`title.ilike.${pattern},subject.ilike.${pattern},level.ilike.${pattern},teacher_name.ilike.${pattern}`)
      .order("created_at", { ascending: false })
      .limit(12);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const submitEnrollmentRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string; transactionId: string }) =>
    z.object({
      courseId: z.string().uuid(),
      transactionId: z.string().trim().min(3).max(160),
    }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const normalized = normalizeTransactionId(data.transactionId);
    const tx = data.transactionId.trim();

    const { data: course, error: courseError } = await supabase
      .from("courses")
      .select("id, title, is_published")
      .eq("id", data.courseId)
      .maybeSingle();
    if (courseError) throw new Error(courseError.message);
    if (!course || !course.is_published) throw new Error("Classroom not available for requests.");

    const { data: existingEnrollment } = await supabase
      .from("enrollments")
      .select("id")
      .eq("student_id", userId)
      .eq("course_id", data.courseId)
      .maybeSingle();
    if (existingEnrollment) return { status: "approved", courseId: data.courseId, title: course.title, message: "You are already in this classroom." };

    const { data: ownRequest } = await supabase
      .from("enrollment_requests" as any)
      .select("id, status")
      .eq("course_id", data.courseId)
      .eq("student_id", userId)
      .maybeSingle();

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const requestPatch = {
      course_id: data.courseId,
      student_id: userId,
      transaction_id: tx,
      normalized_transaction_id: normalized,
      status: "pending",
      matched_transaction_id: null,
      reviewed_at: null,
    };
    let requestId = (ownRequest as any)?.id as string | undefined;
    if (requestId) {
      const { error } = await (supabaseAdmin as any)
        .from("enrollment_requests")
        .update(requestPatch)
        .eq("id", requestId)
        .eq("student_id", userId);
      if (error) throw new Error(error.message);
    } else {
      const { data: created, error } = await supabase
        .from("enrollment_requests" as any)
        .insert(requestPatch)
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      requestId = (created as any).id;
    }
    if (!requestId) throw new Error("Could not create enrollment request.");

    const { data: matches, error: matchError } = await (supabaseAdmin as any)
      .from("course_transaction_ids")
      .select("id, used_by")
      .eq("course_id", data.courseId)
      .eq("normalized_transaction_id", normalized)
      .limit(1);
    if (matchError) throw new Error(matchError.message);
    const match = matches?.[0] as { id: string; used_by: string | null } | undefined;

    if (!match) {
      await (supabaseAdmin as any)
        .from("enrollment_requests")
        .update({ status: "rejected", reviewed_at: new Date().toISOString() })
        .eq("id", requestId);
      return { status: "rejected", courseId: data.courseId, title: course.title, message: "That transaction ID does not match this classroom yet." };
    }

    if (match.used_by && match.used_by !== userId) {
      await (supabaseAdmin as any)
        .from("enrollment_requests")
        .update({ status: "already_used", matched_transaction_id: match.id, reviewed_at: new Date().toISOString() })
        .eq("id", requestId);
      return { status: "already_used", courseId: data.courseId, title: course.title, message: "That transaction ID has already been used." };
    }

    const now = new Date().toISOString();
    await (supabaseAdmin as any)
      .from("course_transaction_ids")
      .update({ used_by: userId, used_at: now })
      .eq("id", match.id);
    const { error: enrollError } = await supabaseAdmin
      .from("enrollments")
      .upsert({ student_id: userId, course_id: data.courseId }, { onConflict: "student_id,course_id", ignoreDuplicates: true });
    if (enrollError) throw new Error(enrollError.message);
    await (supabaseAdmin as any)
      .from("enrollment_requests")
      .update({ status: "approved", matched_transaction_id: match.id, reviewed_at: now })
      .eq("id", requestId);

    return { status: "approved", courseId: data.courseId, title: course.title, message: `Joined ${course.title}.` };
  });

export const listCourseAccess = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string }) => z.object({ courseId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertOwnsCourse(supabase, userId, data.courseId);
    const [{ data: ids, error: idsError }, { data: requests, error: reqError }] = await Promise.all([
      supabase
        .from("course_transaction_ids" as any)
        .select("id, transaction_id, used_by, used_at, created_at")
        .eq("course_id", data.courseId)
        .order("created_at", { ascending: false }),
      supabase
        .from("enrollment_requests" as any)
        .select("id, student_id, transaction_id, status, reviewed_at, created_at")
        .eq("course_id", data.courseId)
        .order("created_at", { ascending: false }),
    ]);
    if (idsError) throw new Error(idsError.message);
    if (reqError) throw new Error(reqError.message);

    const studentIds = Array.from(new Set([
      ...((requests ?? []) as any[]).map((r) => r.student_id),
      ...((ids ?? []) as any[]).map((r) => r.used_by).filter(Boolean),
    ]));
    const { data: profiles } = studentIds.length
      ? await supabase.from("profiles").select("user_id, display_name, avatar_url").in("user_id", studentIds)
      : { data: [] };
    const profileById = Object.fromEntries((profiles ?? []).map((p: any) => [p.user_id, p]));

    return {
      transactionIds: ((ids ?? []) as any[]).map((row) => ({
        id: row.id,
        transactionId: row.transaction_id,
        usedAt: row.used_at,
        createdAt: row.created_at,
        usedBy: row.used_by ? {
          id: row.used_by,
          displayName: profileById[row.used_by]?.display_name ?? "Student",
          avatarUrl: profileById[row.used_by]?.avatar_url ?? null,
        } : null,
      })),
      requests: ((requests ?? []) as any[]).map((row) => ({
        id: row.id,
        transactionId: row.transaction_id,
        status: row.status,
        reviewedAt: row.reviewed_at,
        createdAt: row.created_at,
        student: {
          id: row.student_id,
          displayName: profileById[row.student_id]?.display_name ?? "Student",
          avatarUrl: profileById[row.student_id]?.avatar_url ?? null,
        },
      })),
    };
  });

export const addCourseTransactionId = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string; transactionId: string }) =>
    z.object({ courseId: z.string().uuid(), transactionId: z.string().trim().min(3).max(160) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertOwnsCourse(supabase, userId, data.courseId);
    const transactionId = data.transactionId.trim();
    const { data: row, error } = await supabase
      .from("course_transaction_ids" as any)
      .insert({
        course_id: data.courseId,
        teacher_id: userId,
        transaction_id: transactionId,
        normalized_transaction_id: normalizeTransactionId(transactionId),
      })
      .select("id, transaction_id, created_at")
      .single();
    if (error) {
      if (/duplicate|unique/i.test(error.message)) throw new Error("That transaction ID is already added for this classroom.");
      throw new Error(error.message);
    }
    const created = row as any;
    const { data: pending } = await supabase
      .from("enrollment_requests" as any)
      .select("id, student_id")
      .eq("course_id", data.courseId)
      .eq("normalized_transaction_id", normalizeTransactionId(transactionId))
      .eq("status", "rejected")
      .order("created_at", { ascending: true })
      .limit(1);
    const match = (pending as any[])?.[0];
    if (match) {
      const now = new Date().toISOString();
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await (supabaseAdmin as any).from("course_transaction_ids").update({ used_by: match.student_id, used_at: now }).eq("id", created.id);
      await supabaseAdmin.from("enrollments").upsert({ student_id: match.student_id, course_id: data.courseId }, { onConflict: "student_id,course_id", ignoreDuplicates: true });
      await (supabaseAdmin as any).from("enrollment_requests").update({ status: "approved", matched_transaction_id: created.id, reviewed_at: now }).eq("id", match.id);
    }
    return row;
  });

export const deleteCourseTransactionId = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string; transactionIdId: string }) =>
    z.object({ courseId: z.string().uuid(), transactionIdId: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertOwnsCourse(supabase, userId, data.courseId);
    const { error } = await supabase
      .from("course_transaction_ids" as any)
      .delete()
      .eq("id", data.transactionIdId)
      .eq("course_id", data.courseId)
      .is("used_by", null);
    if (error) throw new Error(error.message);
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
      .eq("id", data.lessonId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!lesson) {
      return {
        lesson: null,
        segments: [],
        unavailableReason: "Lesson not found or you do not have access to it.",
      };
    }
    const { data: segments } = await supabase
      .from("segments")
      .select("id, order_index, kind, text, page_number, start_sec, end_sec, thumbnail_url")
      .eq("lesson_id", data.lessonId).order("order_index");
    return { lesson, segments: segments ?? [] };
  });

// ==================== Payment methods (Bkash/Nagad/etc.) ====================

const PAYMENT_PROVIDERS = ["bkash","nagad","rocket","upay","bank","paypal","wise","other"] as const;

export const listPaymentMethodsForTeacher = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string }) => z.object({ courseId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertOwnsCourse(supabase, userId, data.courseId);
    const { data: rows, error } = await supabase
      .from("course_payment_methods" as any)
      .select("id, provider, account_number, account_name, instructions, expected_amount, currency, display_order")
      .eq("course_id", data.courseId)
      .order("display_order");
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const upsertPaymentMethod = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: {
    id?: string;
    courseId: string;
    provider: string;
    accountNumber: string;
    accountName?: string;
    instructions?: string;
    expectedAmount?: number | null;
    currency?: string;
    displayOrder?: number;
  }) => z.object({
    id: z.string().uuid().optional(),
    courseId: z.string().uuid(),
    provider: z.enum(PAYMENT_PROVIDERS),
    accountNumber: z.string().trim().min(3).max(120),
    accountName: z.string().trim().max(120).optional(),
    instructions: z.string().trim().max(500).optional(),
    expectedAmount: z.number().nonnegative().max(10_000_000).nullable().optional(),
    currency: z.string().trim().min(2).max(6).optional(),
    displayOrder: z.number().int().min(0).max(50).optional(),
  }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertOwnsCourse(supabase, userId, data.courseId);
    const patch = {
      course_id: data.courseId,
      teacher_id: userId,
      provider: data.provider,
      account_number: data.accountNumber,
      account_name: data.accountName ?? null,
      instructions: data.instructions ?? null,
      expected_amount: data.expectedAmount ?? null,
      currency: data.currency ?? "BDT",
      display_order: data.displayOrder ?? 0,
    };
    if (data.id) {
      const { error } = await supabase.from("course_payment_methods" as any).update(patch).eq("id", data.id);
      if (error) throw new Error(error.message);
      return { id: data.id };
    }
    const { data: row, error } = await supabase.from("course_payment_methods" as any).insert(patch).select("id").single();
    if (error) throw new Error(error.message);
    return row;
  });

export const deletePaymentMethod = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string; id: string }) =>
    z.object({ courseId: z.string().uuid(), id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertOwnsCourse(supabase, userId, data.courseId);
    const { error } = await supabase.from("course_payment_methods" as any).delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Any authenticated student can see payment methods for a published course
// (so the "I don't have a transaction ID yet" step can show them where to send money).
export const getCoursePaymentInfo = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string }) => z.object({ courseId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: course } = await supabase
      .from("courses")
      .select("id, title, is_published, teacher_id")
      .eq("id", data.courseId)
      .maybeSingle();
    if (!course || !course.is_published) throw new Error("Classroom not available.");
    const { data: methods, error } = await supabase
      .from("course_payment_methods" as any)
      .select("id, provider, account_number, account_name, instructions, expected_amount, currency, display_order")
      .eq("course_id", data.courseId)
      .order("display_order");
    if (error) throw new Error(error.message);
    const { data: profile } = await supabase.from("profiles")
      .select("display_name").eq("user_id", course.teacher_id).maybeSingle();
    return {
      course: { id: course.id, title: course.title, teacherName: profile?.display_name ?? "Instructor" },
      methods: methods ?? [],
    };
  });


// ==================== Bulk transaction-ID import ====================

async function rematchPending(courseId: string, normalizedIds: string[]) {
  if (normalizedIds.length === 0) return { approved: 0 };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // Find pending/rejected requests whose normalized IDs are now covered
  const { data: pending } = await (supabaseAdmin as any)
    .from("enrollment_requests")
    .select("id, student_id, normalized_transaction_id")
    .eq("course_id", courseId)
    .in("normalized_transaction_id", normalizedIds)
    .in("status", ["pending", "rejected"]);
  let approved = 0;
  for (const req of (pending ?? []) as any[]) {
    // Reserve an unused matching ID atomically
    const { data: reserved } = await (supabaseAdmin as any)
      .from("course_transaction_ids")
      .select("id")
      .eq("course_id", courseId)
      .eq("normalized_transaction_id", req.normalized_transaction_id)
      .is("used_by", null)
      .limit(1);
    const matchId = (reserved as any[])?.[0]?.id;
    if (!matchId) continue;
    const now = new Date().toISOString();
    const { error: reserveErr } = await (supabaseAdmin as any)
      .from("course_transaction_ids")
      .update({ used_by: req.student_id, used_at: now })
      .eq("id", matchId)
      .is("used_by", null);
    if (reserveErr) continue;
    await supabaseAdmin.from("enrollments").upsert(
      { student_id: req.student_id, course_id: courseId },
      { onConflict: "student_id,course_id", ignoreDuplicates: true },
    );
    await (supabaseAdmin as any)
      .from("enrollment_requests")
      .update({ status: "approved", matched_transaction_id: matchId, reviewed_at: now })
      .eq("id", req.id);
    approved++;
  }
  return { approved };
}

export const bulkImportTransactionIds = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string; transactionIds: string[] }) =>
    z.object({
      courseId: z.string().uuid(),
      transactionIds: z.array(z.string().trim().min(3).max(160)).min(1).max(2000),
    }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertOwnsCourse(supabase, userId, data.courseId);
    const seen = new Set<string>();
    const rows: { course_id: string; teacher_id: string; transaction_id: string; normalized_transaction_id: string }[] = [];
    for (const raw of data.transactionIds) {
      const tx = raw.trim();
      if (tx.length < 3) continue;
      const normalized = normalizeTransactionId(tx);
      if (seen.has(normalized)) continue;
      seen.add(normalized);
      rows.push({ course_id: data.courseId, teacher_id: userId, transaction_id: tx, normalized_transaction_id: normalized });
    }
    if (rows.length === 0) return { added: 0, skipped: 0, approvedRequests: 0 };
    // Insert with duplicate-tolerance (unique index on (course_id, normalized_transaction_id))
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: inserted, error } = await (supabaseAdmin as any)
      .from("course_transaction_ids")
      .upsert(rows, { onConflict: "course_id,normalized_transaction_id", ignoreDuplicates: true })
      .select("id, normalized_transaction_id");
    if (error) throw new Error(error.message);
    const insertedCount = (inserted ?? []).length;
    // Rematch pending requests for the just-imported IDs
    const { approved } = await rematchPending(data.courseId, rows.map((r) => r.normalized_transaction_id));
    return { added: insertedCount, skipped: rows.length - insertedCount, approvedRequests: approved };
  });

export const importTransactionIdsFromGoogleSheet = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string; url: string }) =>
    z.object({ courseId: z.string().uuid(), url: z.string().url().max(500) }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertOwnsCourse(supabase, userId, data.courseId);
    // Convert Google Sheets view URL → CSV export URL
    let csvUrl = data.url;
    const m = data.url.match(/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    if (m) {
      const gidMatch = data.url.match(/[?#&]gid=(\d+)/);
      const gid = gidMatch ? gidMatch[1] : "0";
      csvUrl = `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv&gid=${gid}`;
    }
    let text: string;
    try {
      const res = await fetch(csvUrl, { redirect: "follow" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      text = await res.text();
      if (text.trim().toLowerCase().startsWith("<!doctype") || text.includes("<html"))
        throw new Error("Sheet is not shared publicly. Set link access to 'Anyone with the link'.");
    } catch (e: any) {
      throw new Error(`Could not fetch sheet: ${e?.message ?? e}`);
    }
    const ids = parseTransactionIdsFromCsv(text);
    if (ids.length === 0) throw new Error("No transaction IDs found. Ensure a column named 'transaction_id', 'trx_id', 'txn', or similar exists.");
    // Reuse the bulk-import handler logic inline
    const seen = new Set<string>();
    const rows: any[] = [];
    for (const raw of ids) {
      const tx = raw.trim();
      if (tx.length < 3 || tx.length > 160) continue;
      const normalized = normalizeTransactionId(tx);
      if (seen.has(normalized)) continue;
      seen.add(normalized);
      rows.push({ course_id: data.courseId, teacher_id: userId, transaction_id: tx, normalized_transaction_id: normalized });
    }
    if (rows.length === 0) return { added: 0, skipped: 0, approvedRequests: 0, parsed: ids.length };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: inserted, error } = await (supabaseAdmin as any)
      .from("course_transaction_ids")
      .upsert(rows, { onConflict: "course_id,normalized_transaction_id", ignoreDuplicates: true })
      .select("id");
    if (error) throw new Error(error.message);
    const insertedCount = (inserted ?? []).length;
    const { approved } = await rematchPending(data.courseId, rows.map((r) => r.normalized_transaction_id));
    return { added: insertedCount, skipped: rows.length - insertedCount, approvedRequests: approved, parsed: ids.length };
  });

function parseTransactionIdsFromCsv(text: string): string[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];
  const splitCsv = (line: string) => {
    const out: string[] = [];
    let cur = ""; let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') { if (inQ && line[i + 1] === '"') { cur += '"'; i++; } else inQ = !inQ; }
      else if (ch === "," && !inQ) { out.push(cur); cur = ""; }
      else cur += ch;
    }
    out.push(cur);
    return out.map((s) => s.trim());
  };
  const header = splitCsv(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ""));
  const candidateKeys = ["transactionid","trxid","txnid","txn","trx","transaction","paymentid","refid","reference"];
  let colIdx = header.findIndex((h) => candidateKeys.includes(h));
  // If no header match but only one column, treat every row as an ID
  const single = header.length === 1;
  if (colIdx === -1 && !single) {
    // Fallback: use column named exactly "id"
    colIdx = header.findIndex((h) => h === "id");
  }
  const start = (colIdx === -1 && single) ? 0 : 1;
  const useCol = colIdx === -1 ? 0 : colIdx;
  const ids: string[] = [];
  for (let i = start; i < lines.length; i++) {
    const cells = splitCsv(lines[i]);
    const val = (cells[useCol] ?? "").trim();
    if (val) ids.push(val);
  }
  return ids;
}

