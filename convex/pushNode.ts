"use node";

import { v } from "convex/values";
import webpush from "web-push";

import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";

/**
 * Web Push delivery.
 *
 * Kept in a `"use node"` module because the `web-push` library needs Node's
 * crypto. The notification is re-read inside the action, and the outcome is
 * recorded on the notification itself — a push is only reported as sent when
 * the push service accepted at least one endpoint. Delivery to the device is
 * still outside our control, so the UI does not promise it.
 *
 * A native Android build can add an FCM module beside this one; the notification
 * records and preferences stay identical.
 */
export const deliver = internalAction({
  args: { notificationId: v.id("notifications") },
  handler: async (ctx, args) => {
    const payload = await ctx.runQuery(internal.push.notificationForPush, {
      notificationId: args.notificationId,
    });
    if (!payload) return { state: "skipped" as const };

    const subscriptions = await ctx.runQuery(internal.push.subscriptionsForUser, {
      userId: payload.userId,
    });

    if (subscriptions.length === 0) {
      await ctx.runMutation(internal.push.recordDelivery, {
        notificationId: args.notificationId,
        state: "no_subscription",
      });
      return { state: "no_subscription" as const };
    }

    const publicKey = process.env.VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;
    if (!publicKey || !privateKey) {
      await ctx.runMutation(internal.push.recordDelivery, {
        notificationId: args.notificationId,
        state: "not_configured",
      });
      return { state: "not_configured" as const };
    }

    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT ?? "mailto:transport@northline.edu.in",
      publicKey,
      privateKey,
    );

    const body = JSON.stringify({
      title: payload.title,
      body: payload.body,
      tag: payload.tag,
      url: payload.url,
    });

    let sent = 0;
    let failed = 0;
    let lastError: string | undefined;

    for (const subscription of subscriptions) {
      try {
        await webpush.sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: { p256dh: subscription.p256dh, auth: subscription.auth },
          },
          body,
          { TTL: 600, urgency: "high" },
        );
        sent += 1;
      } catch (error) {
        failed += 1;
        const statusCode = (error as { statusCode?: number }).statusCode;
        lastError = error instanceof Error ? error.message : "Push delivery failed";

        // Gone or expired registrations are removed so future sends stay clean.
        if (statusCode === 404 || statusCode === 410) {
          await ctx.runMutation(internal.push.removeSubscription, {
            endpoint: subscription.endpoint,
          });
        }
      }
    }

    const state = sent > 0 ? ("sent" as const) : ("failed" as const);
    await ctx.runMutation(internal.push.recordDelivery, {
      notificationId: args.notificationId,
      state,
      error: sent > 0 ? undefined : lastError,
    });

    return { state, sent, failed };
  },
});
