import { convexAuth } from "@convex-dev/auth/server";
import { Password } from "@convex-dev/auth/providers/Password";

import { passwordProblem } from "./passwordPolicy";
import { PasswordResetEmail } from "./passwordReset";

/**
 * Email + password authentication.
 *
 * Passwords are hashed by Convex Auth with scrypt; nothing is stored in plain
 * text and no password ever reaches the client after sign-up.
 *
 * Sign-up only ever produces an account with no campus role. A role is granted
 * exclusively by redeeming an admin invitation (`invitations.redeem`) or by the
 * internal bootstrap mutation, so a crafted sign-up payload cannot become an
 * admin or a driver.
 */
export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  providers: [
    Password({
      reset: PasswordResetEmail,
      profile(params) {
        const email = typeof params.email === "string" ? params.email.trim().toLowerCase() : "";
        if (!email.includes("@")) throw new Error("A valid email address is required");
        const name = typeof params.name === "string" ? params.name.trim().slice(0, 80) : undefined;
        return { email, ...(name ? { name } : {}) };
      },
      validatePasswordRequirements(password: string) {
        const problem = passwordProblem(password);
        if (problem) throw new Error(problem);
      },
    }),
  ],
});
