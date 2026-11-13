import { useAuthActions } from "@convex-dev/auth/react";
import { ArrowLeft, KeyRound, Loader2, MailCheck, Send } from "lucide-react";
import * as React from "react";
import { Link, useNavigate } from "react-router-dom";

import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { COLLEGE } from "@/data/types";

/**
 * Password reset through Convex Auth's password provider.
 *
 * Step 1 asks the provider to email a one-time code. Step 2 verifies that code
 * and sets the new password; the provider re-hashes it with scrypt. The code is
 * never shown in the UI.
 */
export default function ForgotPassword() {
  const { signIn } = useAuthActions();
  const navigate = useNavigate();

  const [step, setStep] = React.useState<"email" | "code">("email");
  const [email, setEmail] = React.useState("");
  const [code, setCode] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const requestCode = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!email.includes("@")) {
      setError("Enter the email address registered with the transport office.");
      return;
    }
    setSubmitting(true);
    try {
      await signIn("password", { email: email.trim(), flow: "reset" });
      setStep("code");
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught);
      setError(
        /InvalidAccountId|not found/i.test(message)
          ? "No CampusRide account uses that email. Ask the transport desk for help."
          : message,
      );
    } finally {
      setSubmitting(false);
    }
  };

  const resetPassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!/^\d{6,8}$/.test(code.trim())) return setError("Enter the code from the reset email.");
    if (password.length < 10) return setError("Use at least 10 characters for your password.");
    if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
      return setError("Include both letters and numbers in your password.");
    }

    setSubmitting(true);
    try {
      await signIn("password", {
        email: email.trim(),
        code: code.trim(),
        newPassword: password,
        flow: "reset-verification",
      });
      navigate("/login", { replace: true });
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught);
      setError(
        /InvalidSecret|expired|code/i.test(message)
          ? "That code is not valid or has expired. Request a new one."
          : message,
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="border-b border-hairline bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-muted hover:text-brand-700"
          >
            <ArrowLeft className="size-3.5" /> Back to sign in
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md animate-fade-up rounded-2xl border border-hairline bg-white p-6 shadow-soft sm:p-8">
          {step === "email" ? (
            <>
              <span className="flex size-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
                <Send className="size-5" />
              </span>
              <h1 className="mt-4 text-[22px] font-bold text-ink">Reset your password</h1>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                Enter the college email linked to your CampusRide account. We will email a one-time
                code that expires in 15 minutes.
              </p>

              <form onSubmit={requestCode} className="mt-6 space-y-4" noValidate>
                <Field label="College email" htmlFor="reset-email">
                  <Input
                    id="reset-email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@northline.edu.in"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </Field>

                {error ? (
                  <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-700">
                    {error}
                  </p>
                ) : null}

                <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                  {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
                  Send reset code
                </Button>
              </form>

              <div className="mt-5 rounded-xl bg-canvas px-3.5 py-3 text-[12px] leading-relaxed text-ink-muted">
                Email delivery is handled by the transport office's mail provider. If nothing
                arrives, contact {COLLEGE.transportDesk} in the administration block.
              </div>
            </>
          ) : (
            <>
              <span className="flex size-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
                <MailCheck className="size-5" />
              </span>
              <h1 className="mt-4 text-[22px] font-bold text-ink">Enter the reset code</h1>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                If <span className="font-medium text-ink">{email}</span> has an account, a code is on
                its way. Enter it with a new password.
              </p>

              <form onSubmit={resetPassword} className="mt-6 space-y-4" noValidate>
                <Field label="Reset code" htmlFor="reset-code">
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
                    <Input
                      id="reset-code"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      placeholder="6-digit code"
                      value={code}
                      onChange={(event) => setCode(event.target.value)}
                      className="pl-10 tracking-[0.2em]"
                    />
                  </div>
                </Field>

                <Field label="New password" htmlFor="reset-password">
                  <Input
                    id="reset-password"
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                </Field>

                {error ? (
                  <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-700">
                    {error}
                  </p>
                ) : null}

                <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                  {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
                  Set new password
                </Button>
              </form>

              <button
                type="button"
                onClick={() => {
                  setStep("email");
                  setCode("");
                  setPassword("");
                  setError(null);
                }}
                className="mt-4 w-full text-[12px] font-medium text-ink-muted hover:text-brand-700"
              >
                Use a different email
              </button>
            </>
          )}

          <p className="mt-5 text-center text-[12px] text-ink-muted">
            Remembered it?{" "}
            <Link to="/login" className="font-semibold text-brand-700 hover:text-brand-800">
              Sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
