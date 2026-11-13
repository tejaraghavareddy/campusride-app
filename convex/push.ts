import { v } from "convex/values";

import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { requireViewer } from "./authz";
import { getNotificationPreferences, raiseNotification } from "./lib";

/** Public VAPID key for `PushManager.subscribe`. Never the private key. */
export const publicKey = query({
  args: {},
  handler: async (ctx) => {
    await requireViewer(ctx);
    return {
      key: process.env.VAPID_PUBLIC_KEY ?? null,
      configured: Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY),
    };
  },
});

/** Whether this account has a browser subscription on the server. */
export const status = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await requireViewer(ctx);
    const subscriptions = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_user", (q) => q.eq("userId", viewer._id))
      .collect();
    const preferences = await getNotificationPreferences(ctx.db, viewer._id);
    return {
      configured: Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY),
      hasSubscription: subscriptions.length > 0,
      subscriptionCount: subscriptions.length,
      pushEnabled: preferences.pushEnabled,
    };
  },
});

const MAX_SUBSCRIPTIONS_PER_USER = 5;

/**
 * Stores a browser subscription for the signed-in user. Identity comes from the
 * session, so one user cannot register a push endpoint against another account.
 */
export const subscribe = mutation({
  args: {
    endpoint: v.string(),
    p256dh: v.string(),
    auth: v.string(),
    userAgent: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const viewer = await requireViewer(ctx);
    if (!args.endpoint.startsWith("https://") || args.endpoint.length > 2048) {
      throw new Error("Invalid push endpoint");
    }
    if (args.p256dh.length < 20 || args.auth.length < 8) {
      throw new Error("Invalid push subscription keys");
    }

    const now = Date.now();
    const existing = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_endpoint", (q) => q.eq("endpoint", args.endpoint))
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        userId: viewer._id,
        p256dh: args.p256dh,
        auth: args.auth,
        userAgent: args.userAgent,
        lastSeenAt: now,
      });
    } else {
      await ctx.db.insert("pushSubscriptions", {
        userId: viewer._id,
        endpoint: args.endpoint,
        p256dh: args.p256dh,
        auth: args.auth,
        userAgent: args.userAgent,
        createdAt: now,
        lastSeenAt: now,
      });
    }

    // Keep a bounded number of registrations per user, dropping the oldest.
    const subscriptions = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_user", (q) => q.eq("userId", viewer._id))
      .collect();
    if (subscriptions.length > MAX_SUBSCRIPTIONS_PER_USER) {
      const excess = subscriptions
        .sort((a, b) => a.lastSeenAt - b.lastSeenAt)
        .slice(0, subscriptions.length - MAX_SUBSCRIPTIONS_PER_USER);
      for (const subscription of excess) await ctx.db.delete(subscription._id);
    }

    const preferences = await getNotificationPreferences(ctx.db, viewer._id);
    await upsertPreferences(ctx, viewer._id, {
      ...preferences,
      pushEnabled: true,
    });

    return { subscribed: true };
  },
});

export const unsubscribe = mutation({
  args: { endpoint: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const viewer = await requireViewer(ctx);
    const subscriptions = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_user", (q) => q.eq("userId", viewer._id))
      .collect();

    let removed = 0;
    for (const subscription of subscriptions) {
      if (args.endpoint && subscription.endpoint !== args.endpoint) continue;
      await ctx.db.delete(subscription._id);
      removed += 1;
    }

    const remaining = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_user", (q) => q.eq("userId", viewer._id))
      .collect();
    const preferences = await getNotificationPreferences(ctx.db, viewer._id);
    await upsertPreferences(ctx, viewer._id, {
      ...preferences,
      pushEnabled: remaining.length > 0,
    });

    return { removed };
  },
});

/** Raise a test notification for the caller's own account. */
export const sendTest = mutation({
  args: {},
  handler: async (ctx) => {
    const viewer = await requireViewer(ctx);
    const notificationId = await raiseNotification(ctx, {
      userId: viewer._id,
      title: "CampusRide test notification",
      message: "If browser push is enabled and permitted, this alert also arrives as a push.",
      type: "system",
      category: "general",
    });
    return { notificationId };
  },
});

/** @internal Payload the delivery action should send, if still enabled. */
export const notificationForPush = internalQuery({
  args: { notificationId: v.id("notifications") },
  handler: async (ctx, args) => {
    const notification = await ctx.db.get(args.notificationId);
    if (!notification) return null;
    const preferences = await getNotificationPreferences(ctx.db, notification.userId);
    if (!preferences.pushEnabled) return null;
    return {
      notificationId: notification._id,
      userId: notification.userId,
      title: notification.title,
      body: notification.message,
      tag: notification.dedupeKey ?? notification._id,
      url: "/student/notifications",
    };
  },
});

/** @internal */
export const subscriptionsForUser = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const subscriptions = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .collect();
    return subscriptions.map((subscription) => ({
      endpoint: subscription.endpoint,
      p256dh: subscription.p256dh,
      auth: subscription.auth,
    }));
  },
});

/** @internal */
export const recordDelivery = internalMutation({
  args: {
    notificationId: v.id("notifications"),
    state: v.union(
      v.literal("sent"),
      v.literal("failed"),
      v.literal("no_subscription"),
      v.literal("not_configured"),
    ),
    error: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const notification = await ctx.db.get(args.notificationId);
    if (!notification) return;
    await ctx.db.patch(args.notificationId, {
      pushState: args.state,
      pushAttemptedAt: Date.now(),
      pushError: args.error?.slice(0, 300),
    });
  },
});

/** @internal */
export const removeSubscription = internalMutation({
  args: { endpoint: v.string() },
  handler: async (ctx, args) => {
    const subscription = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_endpoint", (q) => q.eq("endpoint", args.endpoint))
      .unique();
    if (subscription) await ctx.db.delete(subscription._id);
  },
});

async function upsertPreferences(
  ctx: MutationCtx,
  userId: Id<"users">,
  values: {
    busApproaching: boolean;
    tripStarted: boolean;
    tripCancelled: boolean;
    pushEnabled: boolean;
  },
) {
  const existing = await ctx.db
    .query("notificationPreferences")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .unique();
  const payload = { ...values, updatedAt: Date.now() };
  if (existing) {
    await ctx.db.patch(existing._id, payload);
  } else {
    await ctx.db.insert("notificationPreferences", { userId, ...payload });
  }
}
