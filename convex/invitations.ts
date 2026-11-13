import { v } from "convex/values";

import { query, mutation } from "./_generated/server";
import { requireAdmin, getViewer } from "./authz";
import { serviceDate } from "./lib";
import { inviteRoleValidator } from "./validators";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateCode() {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((byte) => ALPHABET[byte % ALPHABET.length])
    .join("");
}

/** Codes are stored only as SHA-256 hashes. */
async function hashCode(code: string) {
  const normalized = code.trim().toUpperCase().replace(/[\s-]/g, "");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(normalized));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

/** Admins issue one invitation per person and role. Admin rows never appear. */
export const create = mutation({
  args: {
    email: v.string(),
    role: inviteRoleValidator,
    collegeId: v.optional(v.string()),
    assignedRouteId: v.optional(v.id("routes")),
    pickupStopId: v.optional(v.string()),
    assignedVehicleId: v.optional(v.id("vehicles")),
    ttlDays: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const email = normalizeEmail(args.email);
    if (!email.includes("@") || email.length < 5) throw new Error("Enter a valid email address");

    if (args.role === "driver" && !args.assignedVehicleId) {
      throw new Error("Assign a vehicle before inviting a driver");
    }
    if (args.role === "student" && !args.assignedRouteId) {
      throw new Error("Assign a route before inviting a student");
    }

    const existingUser = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", email))
      .first();
    if (existingUser?.role) {
      throw new Error("This email already belongs to a CampusRide account");
    }

    const now = Date.now();
    const previous = await ctx.db
      .query("invitations")
      .withIndex("by_email", (q) => q.eq("email", email))
      .collect();
    if (previous.some((invitation) => invitation.usedAt === null && invitation.expiresAt > now)) {
      throw new Error("An active invitation already exists for this email");
    }

    if (args.assignedVehicleId) {
      const vehicle = await ctx.db.get(args.assignedVehicleId);
      if (!vehicle) throw new Error("Vehicle not found");
      if (args.role === "driver" && vehicle.driverId) {
        throw new Error(`Bus ${vehicle.registrationNumber} already has a driver`);
      }
      if (
        args.assignedRouteId &&
        vehicle.routeId &&
        vehicle.routeId !== args.assignedRouteId
      ) {
        throw new Error(`Bus ${vehicle.registrationNumber} is assigned to another route`);
      }
    }

    if (args.assignedRouteId && args.pickupStopId) {
      const route = await ctx.db.get(args.assignedRouteId);
      if (!route) throw new Error("Route not found");
      if (!route.pickupStops.some((stop) => stop.stopId === args.pickupStopId)) {
        throw new Error("Pickup stop does not belong to that route");
      }
    }

    const code = generateCode();
    const expiresAt = now + (args.ttlDays ?? 7) * 86_400_000;
    const invitationId = await ctx.db.insert("invitations", {
      email,
      role: args.role,
      codeHash: await hashCode(code),
      createdBy: admin._id,
      createdAt: now,
      expiresAt,
      usedAt: null,
      collegeId: args.collegeId?.trim() || undefined,
      assignedRouteId: args.assignedRouteId,
      pickupStopId: args.pickupStopId,
      assignedVehicleId: args.assignedVehicleId,
    });

    // The plaintext code is returned once and never stored.
    return { invitationId, code, expiresAt, email };
  },
});

/** Invitation list for the admin console; hashes and codes are never exposed. */
export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const invitations = await ctx.db
      .query("invitations")
      .withIndex("by_created")
      .order("desc")
      .take(100);
    return invitations.map(({ codeHash: _codeHash, ...invitation }) => ({
      ...invitation,
      expired: invitation.expiresAt < Date.now(),
    }));
  },
});

export const revoke = mutation({
  args: { invitationId: v.id("invitations") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const invitation = await ctx.db.get(args.invitationId);
    if (!invitation) throw new Error("Invitation not found");
    if (invitation.usedAt) throw new Error("This invitation has already been used");
    await ctx.db.delete(args.invitationId);
    return true;
  },
});

/**
 * Redeems an invitation for the signed-in account.
 *
 * The role comes from the invitation, never from the client, and the email must
 * match the authenticated account. Codes are single use and expire.
 */
export const redeem = mutation({
  args: {
    code: v.string(),
    collegeId: v.optional(v.string()),
    phone: v.optional(v.string()),
    guardianPhone: v.optional(v.string()),
    department: v.optional(v.string()),
    year: v.optional(v.number()),
    name: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    if (!viewer) throw new Error("Not authenticated");
    if (viewer.role) throw new Error("Your account is already set up");

    const email = normalizeEmail(viewer.email ?? "");
    if (!email) throw new Error("Your account has no email address");

    const codeHash = await hashCode(args.code);
    const invitation = await ctx.db
      .query("invitations")
      .withIndex("by_code_hash", (q) => q.eq("codeHash", codeHash))
      .first();

    if (!invitation) throw new Error("That invitation code is not valid");
    if (invitation.usedAt !== null) throw new Error("This invitation has already been used");
    if (invitation.expiresAt < Date.now()) throw new Error("This invitation has expired");
    if (invitation.email !== email) {
      throw new Error("This invitation was issued to a different email address");
    }

    const collegeId = (args.collegeId?.trim() || invitation.collegeId || "").trim();
    // Students need a roll number; a driver is identified by their licence and
    // vehicle, so the college ID stays optional for them.
    if (!collegeId && invitation.role === "student") {
      throw new Error("A college ID is required to finish onboarding");
    }

    if (collegeId) {
      const duplicate = await ctx.db
        .query("users")
        .withIndex("by_college_id", (q) => q.eq("collegeId", collegeId))
        .first();
      if (duplicate && duplicate._id !== viewer._id) {
        throw new Error("That college ID is already registered");
      }
    }

    let assignedRouteId = invitation.assignedRouteId;
    let assignedVehicleId = invitation.assignedVehicleId;

    const assignedRoute = assignedRouteId ? await ctx.db.get(assignedRouteId) : null;
    if (assignedRouteId && !assignedRoute) {
      throw new Error("The invited route no longer exists");
    }
    if (invitation.role === "student" && !assignedRouteId) {
      throw new Error("This invitation has no route assigned; ask the transport office for a new one");
    }
    if (assignedVehicleId) {
      const invitedVehicle = await ctx.db.get(assignedVehicleId);
      if (!invitedVehicle) throw new Error("The invited vehicle no longer exists");
      if (
        assignedRouteId &&
        invitedVehicle.routeId &&
        invitedVehicle.routeId !== assignedRouteId
      ) {
        throw new Error("The invited bus does not serve the invited route");
      }
    }

    if (invitation.role === "driver" && assignedVehicleId) {
      const vehicle = await ctx.db.get(assignedVehicleId);
      if (!vehicle) throw new Error("The invited vehicle no longer exists");
      if (vehicle.driverId && vehicle.driverId !== viewer._id) {
        throw new Error("That vehicle already has a driver");
      }
      await ctx.db.patch(assignedVehicleId, {
        driverId: viewer._id,
        routeId: vehicle.routeId,
      });
      assignedRouteId = assignedRouteId ?? vehicle.routeId;
    }

    await ctx.db.patch(viewer._id, {
      role: invitation.role,
      ...(collegeId ? { collegeId } : {}),
      status: "active",
      joinedOn: viewer.joinedOn ?? serviceDate(),
      assignedRouteId,
      assignedVehicleId,
      pickupStopId: invitation.pickupStopId,
      phone: args.phone?.trim() || viewer.phone,
      guardianPhone: args.guardianPhone?.trim() || viewer.guardianPhone,
      department: args.department?.trim() || viewer.department,
      year: args.year ?? viewer.year,
      ...(args.name?.trim() && !viewer.name ? { name: args.name.trim() } : {}),
    });

    await ctx.db.patch(invitation._id, { usedAt: Date.now(), usedBy: viewer._id });

    return { role: invitation.role };
  },
});

/** Pending accounts can see their invitation state without a role. */
export const myStatus = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await getViewer(ctx);
    if (!viewer) return null;
    return {
      name: viewer.name ?? null,
      email: viewer.email ?? null,
      role: viewer.role ?? null,
      onboardingRequired: !viewer.role,
    };
  },
});
