import { useConvexAuth } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";

import { api } from "@convex/_generated/api";
import { roleMeta } from "@/components/layout/nav";
import type { Role } from "@/data/types";

function SessionLoading() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-canvas">
      <Loader2 className="size-6 animate-spin text-brand-700" />
      <p className="text-[13px] text-ink-muted">Checking your session…</p>
    </div>
  );
}

/**
 * Route guard for the role dashboards.
 *
 * The role is read from `users.me`, which resolves the caller's identity on the
 * server. A user who is signed in but holds a different role is redirected to
 * their own dashboard rather than shown this one.
 */
export function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");

  if (isLoading) return <SessionLoading />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (me === undefined) return <SessionLoading />;
  if (!me) return <Navigate to="/login" replace />;
  if (me.onboardingRequired || !me.role) return <Navigate to="/onboarding" replace />;
  if (me.role !== role) return <Navigate to={roleMeta[me.role].dashboard} replace />;

  return <>{children}</>;
}

/** Signed-out visitors only; signed-in users go to their dashboard. */
export function RedirectIfSignedIn({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");

  if (isAuthenticated && me) {
    return (
      <Navigate to={me.onboardingRequired ? "/onboarding" : roleMeta[me.role ?? "student"].dashboard} replace />
    );
  }
  return <>{children}</>;
}
