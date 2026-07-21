import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

/**
 * Teacher-side analytics + AI helpers.
 * All functions assume the caller is authenticated. RLS scopes rows to
 * courses whose teacher_id = auth.uid().
 */

// ---------- helpers ----------

async function assertOwnsCourse(supabase: any, userId: string, courseId: string) {
  const { data, error } = await supabase
    .from("courses").select("id, teacher_id").eq("id", courseId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data || data.teacher_id !== userId) throw new Error("Not your classroom");
}

function daysAgoIso(n: number) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

// ==================== 1. TEACHER HOME — command center ====================

export const getTeacherDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const since7 = daysAgoIso(7);
    const liveSince = new Date(Date.now() - 90 * 1000).toISOString();

    // 1. Teacher's courses
    const { data: courses } = await supabase
      .from("courses")
      .select("id, title, subject, level, is_published, cover_url, created_at")
      .eq("teacher_id", userId)
      .order("created_at", { ascending: false });
    const courseIds = (courses ?? []).map((c: any) => c.id);

    if (!courseIds.length) {
      return {
        courses: [],
        kpis: { activeStudents7d: 0, studyMinutes7d: 0, avgFocus7d: 0, hotspots: 0, lessonsPublished: 0 },
        liveNow: [],
        needsAttention: [],
        perCourse: [],
      };
    }

    // 2. Lessons in those courses
    const { data: lessons } = await supabase
      .from("lessons").select("id, course_id, title, order_index").in("course_id", courseIds);
    const lessonIds = (lessons ?? []).map((l: any) => l.id);

    // 3. Enrollments
    const { data: enrollments } = await supabase
      .from("enrollments").select("course_id, student_id, created_at").in("course_id", courseIds);

    // 4. Recent progress rows for KPIs
    const { data: progress } = await supabase
      .from("lesson_progress")
      .select("course_id, lesson_id, student_id, focus_rate, total_seconds, updated_at, completed_at")
      .in("course_id", courseIds)
      .gte("updated_at", since7);

    // 5. Live-now (last 90s of samples in teacher's lessons)
    let liveNow: any[] = [];
    if (lessonIds.length) {
      const { data: liveSess } = await supabase
        .from("study_sessions")
        .select("id, student_id, lesson_id, started_at, ended_at")
        .in("lesson_id", lessonIds)
        .is("ended_at", null);
      const liveSessIds = (liveSess ?? []).map((s: any) => s.id);
      if (liveSessIds.length) {
        const { data: samples } = await supabase
          .from("attention_samples")
          .select("session_id, stable_state, created_at")
          .in("session_id", liveSessIds)
          .gte("created_at", liveSince)
          .order("created_at", { ascending: false });
        const seen = new Set<string>();
        const stateBySession = new Map<string, string>();
        for (const s of samples ?? []) {
          if (!stateBySession.has(s.session_id)) stateBySession.set(s.session_id, s.stable_state);
          seen.add(s.session_id);
        }
        const studentIds = Array.from(
          new Set((liveSess ?? []).filter((s: any) => seen.has(s.id)).map((s: any) => s.student_id))
        );
        const { data: profs } = studentIds.length
          ? await supabase.from("profiles").select("user_id, display_name").in("user_id", studentIds)
          : { data: [] };
        const nameById = Object.fromEntries((profs ?? []).map((p: any) => [p.user_id, p.display_name]));
        const lessonById = Object.fromEntries((lessons ?? []).map((l: any) => [l.id, l]));
        liveNow = (liveSess ?? [])
          .filter((s: any) => seen.has(s.id))
          .map((s: any) => ({
            sessionId: s.id,
            studentId: s.student_id,
            studentName: nameById[s.student_id] ?? "Student",
            state: stateBySession.get(s.id) ?? "focused",
            lessonId: s.lesson_id,
            lessonTitle: lessonById[s.lesson_id]?.title ?? "Lesson",
            courseId: lessonById[s.lesson_id]?.course_id,
          }));
      }
    }

    // 6. Hotspots via aggregate view (n>=3)
    const { data: hotspots } = await supabase
      .from("segment_attention_stats")
      .select("segment_id, course_id, confused_ratio, overloaded_ratio, stressed_ratio, student_count")
      .in("course_id", courseIds);

    const trouble = (hotspots ?? []).filter((h: any) =>
      (h.confused_ratio + h.overloaded_ratio + h.stressed_ratio) > 0.35);

    // 7. KPIs
    const activeStudents7d = new Set((progress ?? []).map((p: any) => p.student_id)).size;
    const studyMinutes7d = Math.round(
      (progress ?? []).reduce((sum: number, p: any) => sum + (p.total_seconds || 0), 0) / 60
    );
    const avgFocus7d = (progress ?? []).length
      ? Math.round(
          ((progress ?? []).reduce((s: number, p: any) => s + (p.focus_rate || 0), 0) /
            (progress ?? []).length) * 100
        )
      : 0;
    const lessonsPublished = lessons?.length ?? 0;

    // 8. Needs-attention (up to 6 concrete items)
    const needsAttention: { kind: string; message: string; courseId?: string; lessonId?: string; segmentId?: string }[] = [];
    const hotspotsByCourse = new Map<string, number>();
    trouble.forEach((h: any) => hotspotsByCourse.set(h.course_id, (hotspotsByCourse.get(h.course_id) ?? 0) + 1));
    for (const [cid, n] of hotspotsByCourse) {
      const c = (courses ?? []).find((x: any) => x.id === cid);
      if (c) needsAttention.push({
        kind: "hotspot",
        message: `${n} confusing segment${n > 1 ? "s" : ""} in "${c.title}"`,
        courseId: cid,
      });
    }
    const draftCourses = (courses ?? []).filter((c: any) => !c.is_published);
    for (const c of draftCourses.slice(0, 2)) {
      needsAttention.push({
        kind: "draft",
        message: `"${c.title}" is still in Draft — publish it so students can join.`,
        courseId: c.id,
      });
    }
    const emptyCourses = (courses ?? []).filter((c: any) =>
      !(lessons ?? []).some((l: any) => l.course_id === c.id));
    for (const c of emptyCourses.slice(0, 2)) {
      needsAttention.push({
        kind: "empty",
        message: `"${c.title}" has no lessons yet.`,
        courseId: c.id,
      });
    }

    // 9. per-course summary cards
    const perCourse = (courses ?? []).map((c: any) => {
      const courseProgress = (progress ?? []).filter((p: any) => p.course_id === c.id);
      const enrolled = (enrollments ?? []).filter((e: any) => e.course_id === c.id).length;
      const avgFocus = courseProgress.length
        ? Math.round(
            (courseProgress.reduce((s: number, p: any) => s + (p.focus_rate || 0), 0) /
              courseProgress.length) * 100
          )
        : null;
      const minutes = Math.round(
        courseProgress.reduce((s: number, p: any) => s + (p.total_seconds || 0), 0) / 60
      );
      const lessonCount = (lessons ?? []).filter((l: any) => l.course_id === c.id).length;
      const lastActivity = courseProgress
        .map((p: any) => p.updated_at)
        .sort()
        .reverse()[0] ?? null;
      return { ...c, enrolled, avgFocus, minutes, lessonCount, lastActivity };
    });

    return {
      courses: courses ?? [],
      kpis: {
        activeStudents7d,
        studyMinutes7d,
        avgFocus7d,
        hotspots: trouble.length,
        lessonsPublished,
      },
      liveNow,
      needsAttention: needsAttention.slice(0, 6),
      perCourse,
    };
  });

// ==================== 2. CLASSROOM OVERVIEW ====================

export const getClassroomOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string }) => z.object({ courseId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertOwnsCourse(supabase, userId, data.courseId);

    const [{ data: course }, { data: lessons }, { count: enrolled }, { data: progress }, { data: stats }] =
      await Promise.all([
        supabase.from("courses").select("id, title, subject, level, cover_url, is_published").eq("id", data.courseId).single(),
        supabase.from("lessons").select("id, title, order_index, kind").eq("course_id", data.courseId).order("order_index"),
        supabase.from("enrollments").select("*", { count: "exact", head: true }).eq("course_id", data.courseId),
        supabase.from("lesson_progress")
          .select("student_id, lesson_id, focus_rate, total_seconds, completed_at, updated_at")
          .eq("course_id", data.courseId),
        supabase.from("segment_attention_stats")
          .select("segment_id, confused_ratio, overloaded_ratio, stressed_ratio, student_count")
          .eq("course_id", data.courseId),
      ]);

    // segments for the top-hotspot lookup
    const lessonIds = (lessons ?? []).map((l: any) => l.id);
    const { data: segments } = lessonIds.length
      ? await supabase.from("segments").select("id, lesson_id, order_index, text, page_number, start_sec, end_sec").in("lesson_id", lessonIds)
      : { data: [] };

    // top-3 hotspots
    const rankedHotspots = (stats ?? [])
      .map((s: any) => ({ ...s, trouble: s.confused_ratio + s.overloaded_ratio + s.stressed_ratio }))
      .sort((a: any, b: any) => b.trouble - a.trouble)
      .slice(0, 5)
      .map((s: any) => {
        const seg = (segments ?? []).find((x: any) => x.id === s.segment_id);
        const lesson = (lessons ?? []).find((l: any) => l.id === seg?.lesson_id);
        return {
          segmentId: s.segment_id,
          troublePct: Math.round(s.trouble * 100),
          confusedPct: Math.round(s.confused_ratio * 100),
          overloadedPct: Math.round(s.overloaded_ratio * 100),
          studentCount: s.student_count,
          lessonTitle: lesson?.title ?? "Lesson",
          lessonId: lesson?.id,
          preview: (seg?.text ?? "").slice(0, 200),
        };
      });

    const heatmap = (lessons ?? [])
      .filter((lesson: any) => lesson.kind === "video_youtube" || lesson.kind === "video_upload")
      .map((lesson: any) => ({
        lessonId: lesson.id,
        title: lesson.title,
        windows: (segments ?? [])
          .filter((seg: any) => seg.lesson_id === lesson.id)
          .sort((a: any, b: any) => (a.start_sec ?? a.order_index ?? 0) - (b.start_sec ?? b.order_index ?? 0))
          .map((seg: any) => {
            const stat = (stats ?? []).find((s: any) => s.segment_id === seg.id);
            const confused = stat?.confused_ratio ?? 0;
            const overloaded = stat?.overloaded_ratio ?? 0;
            const stressed = stat?.stressed_ratio ?? 0;
            const trouble = confused + overloaded + stressed;
            return {
              segmentId: seg.id,
              label: segmentLabel(seg),
              troublePct: Math.round(trouble * 100),
              confusedPct: Math.round(confused * 100),
              overloadedPct: Math.round(overloaded * 100),
              stressedPct: Math.round(stressed * 100),
              studentCount: stat?.student_count ?? 0,
              preview: (seg.text ?? "").slice(0, 140),
            };
          }),
      }))
      .filter((lesson: any) => lesson.windows.length > 0);

    // 7-day focus sparkline
    const now = new Date();
    const buckets = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(now);
      d.setDate(d.getDate() - (6 - i));
      d.setHours(0, 0, 0, 0);
      return { day: d.toISOString().slice(0, 10), minutes: 0, focusSum: 0, sessions: 0 };
    });
    for (const p of progress ?? []) {
      const key = (p.updated_at as string).slice(0, 10);
      const b = buckets.find((x) => x.day === key);
      if (!b) continue;
      b.minutes += Math.round((p.total_seconds || 0) / 60);
      b.focusSum += p.focus_rate || 0;
      b.sessions += 1;
    }
    const sparkline = buckets.map((b) => ({
      day: b.day,
      minutes: b.minutes,
      focusPct: b.sessions ? Math.round((b.focusSum / b.sessions) * 100) : 0,
    }));

    // engagement grid: students × lessons
    const studentIds = Array.from(new Set((progress ?? []).map((p: any) => p.student_id)));
    const { data: profs } = studentIds.length
      ? await supabase.from("profiles").select("user_id, display_name").in("user_id", studentIds)
      : { data: [] };
    const nameById = Object.fromEntries((profs ?? []).map((p: any) => [p.user_id, p.display_name]));
    const grid = studentIds.map((sid) => {
      const cells = (lessons ?? []).map((l: any) => {
        const p = (progress ?? []).find((x: any) => x.student_id === sid && x.lesson_id === l.id);
        return {
          lessonId: l.id,
          focusPct: p ? Math.round(p.focus_rate * 100) : null,
          completed: !!p?.completed_at,
        };
      });
      return { studentId: sid, displayName: nameById[sid] ?? "Student", cells };
    });

    return {
      course,
      lessonCount: lessons?.length ?? 0,
      enrolled: enrolled ?? 0,
      studentsActive: studentIds.length,
      totalMinutes: Math.round((progress ?? []).reduce((s: number, p: any) => s + (p.total_seconds || 0), 0) / 60),
      avgFocusPct: (progress ?? []).length
        ? Math.round(((progress ?? []).reduce((s: number, p: any) => s + (p.focus_rate || 0), 0) / (progress ?? []).length) * 100)
        : 0,
      hotspots: rankedHotspots,
      heatmap,
      sparkline,
      grid: { lessons: lessons ?? [], rows: grid },
    };
  });

// ==================== 3. PER-LESSON STATS (for Lessons tab badges) ====================

export const getLessonStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string }) => z.object({ courseId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertOwnsCourse(supabase, userId, data.courseId);
    const { data: progress } = await supabase
      .from("lesson_progress")
      .select("lesson_id, student_id, focus_rate, completed_at, total_seconds")
      .eq("course_id", data.courseId);
    const { data: lessons } = await supabase
      .from("lessons").select("id").eq("course_id", data.courseId);
    const { data: segs } = await supabase
      .from("segments").select("id, lesson_id").in("lesson_id", (lessons ?? []).map((l: any) => l.id));
    const { data: stats } = await supabase
      .from("segment_attention_stats")
      .select("segment_id, confused_ratio, overloaded_ratio, stressed_ratio")
      .eq("course_id", data.courseId);
    const hotSegs = new Set(
      (stats ?? []).filter((s: any) => s.confused_ratio + s.overloaded_ratio + s.stressed_ratio > 0.35)
        .map((s: any) => s.segment_id)
    );
    const byLesson: Record<string, {
      lessonId: string; viewers: number; avgFocus: number; completed: number; hotspots: number; totalSeconds: number;
    }> = {};
    for (const l of lessons ?? []) {
      const rows = (progress ?? []).filter((p: any) => p.lesson_id === l.id);
      const viewers = new Set(rows.map((p: any) => p.student_id)).size;
      const avgFocus = rows.length ? rows.reduce((s: number, p: any) => s + (p.focus_rate || 0), 0) / rows.length : 0;
      const completed = rows.filter((p: any) => p.completed_at).length;
      const hotspots = (segs ?? []).filter((s: any) => s.lesson_id === l.id && hotSegs.has(s.id)).length;
      const totalSeconds = rows.reduce((s: number, p: any) => s + (p.total_seconds || 0), 0);
      byLesson[l.id] = { lessonId: l.id, viewers, avgFocus, completed, hotspots, totalSeconds };
    }
    return byLesson;
  });

// ==================== 4. PER-STUDENT DRILLDOWN ====================

export const getStudentProgress = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string; studentId: string }) =>
    z.object({ courseId: z.string().uuid(), studentId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertOwnsCourse(supabase, userId, data.courseId);

    const [{ data: profile }, { data: lessons }, { data: progress }, { data: notes }] =
      await Promise.all([
        supabase.from("profiles").select("user_id, display_name, avatar_url").eq("user_id", data.studentId).maybeSingle(),
        supabase.from("lessons").select("id, title, order_index, kind").eq("course_id", data.courseId).order("order_index"),
        supabase.from("lesson_progress")
          .select("lesson_id, focus_rate, segments_seen, segments_total, total_seconds, completed_at, updated_at")
          .eq("course_id", data.courseId).eq("student_id", data.studentId),
        supabase.from("student_notes")
          .select("id, body, created_at, teacher_id")
          .eq("course_id", data.courseId).eq("student_id", data.studentId)
          .order("created_at", { ascending: false }),
      ]);

    const lessonIds = (lessons ?? []).map((l: any) => l.id);
    const { data: segments } = lessonIds.length
      ? await supabase.from("segments")
          .select("id, lesson_id, order_index, text, start_sec, end_sec, page_number")
          .in("lesson_id", lessonIds)
          .order("order_index")
      : { data: [] };
    const { data: realSessions } = lessonIds.length
      ? await supabase.from("study_sessions")
          .select("id, lesson_id, started_at, ended_at")
          .eq("student_id", data.studentId)
          .in("lesson_id", lessonIds)
          .order("started_at", { ascending: false })
          .limit(20)
      : { data: [] };

    // state distribution from samples
    const sessionIds = (realSessions ?? []).map((s: any) => s.id);
    const { data: samples } = sessionIds.length
      ? await supabase.from("attention_samples")
          .select("session_id, segment_id, stable_state, confidence, created_at")
          .in("session_id", sessionIds)
      : { data: [] };
    const stateCounts = { focused: 0, confused: 0, overloaded: 0, stressed: 0 };
    for (const s of samples ?? []) {
      if ((stateCounts as any)[s.stable_state] !== undefined) (stateCounts as any)[s.stable_state]++;
    }

    const lessonById = Object.fromEntries((lessons ?? []).map((l: any) => [l.id, l]));
    const segmentById = Object.fromEntries((segments ?? []).map((s: any) => [s.id, s]));
    const segmentAgg: Record<string, { total: number; focused: number; confused: number; overloaded: number; stressed: number; lastAt: string | null }> = {};
    const sessionAgg: Record<string, { total: number; focused: number; confused: number; overloaded: number; stressed: number; segmentCounts: Record<string, number> }> = {};
    const sessionSegmentAgg: Record<string, Record<string, { total: number; focused: number; confused: number; overloaded: number; stressed: number }>> = {};
    for (const sample of samples ?? []) {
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
      if (sample.segment_id) sess.segmentCounts[sample.segment_id] = (sess.segmentCounts[sample.segment_id] ?? 0) + 1;
      if (sample.segment_id) {
        sessionSegmentAgg[sample.session_id] ||= {};
        sessionSegmentAgg[sample.session_id][sample.segment_id] ||= { total: 0, focused: 0, confused: 0, overloaded: 0, stressed: 0 };
        const windowRow = sessionSegmentAgg[sample.session_id][sample.segment_id];
        windowRow.total += 1;
        if ((windowRow as any)[sample.stable_state] !== undefined) (windowRow as any)[sample.stable_state] += 1;
      }
    }

    const weakSegments = Object.entries(segmentAgg)
      .map(([segmentId, agg]) => {
        const seg = segmentById[segmentId];
        const lesson = lessonById[seg?.lesson_id];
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

    const sessionReports = (realSessions ?? []).map((s: any) => {
      const agg = sessionAgg[s.id] ?? { total: 0, focused: 0, confused: 0, overloaded: 0, stressed: 0, segmentCounts: {} };
      const topSegmentId = Object.entries(agg.segmentCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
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
        id: data.studentId,
        displayName: profile?.display_name ?? "Student",
        avatarUrl: profile?.avatar_url ?? null,
      },
      lessons: lessons ?? [],
      progress: progress ?? [],
      sessions: (realSessions ?? []).map((s: any) => ({
        id: s.id,
        lessonId: s.lesson_id,
        startedAt: s.started_at,
        endedAt: s.ended_at,
      })),
      sessionReports,
      weakSegments,
      stateDistribution: stateCounts,
      notes: notes ?? [],
    };
  });

function segmentLabel(seg: any) {
  if (!seg) return "Segment";
  if (seg.start_sec != null) return `${fmt(seg.start_sec)}–${fmt(seg.end_sec)}`;
  if (seg.page_number != null) return `Page ${seg.page_number}`;
  return `Segment ${(seg.order_index ?? 0) + 1}`;
}

function fmt(n: number | null | undefined) {
  if (n == null) return "";
  const m = Math.floor(n / 60), s = n % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

// ==================== 5. LIVE CLASSROOM SNAPSHOT (for /teacher/live/$courseId) ====================

export const getLiveClassroom = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string }) => z.object({ courseId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertOwnsCourse(supabase, userId, data.courseId);
    const cutoff = new Date(Date.now() - 20 * 1000).toISOString();

    const { data: lessons } = await supabase.from("lessons").select("id, title").eq("course_id", data.courseId);
    const lessonIds = (lessons ?? []).map((l: any) => l.id);
    if (!lessonIds.length) return { students: [], updatedAt: new Date().toISOString() };

    const { data: openSess } = await supabase
      .from("study_sessions")
      .select("id, student_id, lesson_id, started_at")
      .in("lesson_id", lessonIds)
      .is("ended_at", null);

    const sessIds = (openSess ?? []).map((s: any) => s.id);
    if (!sessIds.length) return { students: [], updatedAt: new Date().toISOString() };

    const { data: samples } = await supabase
      .from("attention_samples")
      .select("session_id, segment_id, stable_state, created_at, video_time_sec")
      .in("session_id", sessIds)
      .gte("created_at", cutoff)
      .order("created_at", { ascending: false });

    const latestBySession = new Map<string, { state: string; at: string; segmentId: string | null; videoTime: number | null }>();
    const recentStates = new Map<string, string[]>();
    for (const s of samples ?? []) {
      if (!latestBySession.has(s.session_id)) {
        latestBySession.set(s.session_id, {
          state: s.stable_state,
          at: s.created_at,
          segmentId: s.segment_id ?? null,
          videoTime: s.video_time_sec ?? null,
        });
      }
      const arr = recentStates.get(s.session_id) ?? [];
      if (arr.length < 20) arr.push(s.stable_state);
      recentStates.set(s.session_id, arr);
    }
    const segmentIds = Array.from(new Set((samples ?? []).map((s: any) => s.segment_id).filter(Boolean)));
    const { data: segments } = segmentIds.length
      ? await supabase.from("segments").select("id, order_index, text, start_sec, end_sec, page_number").in("id", segmentIds)
      : { data: [] };
    const segmentById = Object.fromEntries((segments ?? []).map((s: any) => [s.id, s]));
    const studentIds = Array.from(new Set((openSess ?? []).map((s: any) => s.student_id)));
    const { data: profs } = await supabase.from("profiles").select("user_id, display_name, avatar_url").in("user_id", studentIds);
    const nameById = Object.fromEntries((profs ?? []).map((p: any) => [p.user_id, p]));
    const lessonById = Object.fromEntries((lessons ?? []).map((l: any) => [l.id, l]));

    const students = (openSess ?? [])
      .filter((s: any) => latestBySession.has(s.id))
      .map((s: any) => {
        const latest = latestBySession.get(s.id)!;
        const recent = recentStates.get(s.id) ?? [];
        const focusedFrac = recent.length ? recent.filter((r) => r === "focused").length / recent.length : 0;
        return {
          sessionId: s.id,
          studentId: s.student_id,
          displayName: nameById[s.student_id]?.display_name ?? "Student",
          avatarUrl: nameById[s.student_id]?.avatar_url ?? null,
          state: latest.state,
          lastSampleAt: latest.at,
          videoTimeSec: latest.videoTime,
          recentFocusRate: focusedFrac,
          recentStates: recent.slice(0, 15).reverse(),
          currentSegment: latest.segmentId ? {
            id: latest.segmentId,
            label: segmentLabel(segmentById[latest.segmentId]),
            orderIndex: segmentById[latest.segmentId]?.order_index ?? null,
            preview: (segmentById[latest.segmentId]?.text ?? "").slice(0, 140),
          } : null,
          lessonId: s.lesson_id,
          lessonTitle: lessonById[s.lesson_id]?.title ?? "Lesson",
          startedAt: s.started_at,
        };
      });

    return { students, updatedAt: new Date().toISOString() };
  });

// ==================== 6. AI REWRITE ASSIST ====================

export const rewriteSegmentWithAI = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { segmentId: string }) => z.object({ segmentId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: seg } = await supabase
      .from("segments")
      .select("id, text, lesson_id, lessons!inner(course_id, courses!inner(teacher_id, title))")
      .eq("id", data.segmentId).maybeSingle();
    if (!seg) throw new Error("Segment not found");
    const teacherId = (seg as any).lessons?.courses?.teacher_id;
    if (teacherId !== userId) throw new Error("Not your segment");

    const { geminiChat } = await import("./gemini.server");
    const suggestion = (await geminiChat([
      {
        role: "system",
        content:
          "You are a curriculum editor. Students found the following passage confusing or overwhelming. Rewrite it to be clearer, shorter, more concrete. Keep the same technical meaning. Use plain language. Prefer short sentences. Add ONE concrete example if it helps. Return ONLY the rewritten passage — no preamble, no headings, no quotes.",
      },
      { role: "user", content: (seg as any).text ?? "" },
    ])).trim();
    return { original: (seg as any).text ?? "", suggestion };
  });

export const applySegmentRewrite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { segmentId: string; newText: string }) =>
    z.object({ segmentId: z.string().uuid(), newText: z.string().trim().min(5).max(5000) }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: seg } = await supabase
      .from("segments").select("id, lessons!inner(courses!inner(teacher_id))")
      .eq("id", data.segmentId).maybeSingle();
    if (!seg || (seg as any).lessons?.courses?.teacher_id !== userId) throw new Error("Not your segment");
    const { error } = await supabase.from("segments").update({ text: data.newText }).eq("id", data.segmentId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ==================== 7. STUDENT NOTES ====================

export const upsertStudentNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string; studentId: string; body: string }) =>
    z.object({
      courseId: z.string().uuid(),
      studentId: z.string().uuid(),
      body: z.string().trim().min(1).max(2000),
    }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertOwnsCourse(supabase, userId, data.courseId);
    const { error, data: row } = await supabase.from("student_notes").insert({
      course_id: data.courseId, student_id: data.studentId, teacher_id: userId, body: data.body,
    }).select("id, body, created_at").single();
    if (error) throw new Error(error.message);
    return row;
  });

export const deleteStudentNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { noteId: string }) => z.object({ noteId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("student_notes").delete().eq("id", data.noteId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
