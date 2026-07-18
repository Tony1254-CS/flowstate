import { supabase } from "@/integrations/supabase/client";
import { ensureMyRole } from "./client-auth-role";
import { genJoinCode, slugify } from "./course-utils";

export type ClientCreateCourseInput = {
  title: string;
  description?: string;
  subject?: string;
  level?: string;
};

export type ClientCreatedCourse = {
  id: string;
  slug: string;
  join_code: string;
};

export type ClientTeacherCourseDetail = {
  course: {
    id: string;
    title: string;
    description: string | null;
    slug: string | null;
    is_published: boolean;
    subject: string | null;
    level: string | null;
    cover_url: string | null;
    teacher_id: string;
    join_code: string | null;
  };
  lessons: Array<{
    id: string;
    title: string;
    kind: string;
    order_index: number;
    source_url: string | null;
    source_storage_path: string | null;
  }>;
};

function cleanOptional(value?: string) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export async function createCourseFromClient(input: ClientCreateCourseInput): Promise<ClientCreatedCourse> {
  const title = input.title.trim();
  if (!title) throw new Error("Classroom name is required.");

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) throw new Error("Please sign in again before creating a classroom.");

  const role = await ensureMyRole("teacher");
  if (role.role !== "teacher") throw new Error("Teacher profile required.");

  for (let attempt = 0; attempt < 5; attempt++) {
    const joinCode = genJoinCode();
    const { data, error } = await supabase
      .from("courses")
      .insert({
        teacher_id: userData.user.id,
        title,
        description: cleanOptional(input.description),
        slug: slugify(title),
        subject: cleanOptional(input.subject),
        level: cleanOptional(input.level),
        join_code: joinCode,
      })
      .select("id, slug")
      .maybeSingle();

    if (!error) {
      if (!data?.id) throw new Error("Classroom was created but could not be opened. Refresh and try again.");
      return { id: data.id, slug: data.slug, join_code: joinCode };
    }

    if (!/join_code|duplicate/i.test(error.message)) throw new Error(error.message);
  }

  throw new Error("Could not generate a unique classroom code. Please try again.");
}

export async function getTeacherCourseFromClient(courseId: string): Promise<ClientTeacherCourseDetail> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) throw new Error("Please sign in again to open this classroom.");

  const role = await ensureMyRole("teacher");
  if (role.role !== "teacher") throw new Error("Teacher profile required.");

  const { data: course, error: courseError } = await supabase
    .from("courses")
    .select("id, title, description, slug, is_published, subject, level, cover_url, teacher_id")
    .eq("id", courseId)
    .eq("teacher_id", userData.user.id)
    .maybeSingle();

  if (courseError) throw new Error(courseError.message);
  if (!course) throw new Error("Classroom not found or you do not have access.");

  const [{ data: joinCodeRow }, { data: lessons, error: lessonsError }] = await Promise.all([
    supabase.from("courses").select("join_code").eq("id", courseId).maybeSingle(),
    supabase
      .from("lessons")
      .select("id, title, kind, order_index, source_url, source_storage_path")
      .eq("course_id", courseId)
      .order("order_index"),
  ]);

  if (lessonsError) throw new Error(lessonsError.message);

  return {
    course: {
      ...course,
      join_code: (joinCodeRow as { join_code: string | null } | null)?.join_code ?? null,
    },
    lessons: lessons ?? [],
  };
}