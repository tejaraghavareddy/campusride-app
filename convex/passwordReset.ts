import type { EmailConfig } from "@auth/core/providers";

/**
 * Password-reset email.
 *
 * With `AUTH_RESEND_KEY` set, the one-time code is emailed through Resend.
 * Without it, reset fails closed unless AUTH_RESET_DEBUG=true is set on a
 * development deployment; in that mode the code is written to the Convex log
 * (never returned to the browser). Production must configure Resend.
 */
export const PasswordResetEmail: EmailConfig = {
  id: "campusride-reset",
  type: "email",
  name: "CampusRide",
  from: process.env.AUTH_EMAIL_FROM ?? "CampusRide <onboarding@resend.dev>",
  maxAge: 15 * 60,
  server: {},
  async sendVerificationRequest({ identifier, token }) {
    const apiKey = process.env.AUTH_RESEND_KEY;

    if (!apiKey) {
      if (process.env.AUTH_RESET_DEBUG === "true") {
        console.warn(
          `[CampusRide] AUTH_RESET_DEBUG is on; reset code for ${identifier}: ${token}`,
        );
        return;
      }
      throw new Error(
        "Password reset email is not configured on this deployment. Contact the transport office.",
      );
    }

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.AUTH_EMAIL_FROM ?? "CampusRide <onboarding@resend.dev>",
        to: identifier,
        subject: "Your CampusRide password reset code",
        text: [
          "Use this code to reset your CampusRide password:",
          "",
          token,
          "",
          "It expires in 15 minutes. If you did not request this, ignore this email.",
        ].join("\n"),
      }),
    });

    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`Could not send the reset email: ${detail}`);
    }
  },
};
