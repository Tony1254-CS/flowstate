import { supabase } from "@/integrations/supabase/client";

type StudentDashboard = {
  classrooms: any[];
  continueCard: any | null;
  sparkline: { day: string; minutes: number; focusRate: number }[];
  week: { minutes: number; sessions: number; focusRate: number };
  streak: number;
  reviewCount: number;
  achievements: any[];
  accessRequests: any[];
};

type TeacherDashboard = {
  courses: any[];
  kpis: { activeStudents7d: number; studyMinutes7d: number; avgFocus7d: number; hotspots: number; lessonsPublished: number };
  liveNow: any[];
  needsAttention: any[];
  perCourse: any[];
};

const emptyStudentDashboard = (): StudentDashboard => ({
  classrooms: [],
  continueCard: null,
  sparkline: lastSevenDays().map((day) => ({ day, minutes: 0, focusRate: 0 })),
  week: { minutes: 0, sessions: 0, focusRate: 0 },
  streak: 0,
  reviewCount: 0,
  achievements: [],
  accessRequests: [],
}) as StudentDashboard;

const emptyTeacherDashboard = (): TeacherDashboard => ({
  courses: [],
  kpis: { activeStudents7d: 0, studyMinutes7d: 0, avgFocus7d: 0, hotspots: 0, lessonsPublished: 0 },
  liveNow: [],
  needsAttention: [],
  perCourse: [],
}) as TeacherDashboard;

function lastSevenDays() {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.now() - (6 - i) * 24 * 3600 * 1000);
    return d.toISOString().slice(0, 10);
  });
}

async function rows<T = any>(query: PromiseLike<{ data: T[] | null; error?: { message?: string } | null }>): Promise<T[]> {
  try {
    const { data, error } = await query;
    if (error) return [];
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

async function getUserId() {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("Please sign in again.");
  return data.user.id;
}

export async function getStudentDashboardResilient(): Promise<StudentDashboard> {
  return getStudentDashboardFromClient();
}

export async function getTeacherDashboardResilient(): Promise<TeacherDashboard> {
  return getTeacherDashboardFromClient();
}

async function getStudentDashboardFromClient(): Promise<StudentDashboard> {
  let userId: string;
  try {
    userId = await getUserId();
  } catch {
    return emptyStudentDashboard();
  }

  try {
  const enrolls = await rows<any>(supabase
    .from("enrollments")
    .select("course_id, created_at, courses:course_id(id, title, description, subject, level, cover_url, teacher_id)")
    .eq("student_id", userId)
    .order("created_at", { ascending: false }));
  const enrolments = enrolls as any[];

  const teacherIds = Array.from(new Set(enrolments.map((e) => e.courses?.teacher_id).filter(Boolean)));
  const profs = teacherIds.length
    ? await rows<any>(supabase.from("profiles").select("user_id, display_name").in("user_id", teacherIds))
    : [];
  const teacherNames = Object.fromEntries(profs.map((p) => [p.user_id, p.display_name]));

  const courseIds = enrolments.map((e) => e.course_id).filter(Boolean);
  const requestRows = await rows<any>(supabase
    .from("enrollment_requests" as any)
    .select("id, course_id, transaction_id, status, reviewed_at, created_at")
    .eq("student_id", userId)
    .order("created_at", { ascending: false })
    .limit(20));

  const requestCourseIds = Array.from(new Set(requestRows.map((r) => r.course_id).filter(Boolean)));
  const requestCourses = requestCourseIds.length
    ? await rows<any>(supabase.from("classroom_search" as any).select("id, title, teacher_name, subject, level").in("id", requestCourseIds))
    : [];
  const requestCourseById = Object.fromEntries(requestCourses.map((c) => [c.id, c]));

  const lessons = courseIds.length
    ? await rows<any>(supabase.from("lessons").select("id, title, course_id, order_index, kind").in("course_id", courseIds).order("order_index"))
    : [];
  const lessonsByCourse: Record<string, any[]> = {};
  lessons.forEach((l: any) => { (lessonsByCourse[l.course_id] ||= []).push(l); });

  const progressRows = courseIds.length
    ? await rows<any>(supabase
        .from("lesson_progress")
        .select("lesson_id, course_id, segments_seen, segments_total, focus_rate, total_seconds, completed_at, updated_at")
        .eq("student_id", userId))
    : [];
  const progressByLesson: Record<string, any> = {};
  progressRows.forEach((p: any) => { progressByLesson[p.lesson_id] = p; });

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
      course: { id: e.course_id, title: "Classroom", ...(e.courses ?? {}), teacher_name: teacherNames[e.courses?.teacher_id] ?? null },
      totalLessons: classroomLessons.length,
      completedLessons: completed,
      avgFocus: focusN > 0 ? focusSum / focusN : null,
      nextLesson: nextLesson ? { id: nextLesson.id, title: nextLesson.title } : null,
    };
  });

  const continueP = progressRows
    .filter((p: any) => !p.completed_at)
    .sort((a: any, b: any) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())[0];
  let continueCard = null as any;
  if (continueP) {
    const lesson = lessons.find((l: any) => l.id === continueP.lesson_id);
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
  const recentSessions = await rows<any>(supabase
    .from("study_sessions")
    .select("id, started_at, ended_at")
    .eq("student_id", userId)
    .gte("started_at", sevenAgo));
  const sessionIds = recentSessions.map((s: any) => s.id).filter(Boolean);
  const weekSamples = sessionIds.length
    ? await rows<any>(supabase.from("attention_samples").select("session_id, stable_state, created_at").in("session_id", sessionIds))
    : [];

  const dayBuckets: Record<string, { seconds: number; focused: number; total: number }> = {};
  for (const day of lastSevenDays()) {
    dayBuckets[day] = { seconds: 0, focused: 0, total: 0 };
  }
  for (const sample of weekSamples) {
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
  const weekFocusTotal = weekSamples.length;
  const weekFocusHits = weekSamples.filter((s: any) => s.stable_state === "focused").length;

  const allSessions = await rows<any>(supabase
    .from("study_sessions")
    .select("id, started_at")
    .eq("student_id", userId)
    .gte("started_at", new Date(Date.now() - 60 * 24 * 3600 * 1000).toISOString())
    .order("started_at", { ascending: false }));
  const allSessionIds = allSessions.map((s: any) => s.id).filter(Boolean);
  const streakSamples = allSessionIds.length
    ? await rows<any>(supabase.from("attention_samples").select("session_id").in("session_id", allSessionIds))
    : [];
  const samplesBySession = new Map<string, number>();
  for (const sample of streakSamples) samplesBySession.set(sample.session_id, (samplesBySession.get(sample.session_id) ?? 0) + 1);
  const samplesByDay = new Map<string, number>();
  for (const s of allSessions) {
    const day = new Date(s.started_at).toISOString().slice(0, 10);
    samplesByDay.set(day, (samplesByDay.get(day) ?? 0) + (samplesBySession.get(s.id) ?? 0));
  }
  const daySet = new Set(Array.from(samplesByDay.entries()).filter(([, samples]) => samples >= 300).map(([day]) => day));
  let streak = 0;
  for (let i = 0; i < 60; i++) {
    const day = new Date(Date.now() - i * 24 * 3600 * 1000).toISOString().slice(0, 10);
    if (daySet.has(day)) streak++;
    else if (i > 0) break;
  }

  const due = await rows<any>(supabase
    .from("review_items")
    .select("id")
    .eq("student_id", userId)
    .eq("archived", false)
    .lte("due_at", new Date().toISOString())
    .limit(5));
  const achievements = await rows<any>(supabase
    .from("achievements")
    .select("code, meta, unlocked_at")
    .eq("student_id", userId)
    .order("unlocked_at", { ascending: false })
    .limit(12));

  return {
    classrooms,
    continueCard,
    sparkline,
    week: { minutes: weekMinutes, sessions: recentSessions.length, focusRate: weekFocusTotal > 0 ? weekFocusHits / weekFocusTotal : 0 },
    streak,
    reviewCount: due.length,
    achievements,
    accessRequests: requestRows.map((r) => ({
      id: r.id,
      courseId: r.course_id,
      transactionId: r.transaction_id,
      status: r.status,
      reviewedAt: r.reviewed_at,
      createdAt: r.created_at,
      course: requestCourseById[r.course_id] ?? null,
    })),
  };
  } catch {
    return emptyStudentDashboard();
  }
}

async function getTeacherDashboardFromClient(): Promise<TeacherDashboard> {
  let userId: string;
  try {
    userId = await getUserId();
  } catch {
    return emptyTeacherDashboard();
  }
  const since7 = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();

  try {
  const teacherCourses = await rows<any>(supabase
    .from("courses")
    .select("id, title, subject, level, is_published, cover_url, created_at")
    .eq("teacher_id", userId)
    .order("created_at", { ascending: false }));
  const courseIds = teacherCourses.map((c) => c.id);

  if (!courseIds.length) {
    return emptyTeacherDashboard();
  }

  const [lessonRows, enrollmentRows, progressRows, hotspotRows] = await Promise.all([
    rows<any>(supabase.from("lessons").select("id, course_id, title, order_index").in("course_id", courseIds)),
    rows<any>(supabase.from("enrollments").select("course_id, student_id, created_at").in("course_id", courseIds)),
    rows<any>(supabase.from("lesson_progress").select("course_id, lesson_id, student_id, focus_rate, total_seconds, updated_at, completed_at").in("course_id", courseIds).gte("updated_at", since7)),
    rows<any>(supabase.from("segment_attention_stats").select("segment_id, course_id, confused_ratio, overloaded_ratio, stressed_ratio, student_count").in("course_id", courseIds)),
  ]);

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
  } catch {
    return emptyTeacherDashboard();
  }
}
