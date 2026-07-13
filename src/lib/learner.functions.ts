import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

// ============ Dashboard ============
export const getStudentDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    // Enrollments + course info
    const { data: enrolls } = await supabase
      .from("enrollments")
      .select("course_id, created_at, courses:course_id(id, title, description, subject, level, cover_url, teacher_id)")
      .order("created_at", { ascending: false });
    const enrolments = (enrolls ?? []) as any[];

    const teacherIds = Array.from(new Set(enrolments.map((e) => e.courses?.teacher_id).filter(Boolean)));
    let teacherNames: Record<string, string | null> = {};
    if (teacherIds.length) {
      const { data: profs } = await supabase.from("profiles")
        .select("user_id, display_name").in("user_id", teacherIds);
      teacherNames = Object.fromEntries((profs ?? []).map((p: any) => [p.user_id, p.display_name]));
    }

    const courseIds = enrolments.map((e) => e.course_id);

    const { data: requestRows } = await supabase
      .from("enrollment_requests" as any)
      .select("id, course_id, transaction_id, status, reviewed_at, created_at")
      .order("created_at", { ascending: false })
      .limit(20);
    const requestCourseIds = Array.from(new Set(((requestRows ?? []) as any[]).map((r) => r.course_id)));
    const { data: requestCourses } = requestCourseIds.length
      ? await supabase.from("classroom_search" as any)
          .select("id, title, teacher_name, subject, level")
          .in("id", requestCourseIds)
      : { data: [] };
    const requestCourseById = Object.fromEntries(((requestCourses ?? []) as any[]).map((c) => [c.id, c]));

    // Lessons for enrolled courses
    let lessonsByCourse: Record<string, any[]> = {};
    if (courseIds.length) {
      const { data: lessons } = await supabase.from("lessons")
        .select("id, title, course_id, order_index, kind")
        .in("course_id", courseIds).order("order_index");
      (lessons ?? []).forEach((l: any) => { (lessonsByCourse[l.course_id] ||= []).push(l); });
    }

    // Progress
    const { data: progressRows } = await supabase.from("lesson_progress")
      .select("lesson_id, course_id, segments_seen, segments_total, focus_rate, total_seconds, completed_at, updated_at")
      .eq("student_id", userId);
    const progressByLesson: Record<string, any> = {};
    (progressRows ?? []).forEach((p: any) => { progressByLesson[p.lesson_id] = p; });

    // Classroom cards
    const classrooms = enrolments.map((e) => {
      const lessons = lessonsByCourse[e.course_id] ?? [];
      let completed = 0, focusSum = 0, focusN = 0;
      for (const l of lessons) {
        const p = progressByLesson[l.id];
        if (p?.completed_at) completed++;
        if (p) { focusSum += p.focus_rate; focusN++; }
      }
      const nextLesson = lessons.find((l) => !progressByLesson[l.id]?.completed_at) ?? lessons[0];
      return {
        course: { ...e.courses, teacher_name: teacherNames[e.courses?.teacher_id] ?? null },
        totalLessons: lessons.length,
        completedLessons: completed,
        avgFocus: focusN > 0 ? focusSum / focusN : null,
        nextLesson: nextLesson ? { id: nextLesson.id, title: nextLesson.title } : null,
      };
    });

    // Continue-learning: most recent progress that isn't complete
    const continueP = (progressRows ?? [])
      .filter((p: any) => !p.completed_at)
      .sort((a: any, b: any) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())[0];
    let continueCard = null as any;
    if (continueP) {
      const { data: l } = await supabase.from("lessons")
        .select("id, title, course_id, kind").eq("id", continueP.lesson_id).maybeSingle();
      if (l) {
        const course = enrolments.find((e) => e.course_id === l.course_id)?.courses;
        continueCard = {
          lesson: l,
          courseTitle: course?.title ?? "",
          percent: continueP.segments_total > 0
            ? Math.round(100 * continueP.segments_seen / continueP.segments_total) : 0,
        };
      }
    }

    // Weekly stats — last 7 days
    const sevenAgo = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
    const { data: recentSessions } = await supabase.from("study_sessions")
      .select("id, started_at, ended_at").eq("student_id", userId).gte("started_at", sevenAgo);
    const sessionIds = (recentSessions ?? []).map((s: any) => s.id);
    let weekSamples: any[] = [];
    if (sessionIds.length) {
      const { data: samp } = await supabase.from("attention_samples")
        .select("session_id, stable_state, created_at").in("session_id", sessionIds);
      weekSamples = samp ?? [];
    }
    const dayBuckets: Record<string, { seconds: number; focused: number; total: number }> = {};
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 24 * 3600 * 1000).toISOString().slice(0, 10);
      dayBuckets[d] = { seconds: 0, focused: 0, total: 0 };
    }
    for (const s of weekSamples) {
      const d = new Date(s.created_at).toISOString().slice(0, 10);
      if (!dayBuckets[d]) continue;
      dayBuckets[d].seconds += 1;
      dayBuckets[d].total += 1;
      if (s.stable_state === "focused") dayBuckets[d].focused += 1;
    }
    const sparkline = Object.entries(dayBuckets).map(([day, v]) => ({
      day, minutes: Math.round(v.seconds / 60),
      focusRate: v.total > 0 ? v.focused / v.total : 0,
    }));
    const weekMinutes = sparkline.reduce((a, b) => a + b.minutes, 0);
    const weekFocusTotal = weekSamples.length;
    const weekFocusHits = weekSamples.filter((s) => s.stable_state === "focused").length;
    const weekFocusRate = weekFocusTotal > 0 ? weekFocusHits / weekFocusTotal : 0;

    // Streak
    const { data: allSessions } = await supabase.from("study_sessions")
      .select("id, started_at").eq("student_id", userId)
      .gte("started_at", new Date(Date.now() - 60 * 24 * 3600 * 1000).toISOString())
      .order("started_at", { ascending: false });
    const allSessionIds = (allSessions ?? []).map((s: any) => s.id);
    const { data: streakSamples } = allSessionIds.length
      ? await supabase.from("attention_samples").select("session_id").in("session_id", allSessionIds)
      : { data: [] };
    const samplesBySession = new Map<string, number>();
    for (const sample of streakSamples ?? []) {
      samplesBySession.set(sample.session_id, (samplesBySession.get(sample.session_id) ?? 0) + 1);
    }
    const samplesByDay = new Map<string, number>();
    for (const s of allSessions ?? []) {
      const day = new Date(s.started_at).toISOString().slice(0, 10);
      samplesByDay.set(day, (samplesByDay.get(day) ?? 0) + (samplesBySession.get(s.id) ?? 0));
    }
    const daySet = new Set(Array.from(samplesByDay.entries()).filter(([, samples]) => samples >= 300).map(([day]) => day));
    let streak = 0;
    for (let i = 0; i < 60; i++) {
      const d = new Date(Date.now() - i * 24 * 3600 * 1000).toISOString().slice(0, 10);
      if (daySet.has(d)) streak++;
      else if (i > 0) break;
    }

    // Review queue
    const { data: due } = await supabase.from("review_items")
      .select("id, segment_id, lesson_id, course_id, difficulty, due_at")
      .eq("student_id", userId).eq("archived", false)
      .lte("due_at", new Date().toISOString())
      .order("difficulty", { ascending: false }).limit(5);
    const reviewCount = (due ?? []).length;

    // Achievements
    const { data: achievements } = await supabase.from("achievements")
      .select("code, meta, unlocked_at").eq("student_id", userId)
      .order("unlocked_at", { ascending: false }).limit(12);

    return {
      classrooms, continueCard, sparkline,
      week: { minutes: weekMinutes, sessions: (recentSessions ?? []).length, focusRate: weekFocusRate },
      streak, reviewCount, achievements: achievements ?? [],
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
  });

// ============ Classroom detail ============
export const getClassroomDetail = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string }) => z.object({ courseId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: course } = await supabase.from("courses")
      .select("id, title, description, subject, level, cover_url, teacher_id")
      .eq("id", data.courseId).maybeSingle();
    if (!course) throw new Error("Course not found");
    const { data: profile } = await supabase.from("profiles")
      .select("display_name").eq("user_id", course.teacher_id).maybeSingle();
    const { data: lessons } = await supabase.from("lessons")
      .select("id, title, order_index, kind")
      .eq("course_id", data.courseId).order("order_index");
    const { data: prog } = await supabase.from("lesson_progress")
      .select("lesson_id, segments_seen, segments_total, focus_rate, total_seconds, completed_at")
      .eq("student_id", userId).eq("course_id", data.courseId);
    const progressByLesson: Record<string, any> = {};
    (prog ?? []).forEach((p: any) => { progressByLesson[p.lesson_id] = p; });
    return {
      course: { ...course, teacher_name: profile?.display_name ?? "Instructor" },
      lessons: (lessons ?? []).map((l: any) => ({ ...l, progress: progressByLesson[l.id] ?? null })),
    };
  });

// ============ Session summary ============
export const getSessionSummary = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { sessionId: string }) => z.object({ sessionId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: sess } = await supabase.from("study_sessions")
      .select("id, lesson_id, started_at, ended_at").eq("id", data.sessionId).maybeSingle();
    if (!sess) throw new Error("Session not found");
    const { data: samples } = await supabase.from("attention_samples")
      .select("segment_id, stable_state").eq("session_id", data.sessionId);
    const rows = samples ?? [];
    const total = rows.length;
    const focused = rows.filter((r: any) => r.stable_state === "focused").length;
    const focusRate = total > 0 ? focused / total : 0;

    const perSeg: Record<string, { total: number; hard: number }> = {};
    for (const r of rows as any[]) {
      const k = r.segment_id as string;
      perSeg[k] ||= { total: 0, hard: 0 };
      perSeg[k].total++;
      if (r.stable_state === "confused" || r.stable_state === "overloaded" || r.stable_state === "stressed") perSeg[k].hard++;
    }
    const hardest = Object.entries(perSeg)
      .filter(([, v]) => v.total >= 3)
      .sort((a, b) => (b[1].hard / b[1].total) - (a[1].hard / a[1].total))[0];
    let hardestSegment: any = null;
    if (hardest) {
      const { data: seg } = await supabase.from("segments")
        .select("id, text, page_number, start_sec").eq("id", hardest[0]).maybeSingle();
      hardestSegment = seg;
    }

    const { data: prog } = await supabase.from("lesson_progress")
      .select("segments_seen, segments_total, completed_at")
      .eq("student_id", userId).eq("lesson_id", sess.lesson_id).maybeSingle();

    const { data: recentAch } = await supabase.from("achievements")
      .select("code, meta, unlocked_at").eq("student_id", userId)
      .gte("unlocked_at", sess.started_at ?? new Date(Date.now() - 3600e3).toISOString())
      .order("unlocked_at", { ascending: false });

    const durMin = Math.round(total / 60);

    return {
      focusRate, totalSamples: total, durMin,
      segmentsSeen: prog?.segments_seen ?? 0,
      segmentsTotal: prog?.segments_total ?? 0,
      completed: !!prog?.completed_at,
      hardestSegment,
      unlockedAchievements: recentAch ?? [],
    };
  });

// ============ Review pack ============
export const getReviewPack = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { limit?: number }) => z.object({ limit: z.number().int().min(1).max(20).optional() }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: items } = await supabase.from("review_items")
      .select("id, segment_id, lesson_id, course_id, difficulty, due_at")
      .eq("student_id", userId).eq("archived", false)
      .lte("due_at", new Date().toISOString())
      .order("difficulty", { ascending: false }).limit(data.limit ?? 8);
    const rows = items ?? [];
    if (rows.length === 0) return { items: [] };
    const segIds = rows.map((r: any) => r.segment_id);
    const lessonIds = Array.from(new Set(rows.map((r: any) => r.lesson_id)));
    const [{ data: segs }, { data: lessons }] = await Promise.all([
      supabase.from("segments").select("id, text, page_number, start_sec, order_index").in("id", segIds),
      supabase.from("lessons").select("id, title, course_id").in("id", lessonIds),
    ]);
    const segById: Record<string, any> = Object.fromEntries((segs ?? []).map((s: any) => [s.id, s]));
    const lessById: Record<string, any> = Object.fromEntries((lessons ?? []).map((l: any) => [l.id, l]));
    return {
      items: rows.map((r: any) => ({
        id: r.id, difficulty: r.difficulty,
        segment: segById[r.segment_id],
        lesson: lessById[r.lesson_id],
      })),
    };
  });

export const markReviewed = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { reviewItemId: string; gotIt: boolean }) =>
    z.object({ reviewItemId: z.string().uuid(), gotIt: z.boolean() }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: item } = await supabase.from("review_items")
      .select("interval_days, streak").eq("id", data.reviewItemId)
      .eq("student_id", userId).maybeSingle();
    if (!item) throw new Error("Not found");
    let newInterval = item.interval_days;
    let newStreak = item.streak;
    let archived = false;
    if (data.gotIt) {
      newStreak = item.streak + 1;
      newInterval = Math.min(60, Math.max(1, Math.round(item.interval_days * 2.2)));
      if (newStreak >= 3) archived = true;
    } else {
      newStreak = 0;
      newInterval = 1;
    }
    const dueAt = new Date(Date.now() + newInterval * 24 * 3600 * 1000).toISOString();
    await supabase.from("review_items").update({
      interval_days: newInterval, streak: newStreak, archived,
      due_at: dueAt, last_reviewed_at: new Date().toISOString(),
    }).eq("id", data.reviewItemId);
    return { ok: true, archived };
  });
