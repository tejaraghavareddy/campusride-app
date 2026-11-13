import type { ReactNode } from "react";

import { ConvexCampusRideProvider } from "@/data/convex-provider";
import { convexClient } from "@/lib/convex";

export { useCampusRide } from "@/data/context";
export type { DataStatus } from "@/data/context";

/**
 * Data boundary for the whole app.
 *
 * Every screen reads the reactive `overview.snapshot` query and writes through
 * Convex mutations. There is no local fallback: the query resolves the caller
 * from their session, so an unauthenticated or unconfigured build cannot reach
 * campus data. Set `VITE_CONVEX_URL` and deploy the backend to use the app.
 */
export function CampusRideProvider({ children }: { children: ReactNode }) {
  if (!convexClient) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-hairline bg-white p-6 shadow-soft">
          <h1 className="text-lg font-bold text-ink">Connect the CampusRide backend</h1>
          <p className="mt-2 text-[13px] leading-relaxed text-ink-muted">
            This build has no Convex deployment configured. Set{" "}
            <code className="rounded bg-canvas px-1 py-0.5">VITE_CONVEX_URL</code> to your
            deployment URL (for example from{" "}
            <code className="rounded bg-canvas px-1 py-0.5">npx convex dev</code>) and reload. Sign-in
            and every screen depend on the backend, so there is deliberately no offline mode.
          </p>
        </div>
      </div>
    );
  }
  return <ConvexCampusRideProvider>{children}</ConvexCampusRideProvider>;
}
