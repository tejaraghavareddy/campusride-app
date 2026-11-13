import { v } from "convex/values";

import { internalMutation } from "./_generated/server";

/**
 * Grants the admin role to an existing account.
 *
 * This is an `internalMutation`: it is not exposed to any client. It can only be
 * run with deployment credentials:
 *
 *   npx convex run bootstrap:makeAdmin '{"email":"transport@northline.edu.in"}'
 *
 * The person must sign up with that email first. There is deliberately no public
 * path to an admin account.
 */
export const makeAdmin = internalMutation({
  args: { email: v.string(), collegeId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const email = args.email.trim().toLowerCase();
    const user = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", email))
      .first();

    if (!user) {
      throw new Error(
        "No account exists for that email. Sign up with a password first, then run this again.",
      );
    }

    const otherAdmin = await ctx.db
      .query("users")
      .withIndex("by_role", (q) => q.eq("role", "admin"))
      .first();
    if (otherAdmin && otherAdmin._id !== user._id) {
      throw new Error("An admin account already exists; promote another admin through the app");
    }

    const collegeId = args.collegeId?.trim() || user.collegeId || "ADMIN-01";
    await ctx.db.patch(user._id, { role: "admin", collegeId, status: "active" });
    return { userId: user._id, role: "admin" as const };
  },
});
