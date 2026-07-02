import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export type AppRole = "student" | "teacher";

export const getMyRole = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ role: AppRole | null; displayName: string | null }> => {
    const { supabase, userId } = context;
    const [{ data: roles }, { data: profile }] = await Promise.all([
      supabase.from("user_roles").select("role").eq("user_id", userId).limit(1).maybeSingle(),
      supabase.from("profiles").select("display_name").eq("user_id", userId).maybeSingle(),
    ]);
    return {
      role: (roles?.role as AppRole | undefined) ?? null,
      displayName: profile?.display_name ?? null,
    };
  });

export const setMyRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { role: AppRole; displayName?: string }) =>
    z.object({ role: z.enum(["student", "teacher"]), displayName: z.string().trim().min(1).max(80).optional() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // Insert role (unique by user_id+role); we allow only one role per user for simplicity
    const { data: existing } = await supabase.from("user_roles").select("role").eq("user_id", userId).limit(1).maybeSingle();
    if (existing) {
      return { role: existing.role as AppRole };
    }
    const { error } = await supabase.from("user_roles").insert({ user_id: userId, role: data.role });
    if (error) throw new Error(error.message);
    if (data.displayName) {
      await supabase.from("profiles").upsert({ user_id: userId, display_name: data.displayName });
    }
    return { role: data.role };
  });
