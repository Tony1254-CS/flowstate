import { supabase } from "@/integrations/supabase/client";
import { chunkText, cleanSearch, makeWindows, normalizeTransactionId } from "./course-utils";

type AttentionSampleInput = {
  segment_id: string;
  second_index: number;
  stable_state: "focused" | "confused" | "overloaded" | "stressed";
  confidence: number;
  raw_scores?: Record<string, number> | null;
  video_time_sec?: number | null;
};

type RawAttentionSample = {
  session_id: string;
  segment_id: string | null;
  stable_state: string;
  second_index?: number | null;
  created_at?: string | null;
  video_time_sec?: number | null;
};

type StudySessionRow = {
  id: string;
  student_id: string;
  lesson_id: string;
  started_at?: string | null;
  ended_at?: string | null;
};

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

function segmentLabel(seg: any) {
  if (!seg) return "Segment";
  if (seg.start_sec != null) return `${fmt(seg.start_sec)}–${fmt(seg.end_sec)}`;
  if (seg.page_number != null) return `Page ${seg.page_number}`;
  return `#${(seg.order_index ?? 0) + 1}`;
}

function countActiveSeconds(samples: RawAttentionSample[]) {
  const seconds = new Set<number>();
  for (const sample of samples) {
    if (typeof sample.second_index === "number") seconds.add(sample.second_index);
  }
  return seconds.size || Math.ceil(samples.length / 2);
}

function aggregateRawAttention(samples: RawAttentionSample[], sessions: StudySessionRow[]) {
  const sessionById = Object.fromEntries(sessions.map((session) => [session.id, session]));
  const bySegment = new Map<string, {
    segment_id: string;
    focused_ratio: number;
    confused_ratio: number;
    overloaded_ratio: number;
    stressed_ratio: number;
    student_count: number;
    sample_count: number;
  }>();
  const buckets = new Map<string, { total: number; focused: number; confused: number; overloaded: number; stressed: number; students: Set<string> }>();

  for (const sample of samples) {
    if (!sample.segment_id) continue;
    const session = sessionById[sample.session_id];
    if (!session) continue;
    const bucket = buckets.get(sample.segment_id) ?? { total: 0, focused: 0, confused: 0, overloaded: 0, stressed: 0, students: new Set<string>() };
    bucket.total += 1;
    bucket.students.add(session.student_id);
    if (sample.stable_state === "focused") bucket.focused += 1;
    if (sample.stable_state === "confused") bucket.confused += 1;
    if (sample.stable_state === "overloaded") bucket.overloaded += 1;
    if (sample.stable_state === "stressed") bucket.stressed += 1;
    buckets.set(sample.segment_id, bucket);
  }

  for (const [segmentId, bucket] of buckets) {
    const total = Math.max(1, bucket.total);
    bySegment.set(segmentId, {
      segment_id: segmentId,
      focused_ratio: bucket.focused / total,
      confused_ratio: bucket.confused / total,
      overloaded_ratio: bucket.overloaded / total,
      stressed_ratio: bucket.stressed / total,
      student_count: bucket.students.size,
      sample_count: bucket.total,
    });
  }
  return bySegment;
}

function mergeSegmentStats(viewStats: any[], rawStats: Map<string, any>) {
  const merged = new Map<string, any>();
  for (const row of viewStats) merged.set(row.segment_id, row);
  for (const [segmentId, row] of rawStats) {
    const existing = merged.get(segmentId);
    if (!existing || (existing.student_count ?? 0) === 0) merged.set(segmentId, row);
  }
  return merged;
}

function deriveLessonProgressFromSamples(samples: RawAttentionSample[], sessions: StudySessionRow[]) {
  const sessionById = Object.fromEntries(sessions.map((session) => [session.id, session]));
  const grouped = new Map<string, { studentId: string; lessonId: string; samples: RawAttentionSample[] }>();
  for (const sample of samples) {
    const session = sessionById[sample.session_id];
    if (!session) continue;
    const key = `${session.student_id}:${session.lesson_id}`;
    const bucket = grouped.get(key) ?? { studentId: session.student_id, lessonId: session.lesson_id, samples: [] };
    bucket.samples.push(sample);
    grouped.set(key, bucket);
  }
  return Array.from(grouped.values()).map((bucket) => {
    const total = bucket.samples.length;
    const focused = bucket.samples.filter((sample) => sample.stable_state === "focused").length;
    return {
      student_id: bucket.studentId,
      lesson_id: bucket.lessonId,
      focus_rate: total ? focused / total : 0,
      total_seconds: countActiveSeconds(bucket.samples),
      completed_at: null,
      updated_at: bucket.samples.map((sample) => sample.created_at).filter(Boolean).sort().reverse()[0] ?? null,
    };
  });
}

export async function startStudySessionFromClient(lessonId: string) {
  const userId = await getUserId();
  const { data, error } = await supabase
    .from("study_sessions")
    .insert({ student_id: userId, lesson_id: lessonId })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return { sessionId: data.id as string };
}

export async function flushAttentionSamplesFromClient(sessionId: string, batch: AttentionSampleInput[]) {
  if (!batch.length) return { inserted: 0 };
  const { data: sessionRow, error: sessionError } = await supabase
    .from("study_sessions")
    .select("id, lesson_id, student_id")
    .eq("id", sessionId)
    .maybeSingle();
  if (sessionError) throw new Error(sessionError.message);
  if (!sessionRow) throw new Error("Study session not found.");

  const segmentIds = Array.from(new Set(batch.map((sample) => sample.segment_id)));
  const validSegments = segmentIds.length
    ? await rows<any>(supabase.from("segments").select("id").eq("lesson_id", (sessionRow as any).lesson_id).in("id", segmentIds))
    : [];
  const validIds = new Set(validSegments.map((segment) => segment.id));
  const insertRows = batch
    .filter((sample) => validIds.has(sample.segment_id))
    .map((sample) => ({ ...sample, session_id: sessionId }));
  if (!insertRows.length) return { inserted: 0 };
  const { error } = await supabase.from("attention_samples").insert(insertRows as any);
  if (error) throw new Error(error.message);
  return { inserted: insertRows.length };
}

export type VideoSkipEventInput = {
  from_sec: number;
  to_sec: number;
  skipped_sec: number;
  kind: "forward" | "rewind" | "fast_forward";
  from_segment_id?: string | null;
  to_segment_id?: string | null;
};

export async function flushSkipEventsFromClient(sessionId: string, batch: VideoSkipEventInput[]) {
  if (!batch.length) return { inserted: 0 };
  const userId = await getUserId();
  const { data: sessionRow, error: sessionError } = await supabase
    .from("study_sessions")
    .select("id, lesson_id, student_id")
    .eq("id", sessionId)
    .eq("student_id", userId)
    .maybeSingle();
  if (sessionError) throw new Error(sessionError.message);
  if (!sessionRow) return { inserted: 0 };
  const insertRows = batch.map((ev) => ({
    session_id: sessionId,
    lesson_id: (sessionRow as any).lesson_id,
    student_id: userId,
    from_sec: Math.max(0, Math.floor(ev.from_sec)),
    to_sec: Math.max(0, Math.floor(ev.to_sec)),
    skipped_sec: Math.max(0, Math.floor(ev.skipped_sec)),
    kind: ev.kind,
    from_segment_id: ev.from_segment_id ?? null,
    to_segment_id: ev.to_segment_id ?? null,
  }));
  const { error } = await supabase.from("video_skip_events" as any).insert(insertRows as any);
  if (error) throw new Error(error.message);
  return { inserted: insertRows.length };
}

export async function syncLessonProgressFromClient(sessionId: string) {
  const userId = await getUserId();
  const { data: sessionRow, error: sessionError } = await supabase
    .from("study_sessions")
    .select("id, lesson_id, student_id")
    .eq("id", sessionId)
    .eq("student_id", userId)
    .maybeSingle();
  if (sessionError) throw new Error(sessionError.message);
  if (!sessionRow) return { ok: false, reason: "session_not_found" };

  const lessonId = (sessionRow as any).lesson_id as string;
  const [{ data: lesson }, samples, segments, allSessions] = await Promise.all([
    supabase.from("lessons").select("id, course_id").eq("id", lessonId).maybeSingle(),
    rows<RawAttentionSample>(supabase.from("attention_samples").select("session_id, segment_id, stable_state, second_index, created_at, video_time_sec").eq("session_id", sessionId)),
    rows<any>(supabase.from("segments").select("id, start_sec, end_sec").eq("lesson_id", lessonId)),
    rows<any>(supabase.from("study_sessions").select("id").eq("student_id", userId).eq("lesson_id", lessonId)),
  ]);
  if (!lesson) return { ok: false, reason: "lesson_not_found" };
  const totalSamples = samples.length;
  const focused = samples.filter((sample) => sample.stable_state === "focused").length;
  const focusRate = totalSamples ? focused / totalSamples : 0;
  const totalSeconds = countActiveSeconds(samples);
  const segmentsSeen = new Set(samples.map((sample) => sample.segment_id).filter(Boolean)).size;
  const segmentsTotal = segments.length;

  // Skip events across ALL sessions for this student+lesson (skips accumulate historically).
  const allSessionIds = allSessions.map((s: any) => s.id);
  const skipRows = allSessionIds.length
    ? await rows<any>(supabase.from("video_skip_events" as any).select("skipped_sec, kind, to_segment_id").in("session_id", allSessionIds))
    : [];
  const forwardSkipRows = skipRows.filter((r) => r.kind === "forward" || r.kind === "fast_forward");
  const skippedSeconds = forwardSkipRows.reduce((sum, r) => sum + (r.skipped_sec ?? 0), 0);
  const skippedSegmentIds = new Set(forwardSkipRows.map((r) => r.to_segment_id).filter(Boolean));
  const segmentsSkipped = skippedSegmentIds.size;

  const lessonDurationSec = segments.reduce((max: number, s: any) => Math.max(max, s.end_sec ?? 0), 0);
  const skipRatio = lessonDurationSec > 0 ? skippedSeconds / lessonDurationSec : 0;

  const { data: prev } = await supabase
    .from("lesson_progress")
    .select("segments_seen, focus_rate, total_seconds, completed_at")
    .eq("student_id", userId)
    .eq("lesson_id", lessonId)
    .maybeSingle();

  // Completion gate: ≥90% of segments seen AND forward-skipped <25% of duration.
  const meetsSeenBar = segmentsTotal > 0 && segmentsSeen / segmentsTotal >= 0.9;
  const meetsSkipBar = skipRatio < 0.25;
  const completedAt = (meetsSeenBar && meetsSkipBar)
    ? ((prev as any)?.completed_at ?? new Date().toISOString())
    : ((prev as any)?.completed_at ?? null);

  const { error } = await supabase.from("lesson_progress").upsert({
    student_id: userId,
    lesson_id: lessonId,
    course_id: (lesson as any).course_id,
    segments_seen: Math.max((prev as any)?.segments_seen ?? 0, segmentsSeen),
    segments_total: segmentsTotal,
    focus_rate: totalSamples ? focusRate : ((prev as any)?.focus_rate ?? 0),
    total_seconds: Math.max((prev as any)?.total_seconds ?? 0, totalSeconds),
    completed_at: completedAt,
    segments_skipped: segmentsSkipped,
    skipped_seconds: skippedSeconds,
  } as any, { onConflict: "student_id,lesson_id" });
  if (error) throw new Error(error.message);
  return { ok: true, totalSeconds, focusRate, segmentsSeen, segmentsTotal, segmentsSkipped, skippedSeconds };
}

export async function endStudySessionFromClient(sessionId: string) {
  await syncLessonProgressFromClient(sessionId).catch(() => null);
  const { error } = await supabase
    .from("study_sessions")
    .update({ ended_at: new Date().toISOString() })
    .eq("id", sessionId);
  if (error) throw new Error(error.message);
  return { ok: true };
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
  const [progressRows, lessons, viewStats] = await Promise.all([
    rows<any>(supabase.from("lesson_progress").select("lesson_id, student_id, focus_rate, completed_at, total_seconds").eq("course_id", courseId)),
    rows<any>(supabase.from("lessons").select("id").eq("course_id", courseId)),
    rows<any>(supabase.from("segment_attention_stats" as any).select("segment_id, confused_ratio, overloaded_ratio, stressed_ratio").eq("course_id", courseId)).catch(() => []),
  ]);
  const lessonIds = lessons.map((lesson) => lesson.id);
  const [segments, sessions] = lessonIds.length
    ? await Promise.all([
        rows<any>(supabase.from("segments").select("id, lesson_id").in("lesson_id", lessonIds)),
        rows<StudySessionRow>(supabase.from("study_sessions").select("id, student_id, lesson_id, started_at, ended_at").in("lesson_id", lessonIds)),
      ])
    : [[], []] as [any[], StudySessionRow[]];
  const sessionIds = sessions.map((session) => session.id);
  const samples = sessionIds.length
    ? await rows<RawAttentionSample>(supabase.from("attention_samples").select("session_id, segment_id, stable_state, second_index, created_at, video_time_sec").in("session_id", sessionIds))
    : [];
  const rawProgress = deriveLessonProgressFromSamples(samples, sessions);
  const progressByKey = new Map<string, any>();
  for (const progress of rawProgress) progressByKey.set(`${progress.student_id}:${progress.lesson_id}`, progress);
  for (const progress of progressRows) {
    const key = `${progress.student_id}:${progress.lesson_id}`;
    const raw = progressByKey.get(key);
    progressByKey.set(key, raw ? {
      ...progress,
      focus_rate: progress.focus_rate ?? raw.focus_rate,
      total_seconds: Math.max(progress.total_seconds ?? 0, raw.total_seconds ?? 0),
      updated_at: progress.updated_at ?? raw.updated_at,
    } : progress);
  }
  const progress = Array.from(progressByKey.values());
  const stats = mergeSegmentStats(viewStats, aggregateRawAttention(samples, sessions));
  const hotSegs = new Set(Array.from(stats.values()).filter((s) => (s.confused_ratio + s.overloaded_ratio + s.stressed_ratio) > 0.35).map((s) => s.segment_id));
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
  const [{ data: course }, lessons, enrollments, progressRows, viewStats] = await Promise.all([
    supabase.from("courses").select("id, title, subject, level, cover_url, is_published").eq("id", courseId).single(),
    rows<any>(supabase.from("lessons").select("id, title, order_index, kind").eq("course_id", courseId).order("order_index")),
    rows<any>(supabase.from("enrollments").select("student_id").eq("course_id", courseId)),
    rows<any>(supabase.from("lesson_progress").select("student_id, lesson_id, focus_rate, total_seconds, completed_at, updated_at").eq("course_id", courseId)),
    rows<any>(supabase.from("segment_attention_stats" as any).select("segment_id, confused_ratio, overloaded_ratio, stressed_ratio, student_count").eq("course_id", courseId)).catch(() => []),
  ]);
  const lessonIds = lessons.map((lesson) => lesson.id);
  const [segments, sessions] = lessonIds.length
    ? await Promise.all([
        rows<any>(supabase.from("segments").select("id, lesson_id, order_index, text, page_number, start_sec, end_sec").in("lesson_id", lessonIds)),
        rows<StudySessionRow>(supabase.from("study_sessions").select("id, student_id, lesson_id, started_at, ended_at").in("lesson_id", lessonIds)),
      ])
    : [[], []] as [any[], StudySessionRow[]];
  const sessionIds = sessions.map((session) => session.id);
  const samples = sessionIds.length
    ? await rows<RawAttentionSample>(supabase.from("attention_samples").select("session_id, segment_id, stable_state, second_index, created_at, video_time_sec").in("session_id", sessionIds))
    : [];
  const rawProgress = deriveLessonProgressFromSamples(samples, sessions);
  const progressByKey = new Map<string, any>();
  for (const progress of rawProgress) progressByKey.set(`${progress.student_id}:${progress.lesson_id}`, progress);
  for (const progress of progressRows) {
    const key = `${progress.student_id}:${progress.lesson_id}`;
    const raw = progressByKey.get(key);
    progressByKey.set(key, raw ? {
      ...progress,
      focus_rate: progress.focus_rate ?? raw.focus_rate,
      total_seconds: Math.max(progress.total_seconds ?? 0, raw.total_seconds ?? 0),
      updated_at: progress.updated_at ?? raw.updated_at,
    } : progress);
  }
  const progress = Array.from(progressByKey.values());
  const stats = mergeSegmentStats(viewStats, aggregateRawAttention(samples, sessions));
  const rankedHotspots = Array.from(stats.values())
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
          const stat = stats.get(seg.id);
          const trouble = (stat?.confused_ratio ?? 0) + (stat?.overloaded_ratio ?? 0) + (stat?.stressed_ratio ?? 0);
          return {
            segmentId: seg.id,
            label: segmentLabel(seg),
            troublePct: Math.round(trouble * 100),
            studentCount: stat?.student_count ?? 0,
            sampleCount: stat?.sample_count ?? 0,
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
  const [lessons, enrollmentRows, viewStats] = await Promise.all([
    rows<any>(supabase.from("lessons").select("id, title, order_index, kind").eq("course_id", courseId).order("order_index")),
    rows<any>(supabase.from("enrollments").select("student_id").eq("course_id", courseId)),
    rows<any>(supabase.from("segment_attention_stats" as any).select("*").eq("course_id", courseId)).catch(() => []),
  ]);
  const lessonIds = lessons.map((lesson) => lesson.id);
  const [segments, sessions] = lessonIds.length
    ? await Promise.all([
        rows<any>(supabase.from("segments").select("id, lesson_id, order_index, kind, text, page_number, start_sec, end_sec").in("lesson_id", lessonIds).order("order_index")),
        rows<StudySessionRow>(supabase.from("study_sessions").select("id, student_id, lesson_id, started_at, ended_at").in("lesson_id", lessonIds)),
      ])
    : [[], []] as [any[], StudySessionRow[]];
  const sessionIds = sessions.map((session) => session.id);
  const samples = sessionIds.length
    ? await rows<RawAttentionSample>(supabase.from("attention_samples").select("session_id, segment_id, stable_state, second_index, created_at, video_time_sec").in("session_id", sessionIds))
    : [];
  const stats = Array.from(mergeSegmentStats(viewStats, aggregateRawAttention(samples, sessions)).values());
  return { lessons, segments, stats, enrollmentCount: enrollmentRows.length };
}

export async function getLiveClassroomFromClient(courseId: string) {
  await assertOwnsCourse(courseId);
  const cutoff = new Date(Date.now() - 20 * 1000).toISOString();
  const lessons = await rows<any>(supabase.from("lessons").select("id, title").eq("course_id", courseId));
  const lessonIds = lessons.map((lesson) => lesson.id);
  if (!lessonIds.length) return { students: [], updatedAt: new Date().toISOString() };

  const openSessions = await rows<StudySessionRow>(supabase
    .from("study_sessions")
    .select("id, student_id, lesson_id, started_at, ended_at")
    .in("lesson_id", lessonIds)
    .is("ended_at", null));
  const sessionIds = openSessions.map((session) => session.id);
  if (!sessionIds.length) return { students: [], updatedAt: new Date().toISOString() };

  const samples = await rows<RawAttentionSample>(supabase
    .from("attention_samples")
    .select("session_id, segment_id, stable_state, created_at, video_time_sec")
    .in("session_id", sessionIds)
    .gte("created_at", cutoff)
    .order("created_at", { ascending: false }));
  if (!samples.length) return { students: [], updatedAt: new Date().toISOString() };

  const latestBySession = new Map<string, { state: string; at: string; segmentId: string | null; videoTime: number | null }>();
  const recentStates = new Map<string, string[]>();
  for (const sample of samples) {
    if (!latestBySession.has(sample.session_id)) {
      latestBySession.set(sample.session_id, {
        state: sample.stable_state,
        at: sample.created_at ?? new Date().toISOString(),
        segmentId: sample.segment_id ?? null,
        videoTime: sample.video_time_sec ?? null,
      });
    }
    const arr = recentStates.get(sample.session_id) ?? [];
    if (arr.length < 20) arr.push(sample.stable_state);
    recentStates.set(sample.session_id, arr);
  }

  const segmentIds = Array.from(new Set(samples.map((sample) => sample.segment_id).filter(Boolean))) as string[];
  const studentIds = Array.from(new Set(openSessions.map((session) => session.student_id).filter(Boolean)));
  const [segments, profiles, recentSkips] = await Promise.all([
    segmentIds.length ? rows<any>(supabase.from("segments").select("id, order_index, text, start_sec, end_sec, page_number").in("id", segmentIds)) : [],
    studentIds.length ? rows<any>(supabase.from("profiles").select("user_id, display_name, avatar_url").in("user_id", studentIds)) : [],
    rows<any>(supabase.from("video_skip_events" as any).select("session_id, skipped_sec, kind, created_at").in("session_id", sessionIds).gte("created_at", cutoff)).catch(() => []),
  ]);
  const segmentById = Object.fromEntries(segments.map((segment) => [segment.id, segment]));
  const profileById = Object.fromEntries(profiles.map((profile) => [profile.user_id, profile]));
  const lessonById = Object.fromEntries(lessons.map((lesson) => [lesson.id, lesson]));
  const skipsBySession = new Map<string, { count: number; seconds: number }>();
  for (const s of recentSkips) {
    if (s.kind !== "forward" && s.kind !== "fast_forward") continue;
    const prev = skipsBySession.get(s.session_id) ?? { count: 0, seconds: 0 };
    prev.count += 1;
    prev.seconds += s.skipped_sec ?? 0;
    skipsBySession.set(s.session_id, prev);
  }

  const students = openSessions
    .filter((session) => latestBySession.has(session.id))
    .map((session) => {
      const latest = latestBySession.get(session.id);
      const states = recentStates.get(session.id) ?? [];
      const focused = states.filter((state) => state === "focused").length;
      const segment = latest?.segmentId ? segmentById[latest.segmentId] : null;
      const profile = profileById[session.student_id];
      const skip = skipsBySession.get(session.id);
      return {
        sessionId: session.id,
        studentId: session.student_id,
        displayName: profile?.display_name ?? "Student",
        avatarUrl: profile?.avatar_url ?? null,
        lessonId: session.lesson_id,
        lessonTitle: lessonById[session.lesson_id]?.title ?? "Lesson",
        startedAt: session.started_at,
        state: latest?.state ?? "focused",
        lastSampleAt: latest?.at ?? new Date().toISOString(),
        videoTimeSec: latest?.videoTime ?? null,
        recentStates: states.slice().reverse(),
        recentFocusRate: states.length ? focused / states.length : 0,
        recentSkipCount: skip?.count ?? 0,
        recentSkipSeconds: skip?.seconds ?? 0,
        currentSegment: segment ? {
          id: segment.id,
          label: segmentLabel(segment),
          preview: (segment.text ?? "").slice(0, 140),
        } : null,
      };
    });

  return { students, updatedAt: new Date().toISOString() };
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

export async function getStudentProgressFromClient(courseId: string, studentId: string) {
  await assertOwnsCourse(courseId);

  const [{ data: profile }, lessons, progress, notes] = await Promise.all([
    supabase.from("profiles").select("user_id, display_name, avatar_url").eq("user_id", studentId).maybeSingle(),
    rows<any>(supabase.from("lessons").select("id, title, order_index, kind").eq("course_id", courseId).order("order_index")),
    rows<any>(supabase.from("lesson_progress")
      .select("lesson_id, focus_rate, segments_seen, segments_total, total_seconds, completed_at, updated_at")
      .eq("course_id", courseId).eq("student_id", studentId)),
    rows<any>(supabase.from("student_notes")
      .select("id, body, created_at, teacher_id")
      .eq("course_id", courseId).eq("student_id", studentId)
      .order("created_at", { ascending: false })),
  ]);

  const lessonIds = lessons.map((l) => l.id);
  const segments = lessonIds.length
    ? await rows<any>(supabase.from("segments")
        .select("id, lesson_id, order_index, text, start_sec, end_sec, page_number")
        .in("lesson_id", lessonIds).order("order_index"))
    : [];
  const realSessions = lessonIds.length
    ? await rows<any>(supabase.from("study_sessions")
        .select("id, lesson_id, started_at, ended_at")
        .eq("student_id", studentId).in("lesson_id", lessonIds)
        .order("started_at", { ascending: false }).limit(20))
    : [];

  const sessionIds = realSessions.map((s) => s.id);
  const samples = sessionIds.length
    ? await rows<any>(supabase.from("attention_samples")
        .select("session_id, segment_id, stable_state, confidence, created_at")
        .in("session_id", sessionIds))
    : [];

  const stateCounts = { focused: 0, confused: 0, overloaded: 0, stressed: 0 };
  for (const s of samples) {
    if ((stateCounts as any)[s.stable_state] !== undefined) (stateCounts as any)[s.stable_state]++;
  }

  const lessonById = Object.fromEntries(lessons.map((l) => [l.id, l]));
  const segmentById = Object.fromEntries(segments.map((s) => [s.id, s]));
  const segmentAgg: Record<string, { total: number; focused: number; confused: number; overloaded: number; stressed: number; lastAt: string | null }> = {};
  const sessionAgg: Record<string, { total: number; focused: number; confused: number; overloaded: number; stressed: number; segmentCounts: Record<string, number> }> = {};
  const sessionSegmentAgg: Record<string, Record<string, { total: number; focused: number; confused: number; overloaded: number; stressed: number }>> = {};

  for (const sample of samples) {
    if (sample.segment_id) {
      segmentAgg[sample.segment_id] ||= { total: 0, focused: 0, confused: 0, overloaded: 0, stressed: 0, lastAt: null };
      const row = segmentAgg[sample.segment_id];
      row.total += 1;
      if ((row as any)[sample.stable_state] !== undefined) (row as any)[sample.stable_state] += 1;
      row.lastAt = !row.lastAt || sample.created_at > row.lastAt ? sample.created_at : row.lastAt;
    }
    sessionAgg[sample.session_id] ||= { total: 0, focused: 0, confused: 0, overloaded: 0, stressed: 0, segmentCounts: {} };
    const sess = sessionAgg[sample.session_id];
    sess.total += 1;
    if ((sess as any)[sample.stable_state] !== undefined) (sess as any)[sample.stable_state] += 1;
    if (sample.segment_id) {
      sess.segmentCounts[sample.segment_id] = (sess.segmentCounts[sample.segment_id] ?? 0) + 1;
      sessionSegmentAgg[sample.session_id] ||= {};
      sessionSegmentAgg[sample.session_id][sample.segment_id] ||= { total: 0, focused: 0, confused: 0, overloaded: 0, stressed: 0 };
      const w = sessionSegmentAgg[sample.session_id][sample.segment_id];
      w.total += 1;
      if ((w as any)[sample.stable_state] !== undefined) (w as any)[sample.stable_state] += 1;
    }
  }

  const weakSegments = Object.entries(segmentAgg)
    .map(([segmentId, agg]) => {
      const seg = segmentById[segmentId];
      const lesson = seg ? lessonById[seg.lesson_id] : null;
      const trouble = agg.total ? (agg.confused + agg.overloaded + agg.stressed) / agg.total : 0;
      return {
        segmentId,
        lessonId: seg?.lesson_id ?? null,
        lessonTitle: lesson?.title ?? "Lesson",
        orderIndex: seg?.order_index ?? 0,
        label: segmentLabel(seg),
        preview: (seg?.text ?? "").slice(0, 220),
        samples: agg.total,
        focusPct: agg.total ? Math.round((agg.focused / agg.total) * 100) : 0,
        confusedPct: agg.total ? Math.round((agg.confused / agg.total) * 100) : 0,
        overloadedPct: agg.total ? Math.round((agg.overloaded / agg.total) * 100) : 0,
        stressedPct: agg.total ? Math.round((agg.stressed / agg.total) * 100) : 0,
        troublePct: Math.round(trouble * 100),
        lastAt: agg.lastAt,
      };
    })
    .filter((row) => row.samples >= 2 && row.troublePct >= 25)
    .sort((a, b) => b.troublePct - a.troublePct || b.samples - a.samples)
    .slice(0, 8);

  const sessionReports = realSessions.map((s) => {
    const agg = sessionAgg[s.id] ?? { total: 0, focused: 0, confused: 0, overloaded: 0, stressed: 0, segmentCounts: {} };
    const topSegmentId = Object.entries(agg.segmentCounts).sort((a, b) => (b[1] as number) - (a[1] as number))[0]?.[0] ?? null;
    const topSegment = topSegmentId ? segmentById[topSegmentId] : null;
    const windows = Object.entries(sessionSegmentAgg[s.id] ?? {})
      .map(([segmentId, row]) => {
        const seg = segmentById[segmentId];
        const trouble = row.total ? (row.confused + row.overloaded + row.stressed) / row.total : 0;
        return {
          segmentId,
          label: segmentLabel(seg),
          orderIndex: seg?.order_index ?? 0,
          samples: row.total,
          troublePct: Math.round(trouble * 100),
          focusPct: row.total ? Math.round((row.focused / row.total) * 100) : 0,
          confusedPct: row.total ? Math.round((row.confused / row.total) * 100) : 0,
          overloadedPct: row.total ? Math.round((row.overloaded / row.total) * 100) : 0,
          stressedPct: row.total ? Math.round((row.stressed / row.total) * 100) : 0,
          preview: (seg?.text ?? "").slice(0, 120),
        };
      })
      .sort((a, b) => a.orderIndex - b.orderIndex);
    return {
      id: s.id,
      lessonId: s.lesson_id,
      lessonTitle: lessonById[s.lesson_id]?.title ?? "Lesson",
      startedAt: s.started_at,
      endedAt: s.ended_at,
      sampleCount: agg.total,
      focusPct: agg.total ? Math.round((agg.focused / agg.total) * 100) : 0,
      confusedPct: agg.total ? Math.round((agg.confused / agg.total) * 100) : 0,
      overloadedPct: agg.total ? Math.round((agg.overloaded / agg.total) * 100) : 0,
      stressedPct: agg.total ? Math.round((agg.stressed / agg.total) * 100) : 0,
      windows,
      mainSegment: topSegment ? { id: topSegment.id, label: segmentLabel(topSegment), preview: (topSegment.text ?? "").slice(0, 140) } : null,
    };
  });

  return {
    student: {
      id: studentId,
      displayName: profile?.display_name ?? "Student",
      avatarUrl: profile?.avatar_url ?? null,
    },
    lessons,
    progress,
    sessions: realSessions.map((s) => ({ id: s.id, lessonId: s.lesson_id, startedAt: s.started_at, endedAt: s.ended_at })),
    sessionReports,
    weakSegments,
    stateDistribution: stateCounts,
    notes,
  };
}

export async function upsertStudentNoteFromClient(input: { courseId: string; studentId: string; body: string; noteId?: string }) {
  const userId = await assertOwnsCourse(input.courseId);
  const body = input.body.trim();
  if (!body) throw new Error("Note is empty");
  if (input.noteId) {
    const { error } = await supabase.from("student_notes")
      .update({ body })
      .eq("id", input.noteId).eq("teacher_id", userId);
    if (error) throw new Error(error.message);
    return { id: input.noteId };
  }
  const { data, error } = await supabase.from("student_notes")
    .insert({ course_id: input.courseId, student_id: input.studentId, teacher_id: userId, body })
    .select("id").single();
  if (error) throw new Error(error.message);
  return { id: data.id };
}

export async function deleteStudentNoteFromClient(noteId: string) {
  const userId = await getUserId();
  const { error } = await supabase.from("student_notes").delete().eq("id", noteId).eq("teacher_id", userId);
  if (error) throw new Error(error.message);
  return { ok: true };
}
