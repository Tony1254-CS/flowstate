import { useEffect, useState, useCallback } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { getMyRole, type AppRole } from "./auth.functions";

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshRole = useCallback(async () => {
    try {
      const r = await getMyRole();
      setRole(r.role);
      setDisplayName(r.displayName);
      return { role: r.role, displayName: r.displayName };
    } catch {
      setRole(null);
      return { role: null as AppRole | null, displayName: null as string | null };
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setUser(data.session?.user ?? null);
      if (data.session) await refreshRole();
      setLoading(false);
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
