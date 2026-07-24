import { createFileRoute, Outlet, useNavigate, Link, useLocation } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/use-auth";
import type { AppRole } from "@/lib/auth.functions";
import { ensureMyRole } from "@/lib/client-auth-role";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  component: AuthGate,
});

function AuthGate() {
  const nav = useNavigate();
  const loc = useLocation();
  const { session, role, loading, displayName, signOut, refreshRole } = useAuth();
  const applyingRef = useRef(false);
  const [resolvingRole, setResolvingRole] = useState(false);
  const [optimisticRole, setOptimisticRole] = useState<AppRole | null>(null);
  const effectiveRole = role ?? optimisticRole;

  useEffect(() => {
    if (loading) return;
    if (!session) {
      nav({ to: "/auth" });
      return;
    }
    if (!role && !applyingRef.current) {
      const storedPending = typeof window !== "undefined"
        ? sessionStorage.getItem("flowstate.pendingRole")
        : null;
      const metadataRole = session.user.user_metadata?.app_role;
      const pending = normalizeRole(storedPending) ?? normalizeRole(metadataRole);
      if (pending === "student" || pending === "teacher") {
        applyingRef.current = true;
        setOptimisticRole(pending);
        setResolvingRole(true);
        const metadataName = typeof session.user.user_metadata?.display_name === "string"
          ? session.user.user_metadata.display_name
          : undefined;
        ensureMyRole(pending, metadataName)
          .then(async () => {
            sessionStorage.removeItem("flowstate.pendingRole");
            const r = await refreshRole();
            const target = (r.role ?? pending) === "teacher" ? "/teacher" : "/learn";
            nav({ to: target });
          })
          .catch(() => {
            applyingRef.current = false;
            setResolvingRole(false);
            nav({ to: pending === "teacher" ? "/teacher" : "/learn" });
          });
        return;
      }
      if (!loc.pathname.startsWith("/onboarding") && !sessionStorage.getItem("flowstate.pendingRole")) nav({ to: "/auth" });
      return;
    }

    if (effectiveRole && loc.pathname.startsWith("/onboarding")) {
      nav({ to: effectiveRole === "teacher" ? "/teacher" : "/learn" });
      return;
    }

    const isTeacherLessonPreview = loc.pathname.startsWith("/learn/lessons/");
    if (effectiveRole === "teacher" && loc.pathname.startsWith("/learn") && !isTeacherLessonPreview) {
      nav({ to: "/teacher" });
      return;
    }

    if (effectiveRole === "student" && loc.pathname.startsWith("/teacher")) {
      nav({ to: "/learn" });
    }
  }, [session, role, effectiveRole, loading, loc.pathname, nav, refreshRole]);


  if (loading || !session || (resolvingRole && !effectiveRole) || (!effectiveRole && !loc.pathname.startsWith("/onboarding"))) {
    return (
      <div className="min-h-screen grid place-items-center bg-[#07090c] text-white/60">
        Loading…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#07090c] via-[#0b1016] to-[#07090c] text-white">
      <header className="border-b border-white/5 bg-black/30 backdrop-blur sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 font-semibold">
            <span className="w-6 h-6 rounded bg-gradient-to-br from-cyan-300 to-cyan-600" />
            FlowState
          </Link>
          <nav className="flex items-center gap-4 text-sm">
            {effectiveRole === "teacher" && <Link to="/teacher" className="text-white/70 hover:text-white [&.active]:text-cyan-300">Courses</Link>}
            {effectiveRole === "student" && <Link to="/learn" className="text-white/70 hover:text-white [&.active]:text-cyan-300">Learn</Link>}
            <Link to="/app" className="text-white/50 hover:text-white">Solo demo</Link>
            <span className="text-white/40 hidden sm:inline">{displayName ?? ""}</span>
            <button onClick={() => { void signOut().then(() => nav({ to: "/auth" })); }}
              className="text-white/60 hover:text-white">Sign out</button>
          </nav>
        </div>
      </header>
      <Outlet />
    </div>
  );
}

function normalizeRole(value: unknown): AppRole | null {
  return value === "student" || value === "teacher" ? value : null;
}
