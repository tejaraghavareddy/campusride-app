import { v } from "convex/values";

import type { Doc } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { getViewer, requireAdmin, requireRole, requireViewer } from "./authz";
import { requireUser } from "./lib";
import { dutyValidator, memberStatusValidator } from "./validators";

/** The signed-in account and its campus profile. */
export const me = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await getViewer(ctx);
    if (!viewer) return null;
    return {
      _id: viewer._id,
      name: viewer.name ?? null,
      email: viewer.email ?? null,
      role: viewer.role ?? null,
      collegeId: viewer.collegeId ?? null,
      status: viewer.status ?? "active",
      onboardingRequired: !viewer.role,
      assignedRouteId: viewer.assignedRouteId ?? null,
      assignedVehicleId: viewer.assignedVehicleId ?? null,
      pickupStopId: viewer.pickupStopId ?? null,
    };
  },
});

/** Admin-only directory. */
export const list = query({
  args: { role: v.optional(v.union(v.literal("student"), v.literal("driver"), v.literal("admin"))) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const users = args.role
      ? await ctx.db
          .query("users")
          .withIndex("by_role", (q) => q.eq("role", args.role!))
          .collect()
      : await ctx.db.query("users").collect();

    return await Promise.all(
      users.map(async (user) => ({
        ...user,
        route: user.assignedRouteId ? await ctx.db.get(user.assignedRouteId) : null,
        vehicle: user.assignedVehicleId ? await ctx.db.get(user.assignedVehicleId) : null,
      })),
    );
  },
});

/** A user can read their own profile; admins can read anyone's. */
export const get = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const viewer = await requireViewer(ctx);
    if (viewer.role !== "admin" && viewer._id !== args.userId) {
      throw new Error("You can only view your own profile");
    }
    const user = await ctx.db.get(args.userId);
    if (!user) return null;
    return {
      ...user,
      route: user.assignedRouteId ? await ctx.db.get(user.assignedRouteId) : null,
      vehicle: user.assignedVehicleId ? await ctx.db.get(user.assignedVehicleId) : null,
    };
  },
});

/** Admin-only profile and assignment updates. */
export const update = mutation({
  args: {
    userId: v.id("users"),
    name: v.optional(v.string()),
    email: v.optional(v.string()),
    collegeId: v.optional(v.string()),
    assignedVehicleId: v.optional(v.union(v.id("vehicles"), v.null())),
    assignedRouteId: v.optional(v.union(v.id("routes"), v.null())),
    pickupStopId: v.optional(v.union(v.string(), v.null())),
    phone: v.optional(v.string()),
    guardianPhone: v.optional(v.string()),
    department: v.optional(v.string()),
    year: v.optional(v.number()),
    status: v.optional(memberStatusValidator),
    joinedOn: v.optional(v.string()),
    licenseNo: v.optional(v.string()),
    experienceYears: v.optional(v.number()),
    rating: v.optional(v.number()),
    duty: v.optional(dutyValidator),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const user = await requireUser(ctx.db, args.userId);
    const { userId, ...rest } = args;
    if (
      rest.assignedVehicleId !== undefined ||
      rest.assignedRouteId !== undefined ||
      rest.pickupStopId !== undefined
    ) {
      throw new Error(
        "Change route, bus or pickup assignments through admin.assignStudent or admin.assignDriver",
      );
    }
    const patch: Partial<Doc<"users">> = {};

    if (rest.name !== undefined) patch.name = rest.name;
    if (rest.collegeId !== undefined) patch.collegeId = rest.collegeId;
    if (rest.phone !== undefined) patch.phone = rest.phone;
    if (rest.guardianPhone !== undefined) patch.guardianPhone = rest.guardianPhone;
    if (rest.department !== undefined) patch.department = rest.department;
    if (rest.year !== undefined) patch.year = rest.year;
    if (rest.status !== undefined) patch.status = rest.status;
    if (rest.joinedOn !== undefined) patch.joinedOn = rest.joinedOn;
    if (rest.licenseNo !== undefined) patch.licenseNo = rest.licenseNo;
    if (rest.experienceYears !== undefined) patch.experienceYears = rest.experienceYears;
    if (rest.rating !== undefined) patch.rating = rest.rating;
    if (rest.duty !== undefined) patch.duty = rest.duty;

    if (rest.email !== undefined) {
      const email = rest.email.trim().toLowerCase();
      const duplicate = await ctx.db
        .query("users")
        .withIndex("email", (q) => q.eq("email", email))
        .first();
      if (duplicate && duplicate._id !== userId) {
        throw new Error(`A user with the email ${email} already exists`);
      }
      patch.email = email;
    }

    await ctx.db.patch(userId, patch);
    return userId;
  },
});

/** A driver may set their own duty state; admins may set anyone's. */
export const setDuty = mutation({
  args: { userId: v.id("users"), duty: dutyValidator },
  handler: async (ctx, args) => {
    const viewer = await requireViewer(ctx);
    if (viewer.role !== "admin" && viewer._id !== args.userId) {
      throw new Error("You can only change your own duty status");
    }
    const user = await requireUser(ctx.db, args.userId);
    if (user.role !== "driver") throw new Error("Only drivers have a duty status");
    await ctx.db.patch(args.userId, { duty: args.duty });
    return args.duty;
  },
});

/** Admin-only removal. Auth credentials stay with the sign-in provider. */
export const remove = mutation({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    await requireRole(ctx, ["admin"]);
    const user = await requireUser(ctx.db, args.userId);

    if (user.role === "admin") {
      throw new Error("Admin accounts cannot be removed from the console");
    }

    if (user.role === "driver") {
      const trip = await ctx.db
        .query("trips")
        .withIndex("by_driver_date", (q) => q.eq("driverId", args.userId))
        .first();
      if (trip) {
        throw new Error(
          "This driver has trip history. Set the account to inactive instead of deleting it.",
        );
      }
    }

    if (user.role === "driver") {
      const vehicle = await ctx.db
        .query("vehicles")
        .withIndex("by_driver", (q) => q.eq("driverId", args.userId))
        .first();
      if (vehicle) await ctx.db.patch(vehicle._id, { driverId: undefined });
    }

    // Keep the route's boarding count correct when a student leaves.
    if (user.role === "student" && user.assignedRouteId && user.pickupStopId) {
      const route = await ctx.db.get(user.assignedRouteId);
      if (route) {
        await ctx.db.patch(route._id, {
          pickupStops: route.pickupStops.map((stop) =>
            stop.stopId === user.pickupStopId
              ? { ...stop, studentsCount: Math.max(0, stop.studentsCount - 1) }
              : stop,
          ),
        });
      }
    }

    const notifications = await ctx.db
      .query("notifications")
      .withIndex("by_user_created", (q) => q.eq("userId", args.userId))
      .collect();
    for (const notification of notifications) await ctx.db.delete(notification._id);

    const preferences = await ctx.db
      .query("notificationPreferences")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .collect();
    for (const preference of preferences) await ctx.db.delete(preference._id);

    const subscriptions = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .collect();
    for (const subscription of subscriptions) await ctx.db.delete(subscription._id);

    // Revoke the credentials as well as the profile, so removal cannot leave a
    // working login behind.
    const sessions = await ctx.db
      .query("authSessions")
      .withIndex("userId", (q) => q.eq("userId", args.userId))
      .collect();
    for (const session of sessions) {
      const tokens = await ctx.db
        .query("authRefreshTokens")
        .withIndex("sessionId", (q) => q.eq("sessionId", session._id))
        .collect();
      for (const token of tokens) await ctx.db.delete(token._id);
      await ctx.db.delete(session._id);
    }

    const accounts = await ctx.db
      .query("authAccounts")
      .withIndex("userIdAndProvider", (q) => q.eq("userId", args.userId))
      .collect();
    for (const account of accounts) {
      const codes = await ctx.db
        .query("authVerificationCodes")
        .withIndex("accountId", (q) => q.eq("accountId", account._id))
        .collect();
      for (const code of codes) await ctx.db.delete(code._id);
      await ctx.db.delete(account._id);
    }

    await ctx.db.delete(args.userId);
    return true;
  },
});
