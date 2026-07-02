import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { useAuth } from "@/lib/use-auth";
import { motion } from "framer-motion";

export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [{ title: "Sign in · FlowState" }] }),
  component: AuthPage,
});

function AuthPage() {
  const nav = useNavigate();
  const { session, role, loading } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (session && role) {
      nav({ to: role === "teacher" ? "/teacher" : "/learn" });
    } else if (session && !role) {
      nav({ to: "/onboarding" });
    }
  }, [session, role, loading, nav]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setBusy(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email, password,
          options: {
            emailRedirectTo: `${window.location.origin}/onboarding`,
            data: { display_name: displayName || email.split("@")[0] },
          },
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (e: any) {
      setErr(e?.message ?? String(e));
    } finally {
      setBusy(false);
    }
  }

  async function demoLogin(kind: "student" | "teacher") {
    setErr(null); setBusy(true);
    const demoEmail = `demo-${kind}@flowstate.app`;
    const demoPassword = "flowstate-demo-2026";
    try {
      // Try sign-in first; if the account doesn't exist yet, create it, then sign in.
      let { error } = await supabase.auth.signInWithPassword({ email: demoEmail, password: demoPassword });
      if (error) {
        const { error: signUpErr } = await supabase.auth.signUp({
          email: demoEmail,
          password: demoPassword,
          options: {
            emailRedirectTo: `${window.location.origin}/onboarding`,
            data: { display_name: kind === "teacher" ? "Demo Teacher" : "Demo Student" },
          },
        });
        if (signUpErr && !/already/i.test(signUpErr.message)) throw signUpErr;
        const retry = await supabase.auth.signInWithPassword({ email: demoEmail, password: demoPassword });
        if (retry.error) throw retry.error;
      }
      // Prefill so the user can see which demo they're in
      setEmail(demoEmail);
      setPassword(demoPassword);
    } catch (e: any) {
      setErr(e?.message ?? String(e));
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setErr(null);
    try {
      await lovable.auth.signInWithOAuth("google", { redirect_uri: `${window.location.origin}/onboarding` });
    } catch (e: any) {
      setErr(e?.message ?? String(e));
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-gradient-to-b from-[#07090c] via-[#0b1016] to-[#07090c]">
      <motion.div
        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0d1219]/80 backdrop-blur-xl p-8 shadow-2xl">
        <Link to="/" className="text-xs uppercase tracking-widest text-cyan-300/80">← FlowState</Link>
        <h1 className="mt-3 text-2xl font-semibold text-white">
          {mode === "signup" ? "Create your account" : "Welcome back"}
        </h1>
        <p className="mt-1 text-sm text-white/60">
          Cognitive Flow Engine for Adaptive Learning.
        </p>

        <button onClick={google}
          className="mt-6 w-full h-11 rounded-lg bg-white text-black font-medium hover:bg-white/90 transition">
          Continue with Google
        </button>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button disabled={busy} onClick={() => demoLogin("student")}
            className="h-10 rounded-lg border border-cyan-400/40 bg-cyan-400/10 text-cyan-200 text-sm font-medium hover:bg-cyan-400/20 transition disabled:opacity-50">
            Demo student
          </button>
          <button disabled={busy} onClick={() => demoLogin("teacher")}
            className="h-10 rounded-lg border border-violet-400/40 bg-violet-400/10 text-violet-200 text-sm font-medium hover:bg-violet-400/20 transition disabled:opacity-50">
            Demo teacher
          </button>
        </div>
        <p className="mt-2 text-[11px] text-white/40 text-center">
          One-click demo accounts — no email verification needed.
        </p>

        <div className="my-4 flex items-center gap-3 text-xs text-white/40">
          <div className="h-px flex-1 bg-white/10" /> or email <div className="h-px flex-1 bg-white/10" />
        </div>

        <form onSubmit={submit} className="space-y-3">
          {mode === "signup" && (
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Display name" className="w-full h-11 px-3 rounded-lg bg-black/30 border border-white/10 text-white placeholder:text-white/40" />
          )}
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
            placeholder="you@school.edu" className="w-full h-11 px-3 rounded-lg bg-black/30 border border-white/10 text-white placeholder:text-white/40" />
          <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (min 6 chars)" className="w-full h-11 px-3 rounded-lg bg-black/30 border border-white/10 text-white placeholder:text-white/40" />
          {err && <div className="text-sm text-red-400">{err}</div>}
          <button disabled={busy} type="submit"
            className="w-full h-11 rounded-lg bg-cyan-400 text-black font-semibold hover:bg-cyan-300 disabled:opacity-50 transition">
            {busy ? "…" : mode === "signup" ? "Create account" : "Sign in"}
          </button>
        </form>

        <button onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
          className="mt-4 w-full text-sm text-white/60 hover:text-white">
          {mode === "signin" ? "New here? Create an account" : "Already have an account? Sign in"}
        </button>
      </motion.div>
    </div>
  );
}
