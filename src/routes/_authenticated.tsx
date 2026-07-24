import { createFileRoute, Outlet, useNavigate, Link, useLocation } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/use-auth";
import type { AppRole } from "@/lib/auth.functions";
import { ensureMyRole } from "@/lib/client-auth-role";
import { ThemeToggle } from "@/components/ThemeToggle";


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
      <div className="min-h-screen grid place-items-center bg-background text-muted-foreground">
        Loading…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div aria-hidden className="pointer-events-none fixed inset-0 z-0 bg-hero" />
      <header className="glass sticky top-0 z-30 border-b border-border/60">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2 font-display text-[14px] font-semibold tracking-tight">
            <span className="h-5 w-5 rounded-md" style={{ background: "var(--gradient-cyan)", boxShadow: "0 0 14px -4px var(--cyan-glow)" }} />
            FlowState
          </Link>
          <nav className="flex items-center gap-4 text-[13px]">
            {effectiveRole === "teacher" && <Link to="/teacher" className="text-muted-foreground transition-colors hover:text-foreground [&.active]:text-primary">Courses</Link>}
            {effectiveRole === "student" && <Link to="/learn" className="text-muted-foreground transition-colors hover:text-foreground [&.active]:text-primary">Learn</Link>}
            <Link to="/app" className="text-muted-foreground transition-colors hover:text-foreground">Solo demo</Link>
            <span className="hidden text-muted-foreground/80 sm:inline">{displayName ?? ""}</span>
            <ThemeToggle />
            <button onClick={() => { void signOut().then(() => nav({ to: "/auth" })); }}
              className="text-muted-foreground transition-colors hover:text-foreground">Sign out</button>
          </nav>
        </div>
      </header>
      <div className="relative z-10">
        <Outlet />
      </div>
    </div>
  );
}


function normalizeRole(value: unknown): AppRole | null {
  return value === "student" || value === "teacher" ? value : null;
}
