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