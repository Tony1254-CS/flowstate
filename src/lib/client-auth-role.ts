import { supabase } from "@/integrations/supabase/client";
import { getMyRole, setMyRole, type AppRole } from "./auth.functions";

export type RoleSnapshot = {
  role: AppRole | null;
  displayName: string | null;
};

function asAppRole(value: unknown): AppRole | null {
  return value === "student" || value === "teacher" ? value : null;
}

async function getSignedInUserId() {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return data.user.id;
}

export async function getMyRoleFromClient(): Promise<RoleSnapshot> {
  const userId = await getSignedInUserId();
  if (!userId) return { role: null, displayName: null };

  const [{ data: roleRow, error: roleError }, { data: profileRow, error: profileError }] = await Promise.all([
    supabase.from("user_roles").select("role").eq("user_id", userId).limit(1).maybeSingle(),
    supabase.from("profiles").select("display_name").eq("user_id", userId).maybeSingle(),
  ]);

  if (roleError) throw roleError;
  if (profileError) throw profileError;

  return {
    role: asAppRole(roleRow?.role),
    displayName: profileRow?.display_name ?? null,
  };
}

export async function getMyRoleResilient(): Promise<RoleSnapshot> {
  try {
    return await getMyRoleFromClient();
  } catch {
    try {
      return await getMyRole();
    } catch {
      return { role: null, displayName: null };
    }
  }
}

export async function ensureMyRole(preferred: AppRole, displayName?: string): Promise<{ role: AppRole }> {
  const userId = await getSignedInUserId();

  if (userId) {
    try {
      const current = await getMyRoleFromClient();
      if (current.role) {
        if (displayName?.trim()) {
          await supabase.from("profiles").upsert({ user_id: userId, display_name: displayName.trim() });
        }
        return { role: current.role };
      }

      const { error: insertError } = await supabase.from("user_roles").insert({ user_id: userId, role: preferred });
      if (!insertError) {
        if (displayName?.trim()) {
          await supabase.from("profiles").upsert({ user_id: userId, display_name: displayName.trim() });
        }
        return { role: preferred };
      }

      const afterInsert = await getMyRoleFromClient();
      if (afterInsert.role) return { role: afterInsert.role };
    } catch {
      // Fall through to the server function for the Lovable-hosted path.
    }
  }

  return setMyRole({ data: { role: preferred, displayName: displayName?.trim() || undefined } });
}
