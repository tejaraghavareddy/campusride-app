import { v } from "convex/values";

import type { Doc } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { requireAdmin, requireViewer } from "./authz";
import { getNotificationPreferences, raiseNotification } from "./lib";
import { notificationTypeValidator } from "./validators";

async function assertCanAccessUser(
  ctx: Parameters<typeof requireViewer>[0],
  targetUserId: Doc<"users">["_id"],
) {
  const viewer = await requireViewer(ctx);
  if (viewer.role !== "admin" && viewer._id !== targetUserId) {
    throw new Error("You can only access your own notifications");
  }
  return viewer;
}

export const listForUser = query({
  args: {
    userId: v.id("users"),
    unreadOnly: v.optional(v.boolean()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await assertCanAccessUser(ctx, args.userId);
    const limit = Math.min(args.limit ?? 50, 100);

    if (args.unreadOnly) {
      const unread = await ctx.db
        .query("notifications")
        .withIndex("by_user_read", (q) => q.eq("userId", args.userId).eq("readAt", null))
        .collect();
      return unread.sort((a, b) => b.createdAt - a.createdAt).slice(0, limit);
    }

    return await ctx.db
      .query("notifications")
      .withIndex("by_user_created", (q) => q.eq("userId", args.userId))
      .order("desc")
      .take(limit);
  },
});

export const unreadCount = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    await assertCanAccessUser(ctx, args.userId);
    const unread = await ctx.db
      .query("notifications")
      .withIndex("by_user_read", (q) => q.eq("userId", args.userId).eq("readAt", null))
      .collect();
    return unread.length;
  },
});

export const markRead = mutation({
  args: { notificationId: v.id("notifications"), userId: v.id("users") },
  handler: async (ctx, args) => {
    const viewer = await assertCanAccessUser(ctx, args.userId);
    const notification = await ctx.db.get(args.notificationId);
    if (!notification) throw new Error("Notification not found");
    if (notification.userId !== args.userId) {
      throw new Error("This notification belongs to another user");
    }
    if (viewer.role !== "admin" && notification.userId !== viewer._id) {
      throw new Error("You can only read your own notifications");
    }
    if (notification.readAt) return notification.readAt;

    const now = Date.now();
    await ctx.db.patch(args.notificationId, { readAt: now });
    return now;
  },
});

export const markAllRead = mutation({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    await assertCanAccessUser(ctx, args.userId);
    const unread = await ctx.db
      .query("notifications")
      .withIndex("by_user_read", (q) => q.eq("userId", args.userId).eq("readAt", null))
      .collect();

    const now = Date.now();
    for (const notification of unread) {
      await ctx.db.patch(notification._id, { readAt: now });
    }
    return unread.length;
  },
});

/** Only the transport office can broadcast notices. */
export const create = mutation({
  args: {
    userId: v.id("users"),
    title: v.string(),
    message: v.string(),
    type: notificationTypeValidator,
    tripId: v.optional(v.id("trips")),
    routeId: v.optional(v.id("routes")),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    await raiseNotification(ctx, args);
    return true;
  },
});

/** The signed-in user's notification preferences (defaults when unset). */
export const preferences = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await requireViewer(ctx);
    return await getNotificationPreferences(ctx.db, viewer._id);
  },
});

/** Update in-app categories or the Web Push opt-in. */
export const updatePreferences = mutation({
  args: {
    busApproaching: v.optional(v.boolean()),
    tripStarted: v.optional(v.boolean()),
    tripCancelled: v.optional(v.boolean()),
    pushEnabled: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const viewer = await requireViewer(ctx);
    const current = await getNotificationPreferences(ctx.db, viewer._id);
    const next = {
      busApproaching: args.busApproaching ?? current.busApproaching,
      tripStarted: args.tripStarted ?? current.tripStarted,
      tripCancelled: args.tripCancelled ?? current.tripCancelled,
      pushEnabled: args.pushEnabled ?? current.pushEnabled,
    };

    const existing = await ctx.db
      .query("notificationPreferences")
      .withIndex("by_user", (q) => q.eq("userId", viewer._id))
      .unique();
    const payload = { ...next, updatedAt: Date.now() };
    if (existing) await ctx.db.patch(existing._id, payload);
    else await ctx.db.insert("notificationPreferences", { userId: viewer._id, ...payload });

    return next;
  },
});
