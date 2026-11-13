import { AlertTriangle, DatabaseZap, Loader2, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";

import { BrandMark } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { useCampusRide } from "@/data/context";
import type { Role } from "@/data/types";

/**
 * Blocks the role layouts until the reactive query has real data.
 *
 * Loading and query errors are handled here instead of inside every page, so
 * screens can keep assuming their records exist. A connection failure offers a
 * resubscribe, and an empty deployment offers the one-time demo seed.
 */
export function DataGate({ role, children }: { role: Role; children: ReactNode }) {
  const { status, error, retry, db, currentStudent, currentDriver } = useCampusRide();

  if (status === "loading") {
    return (
      <BackendShell
        icon={<Loader2 className="size-5 animate-spin text-brand-700" />}
        title="Connecting to CampusRide"
        description="Loading the transport records from the Convex deployment."
      >
        <div className="mt-6 space-y-3">
          {[0, 1, 2].map((row) => (
            <div key={row} className="flex items-center gap-3">
              <div className="size-10 animate-pulse rounded-xl bg-brand-50" />
              <div className="flex-1 space-y-2">
                <div className="h-3 w-2/3 animate-pulse rounded-full bg-canvas" />
                <div className="h-2.5 w-1/3 animate-pulse rounded-full bg-canvas" />
              </div>
            </div>
          ))}
        </div>
      </BackendShell>
    );
  }

  if (status === "error") {
    return (
      <BackendShell
        icon={<AlertTriangle className="size-5 text-rose-600" />}
        title="Could not reach the transport backend"
        description={
          error?.message ??
          "The Convex query failed. Check the deployment URL and that the functions are pushed."
        }
      >
        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Button onClick={retry} className="flex-1">
            <RefreshCw className="size-4" /> Try again
          </Button>
          <a
            href="/"
            className="inline-flex h-10 flex-1 items-center justify-center rounded-xl border border-hairline text-sm font-semibold text-ink-soft transition-colors hover:border-brand-200 hover:text-brand-700"
          >
            Back to website
          </a>
        </div>
        <p className="mt-4 text-[11px] leading-relaxed text-ink-muted">
          Deploy with <code className="rounded bg-canvas px-1 py-0.5">npx convex deploy</code> and
          confirm <code className="rounded bg-canvas px-1 py-0.5">VITE_CONVEX_URL</code> points at
          the same deployment.
        </p>
      </BackendShell>
    );
  }

  if (status === "empty") {
    return (
      <BackendShell
        icon={<DatabaseZap className="size-5 text-brand-700" />}
        title="The transport database is empty"
        description="This deployment is connected but has no college records yet. Seed the demo fleet from the Convex CLI, or add vehicles, routes and invitations from the admin console."
      >
        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <a
            href="/"
            className="inline-flex h-10 flex-1 items-center justify-center rounded-xl border border-hairline text-sm font-semibold text-ink-soft transition-colors hover:border-brand-200 hover:text-brand-700"
          >
            Back to website
          </a>
        </div>
      </BackendShell>
    );
  }

  if (role === "student" && (!currentStudent.id || !currentStudent.routeId || db.routes.length === 0)) {
    return (
      <BackendShell
        icon={<AlertTriangle className="size-5 text-amber-600" />}
        title="No route assigned yet"
        description="This student account has no bus route. Ask the transport office to assign a route and pickup stop."
      >
        <a
          href="/login"
          className="mt-6 inline-flex h-10 items-center justify-center rounded-xl border border-hairline px-4 text-sm font-semibold text-ink-soft hover:border-brand-200"
        >
          Back to sign in
        </a>
      </BackendShell>
    );
  }

  if (role === "driver" && (!currentDriver.id || !currentDriver.routeId)) {
    return (
      <BackendShell
        icon={<AlertTriangle className="size-5 text-amber-600" />}
        title="No vehicle or route assigned"
        description="This driver account is not linked to a vehicle and route yet. Ask the transport office to assign both from the admin console."
      >
        <p className="mt-6 rounded-xl bg-canvas px-3.5 py-3 text-[12px] leading-relaxed text-ink-muted">
          A driver can only publish a location for the vehicle assigned to their account.
        </p>
      </BackendShell>
    );
  }

  return <>{children}</>;
}

function BackendShell({
  icon,
  title,
  description,
  children,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-md animate-fade-up rounded-2xl border border-hairline bg-white p-6 shadow-soft sm:p-8">
        <div className="flex items-center gap-2.5">
          <BrandMark />
          <span className="font-display text-[17px] font-extrabold tracking-tight text-ink">
            CampusRide
          </span>
        </div>
        <span className="mt-6 flex size-10 items-center justify-center rounded-xl bg-brand-50">
          {icon}
        </span>
        <h1 className="mt-3 text-lg font-bold text-ink">{title}</h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-muted">{description}</p>
        {children}
      </div>
    </div>
  );
}
