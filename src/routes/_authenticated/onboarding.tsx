import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { setMyRole } from "@/lib/auth.functions";
import { useAuth } from "@/lib/use-auth";
import { motion } from "framer-motion";

export const Route = createFileRoute("/_authenticated/onboarding")({
  component: Onboarding,
});

function Onboarding() {
  const { role, displayName } = useAuth();
  const [name, setName] = useState(displayName ?? "");
  const [busy, setBusy] = useState<null | "student" | "teacher">(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (role) {
      // Already onboarded — hard nav so AuthGate picks up fresh role
      window.location.replace(role === "teacher" ? "/teacher" : "/learn");
    }
  }, [role]);

  async function pick(r: "student" | "teacher") {
    setBusy(r); setErr(null);
    try {
      await setMyRole({ data: { role: r, displayName: name || undefined } });
      // Hard reload so every useAuth() instance (incl. AuthGate) re-fetches role.
      // Without this, AuthGate keeps role=null and bounces back to /onboarding.
      window.location.replace(r === "teacher" ? "/teacher" : "/learn");
    } catch (e: any) {
      setErr(e?.message ?? String(e));
      setBusy(null);
    }
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-16">
      <h1 className="text-3xl font-semibold">Welcome to FlowState</h1>
      <p className="mt-2 text-white/60">Tell us who you are. This decides which workspace we open for you.</p>

      <label className="block mt-8 text-sm text-white/70">Display name</label>
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Priya S."
        className="mt-1 w-full max-w-sm h-10 px-3 rounded-lg bg-black/30 border border-white/10" />

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {[
          { id: "student" as const, title: "I'm a student", body: "Study lessons your teachers publish. Get an AI tutor that adapts to your focus, confusion, and stress in real time." },
          { id: "teacher" as const, title: "I'm a teacher", body: "Publish lessons and see anonymised heatmaps of where students lose focus — so you know exactly which sections to rewrite." },
        ].map((opt) => (
          <motion.button key={opt.id} whileHover={{ y: -2 }} onClick={() => pick(opt.id)}
            disabled={busy !== null}
            className="text-left rounded-2xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.06] p-6 disabled:opacity-50">
            <div className="text-lg font-semibold">{opt.title}</div>
            <div className="mt-2 text-sm text-white/60">{opt.body}</div>
            <div className="mt-4 text-cyan-300 text-sm">{busy === opt.id ? "Setting up…" : "Continue →"}</div>
          </motion.button>
        ))}
      </div>
      {err && <div className="mt-6 text-red-400 text-sm">{err}</div>}
      <p className="mt-8 text-xs text-white/40">Your role is stored securely and can only be changed by contacting support.</p>
    </div>
  );
}
