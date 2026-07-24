import { useEffect, useState, useCallback } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { AppRole } from "./auth.functions";
import { getMyRoleResilient } from "./client-auth-role";

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshRole = useCallback(async () => {
    const r = await getMyRoleResilient();
    setRole(r.role);
    setDisplayName(r.displayName);
    return { role: r.role, displayName: r.displayName };
  }, []);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setUser(data.session?.user ?? null);
      try {
        if (data.session) await refreshRole();
      } finally {
        if (mounted) setLoading(false);
      }
    });
    const { data: sub } = supabase.auth.onAuthStateChange(async (_evt, s) => {
      setSession(s);
      setUser(s?.user ?? null);
      if (s) {
        // Defer to avoid deadlocks
        setTimeout(() => { void refreshRole(); }, 0);
      } else {
        setRole(null);
        setDisplayName(null);
      }
    });
    return () => { mounted = false; sub.subscription.unsubscribe(); };
  }, [refreshRole]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  return { session, user, role, displayName, loading, refreshRole, signOut };
}
