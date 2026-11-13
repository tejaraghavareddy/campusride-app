import { getAuthUserId } from "@convex-dev/auth/server";

import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";

/**
 * Server-side identity and role checks.
 *
 * The only source of a caller's identity is `ctx.auth`, and the only source of
 * their role is the `users` document. No helper reads a role or user id from
 * function arguments.
 */

export type ViewerCtx = QueryCtx | MutationCtx;
export type Role = "student" | "driver" | "admin";

export async function getViewer(ctx: ViewerCtx): Promise<Doc<"users"> | null> {
  const userId = await getAuthUserId(ctx);
  if (!userId) return null;
  return await ctx.db.get(userId as Id<"users">);
}

export async function requireViewer(ctx: ViewerCtx): Promise<Doc<"users">> {
  const user = await getViewer(ctx);
  if (!user) throw new Error("Not authenticated");
  if (!user.role) {
    throw new Error("Account setup is incomplete: redeem your invitation code first");
  }
  if (user.status === "inactive") throw new Error("This account is deactivated");
  return user;
}

export async function requireRole(ctx: ViewerCtx, allowed: Role[]): Promise<Doc<"users">> {
  const user = await requireViewer(ctx);
  if (!allowed.includes(user.role as Role)) {
    throw new Error("You do not have permission to perform this action");
  }
  return user;
}

export const requireAdmin = (ctx: ViewerCtx) => requireRole(ctx, ["admin"]);

/** Students may only read the route they are assigned to. */
export function assertStudentRoute(user: Doc<"users">, routeId: Id<"routes"> | undefined | null) {
  if (user.role === "student" && routeId && user.assignedRouteId !== routeId) {
    throw new Error("You can only access your assigned route");
  }
}

/** Drivers may only touch the vehicle assigned to them. */
export function assertDriverVehicle(user: Doc<"users">, vehicleId: Id<"vehicles">) {
  if (user.role !== "driver" || user.assignedVehicleId !== vehicleId) {
    throw new Error("You can only access the vehicle assigned to you");
  }
}
