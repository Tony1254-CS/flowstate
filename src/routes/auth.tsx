import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { useAuth } from "@/lib/use-auth";
import type { AppRole } from "@/lib/auth.functions";
import { ensureMyRole } from "@/lib/client-auth-role";
import { motion } from "framer-motion";
import { ThemeToggle } from "@/components/ThemeToggle";


export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [{ title: "Sign in · FlowState" }] }),
  component: AuthPage,
});

function friendlyError(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes("invalid login")) return "Wrong email or password.";
  if (m.includes("already registered") || m.includes("already been registered") || m.includes("user already"))
    return "That email is already registered — try signing in instead.";
  if (m.includes("password") && m.includes("6")) return "Password must be at least 6 characters.";
  if (m.includes("email") && m.includes("invalid")) return "Please enter a valid email.";
  return msg;
}

function isAppRole(value: unknown): value is AppRole {
  return value === "student" || value === "teacher";
}

function normalizeRole(value: unknown): AppRole | null {
  return isAppRole(value) ? value : null;
}

function AuthPage() {
  const nav = useNavigate();
  const { session, role, loading, refreshRole } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [selectedRole, setSelectedRole] = useState<AppRole>("student");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const applyingRef = useRef(false);

  // Redirect if already signed in when landing here.
  useEffect(() => {
    if (loading || busy || !session || applyingRef.current) return;
    if (role) {
      nav({ to: role === "teacher" ? "/teacher" : "/learn" });
      return;
    }

    // Only honor a pendingRole from a prior signup attempt or signup metadata.
    // Never auto-apply the currently-selected sign-in role.
    const pending = normalizeRole(sessionStorage.getItem("flowstate.pendingRole"))
      ?? normalizeRole(session.user.user_metadata?.app_role);
    if (pending) {
      applyingRef.current = true;
      const metadataName = typeof session.user.user_metadata?.display_name === "string"
        ? session.user.user_metadata.display_name
        : undefined;
      ensureMyRole(pending, metadataName)
        .then(async ({ role: savedRole }) => {
          sessionStorage.removeItem("flowstate.pendingRole");
          await refreshRole();
          nav({ to: savedRole === "teacher" ? "/teacher" : "/learn" });
        })
        .catch((error) => {
          applyingRef.current = false;
          setErr(friendlyError(error?.message ?? String(error)));
        });
      return;
    }

    // Existing account with no role stored → fall back to onboarding.
    nav({ to: "/onboarding" });
  }, [session, role, loading, busy, nav, refreshRole]);

  async function applyRoleAndGo(preferred: AppRole, forcePreferred = false, name?: string) {
    applyingRef.current = true;
    const r = forcePreferred ? { role: null as AppRole | null } : await refreshRole();
    let finalRole: AppRole | null = r.role;
    try {
      if (!finalRole || forcePreferred) {
        const res = await ensureMyRole(preferred, (name ?? displayName) || undefined, { force: forcePreferred });
        finalRole = res.role;
        await refreshRole();
      }
    } catch {
      finalRole = preferred;
    }
    sessionStorage.removeItem("flowstate.pendingRole");
    window.location.replace(finalRole === "teacher" ? "/teacher" : "/learn");
  }

  async function goToStoredRole() {
    applyingRef.current = true;
    const r = await refreshRole();
    if (r.role) {
      window.location.replace(r.role === "teacher" ? "/teacher" : "/learn");
      return;
    }
    // No role on file for this existing account → onboarding.
    window.location.replace("/onboarding");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setBusy(true);
    try {
      const submittedName = displayName.trim() || email.split("@")[0];

      if (mode === "signup") {
        sessionStorage.setItem("flowstate.pendingRole", selectedRole);
        const { data, error } = await supabase.auth.signUp({
          email, password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth`,
            data: { display_name: submittedName, app_role: selectedRole },
          },
        });
        if (error) {
          if (/already/i.test(error.message)) {
            const retry = await supabase.auth.signInWithPassword({ email, password });
            if (retry.error) {
              setMode("signin");
              throw new Error("That email is already registered. Please sign in.");
            }
            // Signed in an existing account — respect stored role instead of overwriting.
            await goToStoredRole();
            return;
          }
          throw error;
        }
        if (!data.session) {
          setErr("Account created. Please check your email to finish signing in.");
          setBusy(false);
          return;
        }
        await applyRoleAndGo(selectedRole, true, submittedName);
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await goToStoredRole();
      }
    } catch (e: any) {
      setErr(friendlyError(e?.message ?? String(e)));
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setErr(null);
    try {
      if (mode === "signup") {
        // Only stash role for new accounts. Returning users keep their stored role.
        sessionStorage.setItem("flowstate.pendingRole", selectedRole);
      } else {
        sessionStorage.removeItem("flowstate.pendingRole");
      }
      await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
    } catch (e: any) {
      setErr(friendlyError(e?.message ?? String(e)));
    }
  }

  const roleOptions: { id: AppRole; title: string; sub: string }[] = [
    { id: "student", title: "I'm a Student", sub: "Study lessons, adaptive AI tutor" },
    { id: "teacher", title: "I'm a Teacher", sub: "Publish lessons, see focus heatmaps" },
  ];

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <div aria-hidden className="pointer-events-none fixed inset-0 z-0 bg-hero" />
      <div className="fixed right-6 top-6 z-40">
        <ThemeToggle />
      </div>
      <div className="relative z-10 flex min-h-screen items-center justify-center px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
        className="glass-strong w-full max-w-md rounded-3xl p-8">
        <Link to="/" className="text-[10px] uppercase tracking-[0.28em] text-primary">← FlowState</Link>
        <h1 className="mt-4 font-display text-2xl font-semibold tracking-tight text-foreground">

          {mode === "signup" ? "Create your account" : "Welcome back"}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Cognitive Flow Engine for Adaptive Learning.
        </p>

        {/* Role toggle — signup only */}
        {mode === "signup" && (
          <div className="mt-6">
            <div className="mb-2 text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
              I am joining as
            </div>
            <div className="grid grid-cols-2 gap-2">
              {roleOptions.map((r) => {
                const active = selectedRole === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedRole(r.id)}
                    className={
                      "glass rounded-xl p-3 text-left transition " +
                      (active ? "ring-1 ring-primary/60" : "opacity-80 hover:opacity-100")
                    }
                    style={active ? { boxShadow: "var(--shadow-glow)" } : undefined}
                  >
                    <div className={"text-sm font-semibold " + (active ? "text-primary" : "text-foreground")}>{r.title}</div>
                    <div className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{r.sub}</div>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">
              Choose carefully — this decides which workspace opens for you every time you sign in.
            </p>
          </div>
        )}

        <button onClick={google}
          className="glass mt-6 h-11 w-full rounded-full font-medium text-foreground transition hover:-translate-y-px">
          Continue with Google
        </button>

        <div className="my-4 flex items-center gap-3 text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
          <div className="h-px flex-1 bg-border" /> or email <div className="h-px flex-1 bg-border" />
        </div>

        <form onSubmit={submit} className="space-y-3">
          {mode === "signup" && (
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Display name" className="glass-inset h-11 w-full rounded-lg bg-transparent px-3 text-foreground placeholder:text-muted-foreground/70" />
          )}
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com" className="glass-inset h-11 w-full rounded-lg bg-transparent px-3 text-foreground placeholder:text-muted-foreground/70" />
          <input type="password" required minLength={6}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            value={password} onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (min 6 chars)" className="glass-inset h-11 w-full rounded-lg bg-transparent px-3 text-foreground placeholder:text-muted-foreground/70" />
          {err && <div className="text-sm text-destructive">{err}</div>}
          <button disabled={busy} type="submit"
            className="specular h-11 w-full rounded-full bg-primary font-semibold text-primary-foreground transition hover:-translate-y-px disabled:opacity-50"
            style={{ boxShadow: "var(--shadow-glow)" }}>
            {busy ? "…" : mode === "signup"
              ? `Create ${selectedRole} account`
              : "Sign in"}
          </button>
        </form>

        <button onClick={() => { setErr(null); setMode(mode === "signin" ? "signup" : "signin"); }}
          className="mt-4 w-full text-sm text-muted-foreground transition-colors hover:text-foreground">
          {mode === "signin" ? "New here? Create an account" : "Already have an account? Sign in"}
        </button>
      </motion.div>
      </div>
    </div>
  );
}

