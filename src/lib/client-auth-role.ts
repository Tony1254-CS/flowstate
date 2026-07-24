import { supabase } from "@/integrations/supabase/client";
import { getMyRole, setMyRole, type AppRole } from "./auth.functions";

export type RoleSnapshot = {
  role: AppRole | null;
  displayName: string | null;
};

function asAppRole(value: unknown): AppRole | null {
  return value === "student" || value === "teacher" ? value : null;
}

async function getSignedInUser() {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return data.user;
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error("Role lookup timed out.")), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

export async function getMyRoleFromClient(): Promise<RoleSnapshot> {
  const user = await getSignedInUser();
  if (!user) return { role: null, displayName: null };
  const metadataRole = asAppRole(user.user_metadata?.app_role);

  const [{ data: roleRows, error: roleError }, { data: profileRow, error: profileError }] = await Promise.all([
    supabase.from("user_roles").select("role, created_at").eq("user_id", user.id).order("created_at", { ascending: true }),
    supabase.from("profiles").select("display_name").eq("user_id", user.id).maybeSingle(),
  ]);

  if (roleError) throw roleError;
  if (profileError) throw profileError;

  const roles = (roleRows ?? []).map((row) => asAppRole(row.role)).filter((role): role is AppRole => Boolean(role));

  return {
    role: metadataRole && roles.includes(metadataRole) ? metadataRole : roles[0] ?? null,
    displayName: profileRow?.display_name ?? null,
  };
}

export async function getMyRoleResilient(): Promise<RoleSnapshot> {
  try {
    return await withTimeout(getMyRoleFromClient(), 4500);
  } catch {
    try {
      return await withTimeout(getMyRole(), 3500);
    } catch {
      return { role: null, displayName: null };
    }
  }
}

async function upsertDisplayName(userId: string, displayName?: string) {
  const cleanName = displayName?.trim();
  if (!cleanName) return;
  const { error } = await supabase.from("profiles").upsert({ user_id: userId, display_name: cleanName });
  if (error) throw error;
}

export async function ensureMyRole(
  preferred: AppRole,
  displayName?: string,
  options?: { force?: boolean },
): Promise<{ role: AppRole }> {
  const user = await getSignedInUser();
  const userId = user?.id;
  let clientError: unknown = null;
  let serverError: unknown = null;

  if (userId) {
    try {
      const current = await getMyRoleFromClient();
      if (current.role && (!options?.force || current.role === preferred)) {
        await upsertDisplayName(userId, displayName);
        return { role: current.role };
      }

      const { error: insertError } = await supabase.from("user_roles").insert({ user_id: userId, role: preferred });
      if (!insertError || insertError.code === "23505") {
        if (options?.force && user?.user_metadata?.app_role !== preferred) {
          await supabase.auth.updateUser({ data: { ...user.user_metadata, app_role: preferred } });
        }
        await upsertDisplayName(userId, displayName);
        return { role: preferred };
      }
      clientError = insertError;

      const afterInsert = await getMyRoleFromClient();
      if (afterInsert.role) return { role: afterInsert.role };
    } catch (error) {
      clientError = error;
    }
  }

  try {
    return await setMyRole({ data: { role: preferred, displayName: displayName?.trim() || undefined } });
  } catch (error) {
    serverError = error;
  }

  const message =
    (clientError as { message?: string } | null)?.message ??
    (serverError as { message?: string } | null)?.message ??
    "Could not save your account role. Please try signing in again.";
  throw new Error(message);
}
