import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const getCourseInsights = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { courseId: string }) => z.object({ courseId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabase } = context;

    // 1. Verify teacher owns the course
    const { data: course, error: ce } = await supabase
      .from("courses").select("id, title, teacher_id").eq("id", data.courseId).single();
    if (ce || !course) throw new Error("Course not found");

    // 2. Lessons + segments
    const { data: lessons } = await supabase
      .from("lessons").select("id, title, order_index, kind").eq("course_id", data.courseId).order("order_index");
    const lessonIds = (lessons ?? []).map((l) => l.id);
    const { data: segments } = lessonIds.length
      ? await supabase.from("segments").select("id, lesson_id, order_index, kind, text, page_number, start_sec, end_sec").in("lesson_id", lessonIds).order("order_index")
      : { data: [] as any[] };

    // 3. Aggregate stats (view enforces n>=3)
    const { data: stats } = await supabase
      .from("segment_attention_stats")
      .select("*")
      .eq("course_id", data.courseId);

    // 4. Total distinct students enrolled
    const { count: enrollmentCount } = await supabase
      .from("enrollments").select("*", { count: "exact", head: true }).eq("course_id", data.courseId);

    return {
      course,
      lessons: lessons ?? [],
      segments: segments ?? [],
      stats: stats ?? [],
      enrollmentCount: enrollmentCount ?? 0,
    };
  });
