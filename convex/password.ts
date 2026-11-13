import {
  getAuthSessionId,
  getAuthUserId,
  invalidateSessions,
  modifyAccountCredentials,
  retrieveAccount,
} from "@convex-dev/auth/server";
import { v } from "convex/values";

import { api } from "./_generated/api";
import { action } from "./_generated/server";
import { passwordProblem } from "./passwordPolicy";

/**
 * Rotate the signed-in account's password.
 *
 * The current password is verified server-side before the credential is
 * replaced. All other sessions are revoked, while the session that made the
 * change stays signed in.
 */
export const changePassword = action({
  args: {
    currentPassword: v.string(),
    newPassword: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const me = await ctx.runQuery(api.users.me, {});
    if (!me?.email) throw new Error("This account has no password sign-in");

    if (args.currentPassword === args.newPassword) {
      throw new Error("Choose a password different from your current one");
    }

    const problem = passwordProblem(args.newPassword);
    if (problem) throw new Error(problem);

    try {
      await retrieveAccount(ctx, {
        provider: "password",
        account: { id: me.email, secret: args.currentPassword },
      });
    } catch {
      throw new Error("Current password is incorrect");
    }

    await modifyAccountCredentials(ctx, {
      provider: "password",
      account: { id: me.email, secret: args.newPassword },
    });

    const currentSessionId = await getAuthSessionId(ctx);
    await invalidateSessions(ctx, {
      userId,
      ...(currentSessionId ? { except: [currentSessionId] } : {}),
    });

    return { updated: true as const };
  },
});
