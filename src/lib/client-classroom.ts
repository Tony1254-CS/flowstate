import { supabase } from "@/integrations/supabase/client";
import { chunkText, cleanSearch, makeWindows, normalizeTransactionId } from "./course-utils";

type CourseUpdatePatch = {
  title?: string;
  description?: string | null;
  subject?: string | null;
  level?: string | null;
};

async function getUserId() {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("Please sign in again.");
  return data.user.id;
}

async function assertOwnsCourse(courseId: string) {
  const userId = await getUserId();
  const { data, error } = await supabase
    .from("courses")
    .select("id, teacher_id")
    .eq("id", courseId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data || data.teacher_id !== userId) throw new Error("Not your classroom");
  return userId;
}

async function rows<T = any>(query: PromiseLike<{ data: T[] | null; error?: { message?: string } | null }>): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw new Error(error.message ?? "Request failed");
  return Array.isArray(data) ? data : [];
}

async function nextOrderIndex(courseId: string) {
  const { data } = await supabase
    .from("lessons")
    .select("order_index")
    .eq("course_id", courseId)
    .order("order_index", { ascending: false })
    .limit(1)
    .maybeSingle();
  return ((data as any)?.order_index ?? -1) + 1;
}

export async function publishCourseFromClient(courseId: string, isPublished: boolean) {
  await assertOwnsCourse(courseId);
  const { error } = await supabase.from("courses").update({ is_published: isPublished }).eq("id", courseId);
  if (error) throw new Error(error.message);
  return { ok: true };
}

export async function updateCourseFromClient(input: { courseId: string; title?: string; description?: string; subject?: string; level?: string }) {
  await assertOwnsCourse(input.courseId);
  const patch: CourseUpdatePatch = {};
  if (input.title !== undefined) patch.title = input.title.trim();
  if (input.description !== undefined) patch.description = input.description.trim() || null;
  if (input.subject !== undefined) patch.subject = input.subject.trim() || null;
  if (input.level !== undefined) patch.level = input.level.trim() || null;
  const { error } = await supabase.from("courses").update(patch).eq("id", input.courseId);
  if (error) throw new Error(error.message);
  return { ok: true };
}

export async function addTextLessonFromClient(input: { courseId: string; title: string; body: string }) {
  await assertOwnsCourse(input.courseId);
  const order_index = await nextOrderIndex(input.courseId);
  const { data: lesson, error: lessonError } = await supabase
    .from("lessons")
    .insert({ course_id: input.courseId, title: input.title.trim(), kind: "text", order_index })
    .select("id")
    .single();
  if (lessonError) throw new Error(lessonError.message);
  const chunks = chunkText(input.body);
  if (chunks.length) {
    const { error } = await supabase.from("segments").insert(chunks.map((text, i) => ({
      lesson_id: lesson.id,
      order_index: i,
      kind: "text_chunk",
      text,
    })) as any);
    if (error) throw new Error(error.message);
  }
  return { lessonId: lesson.id, segmentCount: chunks.length };
}

export async function addYoutubeLessonFromClient(input: { courseId: string; title: string; url: string; durationSec: number; transcript?: string }) {
  await assertOwnsCourse(input.courseId);
  const order_index = await nextOrderIndex(input.courseId);
  const { data: lesson, error: lessonError } = await supabase
    .from("lessons")
    .insert({
      course_id: input.courseId,
      title: input.title.trim(),
      kind: "video_youtube",
      source_url: input.url,
      transcript: input.transcript ?? null,
      order_index,
    } as any)
    .select("id")
    .single();
  if (lessonError) throw new Error(lessonError.message);
  const windows = makeWindows(lesson.id, input.durationSec, input.transcript);
  if (windows.length) {
    const { error } = await supabase.from("segments").insert(windows as any);
    if (error) throw new Error(error.message);
  }
  return { lessonId: lesson.id, segmentCount: windows.length };
}

export async function addUploadedVideoLessonFromClient(input: { courseId: string; title: string; storagePath: string; durationSec: number; transcript?: string }) {
  await assertOwnsCourse(input.courseId);
  const order_index = await nextOrderIndex(input.courseId);
  const { data: lesson, error: lessonError } = await supabase
    .from("lessons")
    .insert({
      course_id: input.courseId,
      title: input.title.trim(),
      kind: "video_upload",
      source_storage_path: input.storagePath,
      transcript: input.transcript ?? null,
      order_index,
    } as any)
    .select("id")
    .single();
  if (lessonError) throw new Error(lessonError.message);
  const windows = makeWindows(lesson.id, input.durationSec, input.transcript);
  if (windows.length) {
    const { error } = await supabase.from("segments").insert(windows as any);
    if (error) throw new Error(error.message);
  }
  return { lessonId: lesson.id, segmentCount: windows.length };
}

export async function addPdfLessonFromClient(input: { courseId: string; title: string; storagePath: string; pages: { page: number; text: string }[] }) {
  await assertOwnsCourse(input.courseId);
  const order_index = await nextOrderIndex(input.courseId);
  const { data: lesson, error: lessonError } = await supabase
    .from("lessons")
    .insert({ course_id: input.courseId, title: input.title.trim(), kind: "pdf", source_storage_path: input.storagePath, order_index } as any)
    .select("id")
    .single();
  if (lessonError) throw new Error(lessonError.message);
  const { error } = await supabase.from("segments").insert(input.pages.map((page, i) => ({
    lesson_id: lesson.id,
    order_index: i,
    kind: "pdf_page",
    page_number: page.page,
    text: page.text || `Page ${page.page}`,
  })) as any);
  if (error) throw new Error(error.message);
  return { lessonId: lesson.id, segmentCount: input.pages.length };
}

export async function addImageGalleryLessonFromClient(input: { courseId: string; title: string; folderPath: string; images: { storagePath: string; caption: string }[] }) {
  await assertOwnsCourse(input.courseId);
  const order_index = await nextOrderIndex(input.courseId);
  const { data: lesson, error: lessonError } = await supabase
    .from("lessons")
    .insert({ course_id: input.courseId, title: input.title.trim(), kind: "image_gallery", source_storage_path: input.folderPath, order_index } as any)
    .select("id")
    .single();
  if (lessonError) throw new Error(lessonError.message);
  const { error } = await supabase.from("segments").insert(input.images.map((img, i) => ({
    lesson_id: lesson.id,
    order_index: i,
    kind: "image",
    thumbnail_url: img.storagePath,
    text: img.caption || `Image ${i + 1}`,
  })) as any);
  if (error) throw new Error(error.message);
  return { lessonId: lesson.id, segmentCount: input.images.length };
}

export async function deleteLessonFromClient(lessonId: string) {
  const { data: lesson, error: lessonError } = await supabase
    .from("lessons")
    .select("id, course_id")
    .eq("id", lessonId)
    .maybeSingle();
  if (lessonError) throw new Error(lessonError.message);
  if (!lesson) throw new Error("Lesson not found");
  await assertOwnsCourse((lesson as any).course_id);
  const { error } = await supabase.from("lessons").delete().eq("id", lessonId);
  if (error) throw new Error(error.message);
  return { ok: true };
}

export async function getLessonStatsFromClient(courseId: string) {
  await assertOwnsCourse(courseId);
  const [progress, lessons, stats] = await Promise.all([
    rows<any>(supabase.from("lesson_progress").select("lesson_id, student_id, focus_rate, completed_at, total_seconds").eq("course_id", courseId)),
    rows<any>(supabase.from("lessons").select("id").eq("course_id", courseId)),
    rows<any>(supabase.from("segment_attention_stats" as any).select("segment_id, confused_ratio, overloaded_ratio, stressed_ratio").eq("course_id", courseId)),
  ]);
  const lessonIds = lessons.map((lesson) => lesson.id);
  const segments = lessonIds.length
    ? await rows<any>(supabase.from("segments").select("id, lesson_id").in("lesson_id", lessonIds))
    : [];
  const hotSegs = new Set(stats.filter((s) => (s.confused_ratio + s.overloaded_ratio + s.stressed_ratio) > 0.35).map((s) => s.segment_id));
  return Object.fromEntries(lessons.map((lesson) => {
    const rowsForLesson = progress.filter((p) => p.lesson_id === lesson.id);
    const viewers = new Set(rowsForLesson.map((p) => p.student_id)).size;
    const avgFocus = rowsForLesson.length ? rowsForLesson.reduce((sum, p) => sum + (p.focus_rate || 0), 0) / rowsForLesson.length : 0;
    return [lesson.id, {
      lessonId: lesson.id,
      viewers,
      avgFocus,
      completed: rowsForLesson.filter((p) => p.completed_at).length,
      totalSeconds: rowsForLesson.reduce((sum, p) => sum + (p.total_seconds || 0), 0),
      hotspots: segments.filter((s) => s.lesson_id === lesson.id && hotSegs.has(s.id)).length,
    }];
  }));
}

export async function listClassroomStudentsFromClient(courseId: string) {
  await assertOwnsCourse(courseId);
  const enrollments = await rows<any>(supabase
    .from("enrollments")
    .select("student_id, created_at")
    .eq("course_id", courseId)
    .order("created_at", { ascending: false }));
  const studentIds = enrollments.map((e) => e.student_id).filter(Boolean);
  const [profiles, progress] = await Promise.all([
    studentIds.length ? rows<any>(supabase.from("profiles").select("user_id, display_name, avatar_url").in("user_id", studentIds)) : [],
    studentIds.length ? rows<any>(supabase.from("lesson_progress").select("student_id, focus_rate, total_seconds, completed_at, updated_at").eq("course_id", courseId).in("student_id", studentIds)) : [],
  ]);
  const profileById = Object.fromEntries(profiles.map((p) => [p.user_id, p]));
  return enrollments.map((e) => {
    const studentProgress = progress.filter((p) => p.student_id === e.student_id);
    const focusRows = studentProgress.filter((p) => typeof p.focus_rate === "number");
    return {
      studentId: e.student_id,
      joinedAt: e.created_at,
      displayName: profileById[e.student_id]?.display_name ?? "Student",
      avatarUrl: profileById[e.student_id]?.avatar_url ?? null,
      avgFocus: focusRows.length ? focusRows.reduce((sum, p) => sum + p.focus_rate, 0) / focusRows.length : null,
      totalMinutes: Math.round(studentProgress.reduce((sum, p) => sum + (p.total_seconds || 0), 0) / 60),
      completedLessons: studentProgress.filter((p) => p.completed_at).length,
      lastActive: studentProgress.map((p) => p.updated_at).sort().reverse()[0] ?? null,
    };
  });
}

export async function removeStudentFromClient(courseId: string, studentId: string) {
  await assertOwnsCourse(courseId);
  const { error } = await supabase.from("enrollments").delete().eq("course_id", courseId).eq("student_id", studentId);
  if (error) throw new Error(error.message);
  return { ok: true };
}

export async function listCourseAccessFromClient(courseId: string) {
  await assertOwnsCourse(courseId);
  const [ids, requests] = await Promise.all([
    rows<any>(supabase.from("course_transaction_ids" as any).select("id, transaction_id, used_by, used_at, created_at").eq("course_id", courseId).order("created_at", { ascending: false })),
    rows<any>(supabase.from("enrollment_requests" as any).select("id, student_id, transaction_id, status, reviewed_at, created_at").eq("course_id", courseId).order("created_at", { ascending: false })),
  ]);
  const studentIds = Array.from(new Set([...ids.map((r) => r.used_by).filter(Boolean), ...requests.map((r) => r.student_id).filter(Boolean)]));
  const profiles = studentIds.length ? await rows<any>(supabase.from("profiles").select("user_id, display_name, avatar_url").in("user_id", studentIds)) : [];
  const profileById = Object.fromEntries(profiles.map((p) => [p.user_id, p]));
  return {
    transactionIds: ids.map((row) => ({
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
    requests: requests.map((row) => ({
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
}

export async function addCourseTransactionIdFromClient(courseId: string, transactionId: string) {
  const userId = await assertOwnsCourse(courseId);
  const clean = transactionId.trim();
  const { data, error } = await supabase
    .from("course_transaction_ids" as any)
    .insert({ course_id: courseId, teacher_id: userId, transaction_id: clean, normalized_transaction_id: normalizeTransactionId(clean) })
    .select("id, transaction_id, created_at")
    .maybeSingle();
  if (error) {
    if (/duplicate|unique/i.test(error.message)) throw new Error("That transaction ID is already added for this classroom.");
    throw new Error(error.message);
  }
  return data;
}

export async function deleteCourseTransactionIdFromClient(courseId: string, transactionIdId: string) {
  await assertOwnsCourse(courseId);
  const { error } = await supabase
    .from("course_transaction_ids" as any)
    .delete()
    .eq("id", transactionIdId)
    .eq("course_id", courseId)
    .is("used_by", null);
  if (error) throw new Error(error.message);
  return { ok: true };
}

export async function bulkImportTransactionIdsFromClient(courseId: string, transactionIds: string[]) {
  const userId = await assertOwnsCourse(courseId);
  const seen = new Set<string>();
  const toInsert = transactionIds.flatMap((raw) => {
    const tx = raw.trim();
    if (tx.length < 3 || tx.length > 160) return [];
    const normalized = normalizeTransactionId(tx);
    if (seen.has(normalized)) return [];
    seen.add(normalized);
    return [{ course_id: courseId, teacher_id: userId, transaction_id: tx, normalized_transaction_id: normalized }];
  });
  if (!toInsert.length) return { added: 0, skipped: 0, approvedRequests: 0 };
  const { data, error } = await supabase
    .from("course_transaction_ids" as any)
    .upsert(toInsert, { onConflict: "course_id,normalized_transaction_id", ignoreDuplicates: true })
    .select("id");
  if (error) throw new Error(error.message);
  return { added: data?.length ?? 0, skipped: toInsert.length - (data?.length ?? 0), approvedRequests: 0 };
}

export async function listPaymentMethodsForTeacherFromClient(courseId: string) {
  await assertOwnsCourse(courseId);
  return rows<any>(supabase
    .from("course_payment_methods" as any)
    .select("id, provider, account_number, account_name, instructions, expected_amount, currency, display_order")
    .eq("course_id", courseId)
    .order("display_order"));
}

export async function upsertPaymentMethodFromClient(data: {
  id?: string;
  courseId: string;
  provider: string;
  accountNumber: string;
  accountName?: string;
  instructions?: string;
  expectedAmount?: number | null;
  currency?: string;
  displayOrder?: number;
}) {
  const userId = await assertOwnsCourse(data.courseId);
  const patch = {
    course_id: data.courseId,
    teacher_id: userId,
    provider: data.provider,
    account_number: data.accountNumber.trim(),
    account_name: data.accountName?.trim() || null,
    instructions: data.instructions?.trim() || null,
    expected_amount: data.expectedAmount ?? null,
    currency: data.currency?.trim() || "BDT",
    display_order: data.displayOrder ?? 0,
  };
  if (data.id) {
    const { error } = await supabase.from("course_payment_methods" as any).update(patch).eq("id", data.id).eq("course_id", data.courseId);
    if (error) throw new Error(error.message);
    return { id: data.id };
  }
  const { data: row, error } = await supabase.from("course_payment_methods" as any).insert(patch).select("id").single();
  if (error) throw new Error(error.message);
  return row;
}

export async function deletePaymentMethodFromClient(courseId: string, id: string) {
  await assertOwnsCourse(courseId);
  const { error } = await supabase.from("course_payment_methods" as any).delete().eq("id", id).eq("course_id", courseId);
  if (error) throw new Error(error.message);
  return { ok: true };
}

export async function searchClassroomsFromClient(query: string) {
  const q = cleanSearch(query);
  if (q.length < 2) return [];
  const pattern = `%${q}%`;
  try {
    const viewRows = await rows<any>(supabase
      .from("classroom_search" as any)
      .select("id, title, description, subject, level, cover_url, teacher_name, created_at")
      .or(`title.ilike.${pattern},subject.ilike.${pattern},level.ilike.${pattern},teacher_name.ilike.${pattern}`)
      .limit(12));
    return viewRows;
  } catch {
    const teacherMatches = await rows<any>(supabase.from("profiles").select("user_id, display_name").ilike("display_name", pattern).limit(50));
    const teacherIds = teacherMatches.map((p) => p.user_id).filter(Boolean);
    const orParts = [`title.ilike.${pattern}`, `subject.ilike.${pattern}`, `level.ilike.${pattern}`];
    if (teacherIds.length) orParts.push(`teacher_id.in.(${teacherIds.join(",")})`);
    const courses = await rows<any>(supabase
      .from("courses")
      .select("id, title, description, subject, level, teacher_id, cover_url, created_at")
      .eq("is_published", true)
      .or(orParts.join(","))
      .order("created_at", { ascending: false })
      .limit(12));
    const ids = Array.from(new Set(courses.map((r) => r.teacher_id).filter(Boolean)));
    const profiles = ids.length ? await rows<any>(supabase.from("profiles").select("user_id, display_name").in("user_id", ids)) : [];
    const nameById = Object.fromEntries(profiles.map((p) => [p.user_id, p.display_name]));
    return courses.map(({ teacher_id, ...row }) => ({ ...row, teacher_name: nameById[teacher_id] ?? "Instructor" }));
  }
}

export async function getCoursePaymentInfoFromClient(courseId: string) {
  const userId = await getUserId();
  const { data: course, error } = await supabase
    .from("courses")
    .select("id, title, is_published, teacher_id")
    .eq("id", courseId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!course || !course.is_published) throw new Error("Classroom not available.");
  const [{ data: request }, { data: enrollment }, { data: profile }] = await Promise.all([
    supabase.from("enrollment_requests" as any).select("id").eq("course_id", courseId).eq("student_id", userId).maybeSingle(),
    supabase.from("enrollments").select("id").eq("course_id", courseId).eq("student_id", userId).maybeSingle(),
    supabase.from("profiles").select("display_name").eq("user_id", (course as any).teacher_id).maybeSingle(),
  ]);
  const canView = (course as any).teacher_id === userId || !!request || !!enrollment;
  if (!canView) {
    return { course: { id: course.id, title: course.title, teacherName: profile?.display_name ?? "Instructor" }, methods: [], locked: true };
  }
  const methods = await rows<any>(supabase
    .from("course_payment_methods" as any)
    .select("id, provider, account_number, account_name, instructions, expected_amount, currency, display_order")
    .eq("course_id", courseId)
    .order("display_order"));
  return { course: { id: course.id, title: course.title, teacherName: profile?.display_name ?? "Instructor" }, methods, locked: false };
}

export async function submitEnrollmentRequestFromClient(courseId: string, transactionId: string) {
  const userId = await getUserId();
  const clean = transactionId.trim();
  const normalized = normalizeTransactionId(clean);
  if (clean.length < 3 || clean.length > 160) throw new Error("Enter a valid transaction ID.");

  const { data: course, error: courseError } = await supabase
    .from("courses")
    .select("id, title, is_published")
    .eq("id", courseId)
    .maybeSingle();
  if (courseError) throw new Error(courseError.message);
  if (!course || !course.is_published) throw new Error("Classroom not available for requests.");

  const { data: enrollment } = await supabase
    .from("enrollments")
    .select("id")
    .eq("course_id", courseId)
    .eq("student_id", userId)
    .maybeSingle();
  if (enrollment) {
    return {
      status: "approved",
      courseId,
      title: course.title,
      message: `You are already in ${course.title}.`,
    };
  }

  const { data, error } = await supabase
    .from("enrollment_requests" as any)
    .upsert({
      course_id: courseId,
      student_id: userId,
      transaction_id: clean,
      normalized_transaction_id: normalized,
      status: "pending",
      matched_transaction_id: null,
      reviewed_at: null,
    }, { onConflict: "course_id,student_id" })
    .select("status")
    .maybeSingle();
  if (error) throw new Error(error.message);

  const status = ((data as { status?: string } | null)?.status) ?? "pending";
  return {
    status,
    courseId,
    title: course.title,
    message: status === "approved"
      ? `Joined ${course.title}.`
      : status === "already_used"
        ? "That transaction ID has already been used."
        : "That transaction ID does not match this classroom yet.",
  };
}

export async function getClassroomOverviewFromClient(courseId: string) {
  await assertOwnsCourse(courseId);
  const [{ data: course }, lessons, enrollments, progress, stats] = await Promise.all([
    supabase.from("courses").select("id, title, subject, level, cover_url, is_published").eq("id", courseId).single(),
    rows<any>(supabase.from("lessons").select("id, title, order_index, kind").eq("course_id", courseId).order("order_index")),
    rows<any>(supabase.from("enrollments").select("student_id").eq("course_id", courseId)),
    rows<any>(supabase.from("lesson_progress").select("student_id, lesson_id, focus_rate, total_seconds, completed_at, updated_at").eq("course_id", courseId)),
    rows<any>(supabase.from("segment_attention_stats" as any).select("segment_id, confused_ratio, overloaded_ratio, stressed_ratio, student_count").eq("course_id", courseId)),
  ]);
  const lessonIds = lessons.map((lesson) => lesson.id);
  const segments = lessonIds.length
    ? await rows<any>(supabase.from("segments").select("id, lesson_id, order_index, text, page_number, start_sec, end_sec").in("lesson_id", lessonIds))
    : [];
  const rankedHotspots = stats
    .map((s) => ({ ...s, trouble: s.confused_ratio + s.overloaded_ratio + s.stressed_ratio }))
    .sort((a, b) => b.trouble - a.trouble)
    .slice(0, 5)
    .map((s) => {
      const segment = segments.find((seg) => seg.id === s.segment_id);
      const lesson = lessons.find((l) => l.id === segment?.lesson_id);
      return {
        segmentId: s.segment_id,
        troublePct: Math.round(s.trouble * 100),
        studentCount: s.student_count,
        lessonTitle: lesson?.title ?? "Lesson",
        lessonId: lesson?.id,
        preview: (segment?.text ?? "").slice(0, 200),
      };
    });
  const heatmap = lessons
    .filter((lesson) => lesson.kind === "video_youtube" || lesson.kind === "video_upload")
    .map((lesson) => ({
      lessonId: lesson.id,
      title: lesson.title,
      windows: segments
        .filter((seg) => seg.lesson_id === lesson.id)
        .sort((a, b) => (a.start_sec ?? a.order_index ?? 0) - (b.start_sec ?? b.order_index ?? 0))
        .map((seg) => {
          const stat = stats.find((s) => s.segment_id === seg.id);
          const trouble = (stat?.confused_ratio ?? 0) + (stat?.overloaded_ratio ?? 0) + (stat?.stressed_ratio ?? 0);
          return {
            segmentId: seg.id,
            label: seg.start_sec != null ? `${fmt(seg.start_sec)}–${fmt(seg.end_sec)}` : `#${(seg.order_index ?? 0) + 1}`,
            troublePct: Math.round(trouble * 100),
            studentCount: stat?.student_count ?? 0,
            preview: (seg.text ?? "").slice(0, 140),
          };
        }),
    }))
    .filter((lesson) => lesson.windows.length > 0);
  const buckets = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.now() - (6 - i) * 24 * 3600 * 1000);
    return { day: d.toISOString().slice(0, 10), minutes: 0, focusSum: 0, sessions: 0 };
  });
  for (const p of progress) {
    const bucket = buckets.find((b) => b.day === String(p.updated_at).slice(0, 10));
    if (!bucket) continue;
    bucket.minutes += Math.round((p.total_seconds || 0) / 60);
    bucket.focusSum += p.focus_rate || 0;
    bucket.sessions += 1;
  }
  const studentIds = Array.from(new Set(progress.map((p) => p.student_id)));
  const profiles = studentIds.length ? await rows<any>(supabase.from("profiles").select("user_id, display_name").in("user_id", studentIds)) : [];
  const nameById = Object.fromEntries(profiles.map((p) => [p.user_id, p.display_name]));
  const gridRows = studentIds.map((studentId) => ({
    studentId,
    displayName: nameById[studentId] ?? "Student",
    cells: lessons.map((lesson) => {
      const p = progress.find((row) => row.student_id === studentId && row.lesson_id === lesson.id);
      return { lessonId: lesson.id, focusPct: p ? Math.round((p.focus_rate || 0) * 100) : null, completed: !!p?.completed_at };
    }),
  }));
  return {
    course,
    lessonCount: lessons.length,
    enrolled: enrollments.length,
    studentsActive: studentIds.length,
    totalMinutes: Math.round(progress.reduce((sum, p) => sum + (p.total_seconds || 0), 0) / 60),
    avgFocusPct: progress.length ? Math.round((progress.reduce((sum, p) => sum + (p.focus_rate || 0), 0) / progress.length) * 100) : 0,
    hotspots: rankedHotspots,
    heatmap,
    sparkline: buckets.map((b) => ({ day: b.day, minutes: b.minutes, focusPct: b.sessions ? Math.round((b.focusSum / b.sessions) * 100) : 0 })),
    grid: { lessons, rows: gridRows },
  };
}

export async function getCourseInsightsFromClient(courseId: string) {
  await assertOwnsCourse(courseId);
  const [lessons, enrollmentRows, stats] = await Promise.all([
    rows<any>(supabase.from("lessons").select("id, title, order_index, kind").eq("course_id", courseId).order("order_index")),
    rows<any>(supabase.from("enrollments").select("student_id").eq("course_id", courseId)),
    rows<any>(supabase.from("segment_attention_stats" as any).select("*").eq("course_id", courseId)),
  ]);
  const lessonIds = lessons.map((lesson) => lesson.id);
  const segments = lessonIds.length
    ? await rows<any>(supabase.from("segments").select("id, lesson_id, order_index, kind, text, page_number, start_sec, end_sec").in("lesson_id", lessonIds).order("order_index"))
    : [];
  return { lessons, segments, stats, enrollmentCount: enrollmentRows.length };
}

function fmt(n: number | null | undefined) {
  if (n == null) return "";
  const m = Math.floor(n / 60), s = n % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}
// ============ Learner classroom detail (client-side, RLS-safe) ============
export async function getClassroomDetailFromClient(courseId: string) {
  const userId = await getUserId();
  const { data: course, error: cErr } = await supabase
    .from("courses")
    .select("id, title, description, subject, level, cover_url, teacher_id")
    .eq("id", courseId)
    .maybeSingle();
  if (cErr) throw new Error(cErr.message);
  if (!course) throw new Error("Course not found");

  const [{ data: profile }, { data: lessons }, { data: prog }] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("user_id", course.teacher_id).maybeSingle(),
    supabase.from("lessons").select("id, title, order_index, kind").eq("course_id", courseId).order("order_index"),
    supabase.from("lesson_progress")
      .select("lesson_id, segments_seen, segments_total, focus_rate, total_seconds, completed_at")
      .eq("student_id", userId).eq("course_id", courseId),
  ]);

  const progressByLesson: Record<string, any> = {};
  (prog ?? []).forEach((p: any) => { progressByLesson[p.lesson_id] = p; });

  return {
    course: { ...course, teacher_name: profile?.display_name ?? "Instructor" },
    lessons: (lessons ?? []).map((l: any) => ({ ...l, progress: progressByLesson[l.id] ?? null })),
  };
}

export async function getLessonForStudentFromClient(lessonId: string) {
  const userId = await getUserId();
  const { data: lesson, error } = await supabase
    .from("lessons")
    .select("id, title, kind, source_url, source_storage_path, course_id, courses:course_id(id, title, teacher_id)")
    .eq("id", lessonId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!lesson) {
    return {
      lesson: null,
      segments: [],
      unavailableReason: "Lesson not found or you do not have access to it.",
    };
  }

  const course = Array.isArray((lesson as any).courses) ? (lesson as any).courses[0] : (lesson as any).courses;
  const isTeacherPreview = course?.teacher_id === userId;
  const { data: enrollment } = isTeacherPreview
    ? { data: { id: "teacher-preview" } }
    : await supabase
      .from("enrollments")
      .select("id")
      .eq("course_id", (lesson as any).course_id)
      .eq("student_id", userId)
      .maybeSingle();

  if (!isTeacherPreview && !enrollment) {
    return {
      lesson: null,
      segments: [],
      unavailableReason: "This lesson is not available for your account.",
    };
  }

  const segments = await rows<any>(supabase
    .from("segments")
    .select("id, order_index, kind, text, page_number, start_sec, end_sec, thumbnail_url")
    .eq("lesson_id", lessonId)
    .order("order_index"));

  return {
    lesson: { ...(lesson as any), courses: course ? { id: course.id, title: course.title } : null },
    segments,
  };
}

export async function getMediaSignedUrlFromClient(storagePath: string, expiresIn = 60 * 60) {
  const boundedExpiry = Math.min(Math.max(expiresIn, 60), 60 * 60 * 4);
  const { data, error } = await supabase.storage
    .from("lesson-media")
    .createSignedUrl(storagePath, boundedExpiry);
  if (error) throw new Error(error.message);
  return { url: data.signedUrl };
}
