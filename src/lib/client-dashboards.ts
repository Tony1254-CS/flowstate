import { supabase } from "@/integrations/supabase/client";
import { getStudentDashboard } from "./learner.functions";
import { getTeacherDashboard } from "./teacher.functions";

type StudentDashboard = Awaited<ReturnType<typeof getStudentDashboard>>;
type TeacherDashboard = Awaited<ReturnType<typeof getTeacherDashboard>>;

async function getUserId() {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("Please sign in again.");
  return data.user.id;
}

export async function getStudentDashboardResilient(): Promise<StudentDashboard> {
  try {
    return await getStudentDashboard();
  } catch {
    return getStudentDashboardFromClient();
  }
}

export async function getTeacherDashboardResilient(): Promise<TeacherDashboard> {
  try {
    return await getTeacherDashboard();
  } catch {
    return getTeacherDashboardFromClient();
  }
}

async function getStudentDashboardFromClient(): Promise<StudentDashboard> {
  const userId = await getUserId();

  const { data: enrolls } = await supabase
    .from("enrollments")
    .select("course_id, created_at, courses:course_id(id, title, description, subject, level, cover_url, teacher_id)")
    .eq("student_id", userId)
    .order("created_at", { ascending: false });
  const enrolments = (enrolls ?? []) as any[];

  const teacherIds = Array.from(new Set(enrolments.map((e) => e.courses?.teacher_id).filter(Boolean)));
  const { data: profs } = teacherIds.length
    ? await supabase.from("profiles").select("user_id, display_name").in("user_id", teacherIds)
    : { data: [] };
  const teacherNames = Object.fromEntries(((profs ?? []) as any[]).map((p) => [p.user_id, p.display_name]));

  const courseIds = enrolments.map((e) => e.course_id);
  const { data: requestRows } = await supabase
    .from("enrollment_requests" as any)
    .select("id, course_id, transaction_id, status, reviewed_at, created_at")
    .eq("student_id", userId)
    .order("created_at", { ascending: false })
    .limit(20);

  const requestCourseIds = Array.from(new Set(((requestRows ?? []) as any[]).map((r) => r.course_id)));
  const { data: requestCourses } = requestCourseIds.length
    ? await supabase.from("classroom_search" as any).select("id, title, teacher_name, subject, level").in("id", requestCourseIds)
    : { data: [] };
  const requestCourseById = Object.fromEntries(((requestCourses ?? []) as any[]).map((c) => [c.id, c]));

  const { data: lessons } = courseIds.length
    ? await supabase.from("lessons").select("id, title, course_id, order_index, kind").in("course_id", courseIds).order("order_index")
    : { data: [] };
  const lessonsByCourse: Record<string, any[]> = {};
  (lessons ?? []).forEach((l: any) => { (lessonsByCourse[l.course_id] ||= []).push(l); });

  const { data: progressRows } = courseIds.length
    ? await supabase
        .from("lesson_progress")
        .select("lesson_id, course_id, segments_seen, segments_total, focus_rate, total_seconds, completed_at, updated_at")
        .eq("student_id", userId)
    : { data: [] };
  const progressByLesson: Record<string, any> = {};
  (progressRows ?? []).forEach((p: any) => { progressByLesson[p.lesson_id] = p; });

  const classrooms = enrolments.map((e) => {
    const classroomLessons = lessonsByCourse[e.course_id] ?? [];
    let completed = 0;
    let focusSum = 0;
    let focusN = 0;
    for (const lesson of classroomLessons) {
      const progress = progressByLesson[lesson.id];
      if (progress?.completed_at) completed++;
      if (progress) {
        focusSum += progress.focus_rate;
        focusN++;
      }
    }
    const nextLesson = classroomLessons.find((lesson) => !progressByLesson[lesson.id]?.completed_at) ?? classroomLessons[0];
    return {
      course: { ...e.courses, teacher_name: teacherNames[e.courses?.teacher_id] ?? null },
      totalLessons: classroomLessons.length,
      completedLessons: completed,
      avgFocus: focusN > 0 ? focusSum / focusN : null,
      nextLesson: nextLesson ? { id: nextLesson.id, title: nextLesson.title } : null,
    };
  });

  const continueP = (progressRows ?? [])
    .filter((p: any) => !p.completed_at)
    .sort((a: any, b: any) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())[0];
  let continueCard = null as any;
  if (continueP) {
    const lesson = (lessons ?? []).find((l: any) => l.id === continueP.lesson_id);
    if (lesson) {
      const course = enrolments.find((e) => e.course_id === lesson.course_id)?.courses;
      continueCard = {
        lesson: { id: lesson.id, title: lesson.title, course_id: lesson.course_id, kind: lesson.kind },
        courseTitle: course?.title ?? "",
        percent: continueP.segments_total > 0 ? Math.round((100 * continueP.segments_seen) / continueP.segments_total) : 0,
      };
    }
  }

  const sevenAgo = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
  const { data: recentSessions } = await supabase
    .from("study_sessions")
    .select("id, started_at, ended_at")
    .eq("student_id", userId)
    .gte("started_at", sevenAgo);
  const sessionIds = (recentSessions ?? []).map((s: any) => s.id);
  const { data: weekSamples } = sessionIds.length
    ? await supabase.from("attention_samples").select("session_id, stable_state, created_at").in("session_id", sessionIds)
    : { data: [] };

  const dayBuckets: Record<string, { seconds: number; focused: number; total: number }> = {};
  for (let i = 6; i >= 0; i--) {
    const day = new Date(Date.now() - i * 24 * 3600 * 1000).toISOString().slice(0, 10);
    dayBuckets[day] = { seconds: 0, focused: 0, total: 0 };
  }
  for (const sample of weekSamples ?? []) {
    const day = new Date((sample as any).created_at).toISOString().slice(0, 10);
    if (!dayBuckets[day]) continue;
    dayBuckets[day].seconds += 1;
    dayBuckets[day].total += 1;
    if ((sample as any).stable_state === "focused") dayBuckets[day].focused += 1;
  }
  const sparkline = Object.entries(dayBuckets).map(([day, v]) => ({
    day,
    minutes: Math.round(v.seconds / 60),
    focusRate: v.total > 0 ? v.focused / v.total : 0,
  }));
  const weekMinutes = sparkline.reduce((a, b) => a + b.minutes, 0);
  const weekFocusTotal = (weekSamples ?? []).length;
  const weekFocusHits = (weekSamples ?? []).filter((s: any) => s.stable_state === "focused").length;

  const { data: allSessions } = await supabase
    .from("study_sessions")
    .select("started_at")
    .eq("student_id", userId)
    .gte("started_at", new Date(Date.now() - 60 * 24 * 3600 * 1000).toISOString())
    .order("started_at", { ascending: false });
  const daySet = new Set((allSessions ?? []).map((s: any) => new Date(s.started_at).toISOString().slice(0, 10)));
  let streak = 0;
  for (let i = 0; i < 60; i++) {
    const day = new Date(Date.now() - i * 24 * 3600 * 1000).toISOString().slice(0, 10);
    if (daySet.has(day)) streak++;
    else if (i > 0) break;
  }

  const { data: due } = await supabase
    .from("review_items")
    .select("id")
    .eq("student_id", userId)
    .eq("archived", false)
    .lte("due_at", new Date().toISOString())
    .limit(5);
  const { data: achievements } = await supabase
    .from("achievements")
    .select("code, meta, unlocked_at")
    .eq("student_id", userId)
    .order("unlocked_at", { ascending: false })
    .limit(12);

  return {
    classrooms,
    continueCard,
    sparkline,
    week: { minutes: weekMinutes, sessions: (recentSessions ?? []).length, focusRate: weekFocusTotal > 0 ? weekFocusHits / weekFocusTotal : 0 },
    streak,
    reviewCount: (due ?? []).length,
    achievements: achievements ?? [],
    accessRequests: ((requestRows ?? []) as any[]).map((r) => ({
      id: r.id,
      courseId: r.course_id,
      transactionId: r.transaction_id,
      status: r.status,
      reviewedAt: r.reviewed_at,
      createdAt: r.created_at,
      course: requestCourseById[r.course_id] ?? null,
    })),
  };
}

async function getTeacherDashboardFromClient(): Promise<TeacherDashboard> {
  const userId = await getUserId();
  const since7 = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();

  const { data: courses } = await supabase
    .from("courses")
    .select("id, title, subject, level, is_published, cover_url, created_at")
    .eq("teacher_id", userId)
    .order("created_at", { ascending: false });
  const teacherCourses = (courses ?? []) as any[];
  const courseIds = teacherCourses.map((c) => c.id);

  if (!courseIds.length) {
    return {
      courses: [],
      kpis: { activeStudents7d: 0, studyMinutes7d: 0, avgFocus7d: 0, hotspots: 0, lessonsPublished: 0 },
      liveNow: [],
      needsAttention: [],
      perCourse: [],
    };
  }

  const [{ data: lessons }, { data: enrollments }, { data: progress }, { data: hotspots }] = await Promise.all([
    supabase.from("lessons").select("id, course_id, title, order_index").in("course_id", courseIds),
    supabase.from("enrollments").select("course_id, student_id, created_at").in("course_id", courseIds),
    supabase.from("lesson_progress").select("course_id, lesson_id, student_id, focus_rate, total_seconds, updated_at, completed_at").in("course_id", courseIds).gte("updated_at", since7),
    supabase.from("segment_attention_stats").select("segment_id, course_id, confused_ratio, overloaded_ratio, stressed_ratio, student_count").in("course_id", courseIds),
  ]);

  const lessonRows = (lessons ?? []) as any[];
  const enrollmentRows = (enrollments ?? []) as any[];
  const progressRows = (progress ?? []) as any[];
  const hotspotRows = (hotspots ?? []) as any[];

  const trouble = hotspotRows.filter((h) => (h.confused_ratio + h.overloaded_ratio + h.stressed_ratio) > 0.35);
  const activeStudents7d = new Set(progressRows.map((p) => p.student_id)).size;
  const studyMinutes7d = Math.round(progressRows.reduce((sum, p) => sum + (p.total_seconds || 0), 0) / 60);
  const avgFocus7d = progressRows.length
    ? Math.round((progressRows.reduce((sum, p) => sum + (p.focus_rate || 0), 0) / progressRows.length) * 100)
    : 0;

  const perCourse = teacherCourses.map((course) => {
    const courseLessons = lessonRows.filter((l) => l.course_id === course.id);
    const courseEnrollments = enrollmentRows.filter((e) => e.course_id === course.id);
    const courseProgress = progressRows.filter((p) => p.course_id === course.id);
    const minutes = Math.round(courseProgress.reduce((sum, p) => sum + (p.total_seconds || 0), 0) / 60);
    const focus = courseProgress.length
      ? Math.round((courseProgress.reduce((sum, p) => sum + (p.focus_rate || 0), 0) / courseProgress.length) * 100)
      : null;
    return {
      ...course,
      enrolled: courseEnrollments.length,
      lessonCount: courseLessons.length,
      avgFocus: focus,
      minutes,
    };
  });

  const needsAttention = [
    ...trouble.slice(0, 3).map((h) => ({
      kind: "hotspot" as const,
      courseId: h.course_id,
      message: "A lesson segment is showing elevated confusion or stress.",
    })),
    ...teacherCourses
      .filter((c) => !c.is_published)
      .slice(0, 2)
      .map((c) => ({ kind: "draft" as const, courseId: c.id, message: `${c.title} is still a draft.` })),
  ];

  return {
    courses: teacherCourses,
    kpis: {
      activeStudents7d,
      studyMinutes7d,
      avgFocus7d,
      hotspots: trouble.length,
      lessonsPublished: lessonRows.length,
    },
    liveNow: [],
    needsAttention,
    perCourse,
  };
}
