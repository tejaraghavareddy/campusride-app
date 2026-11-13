import { useAuthActions } from "@convex-dev/auth/react";
import { useMutation } from "convex/react";
import { ArrowLeft, BadgeCheck, BusFront, Loader2 } from "lucide-react";
import * as React from "react";
import { Link, useNavigate } from "react-router-dom";

import { api } from "@convex/_generated/api";
import { Logo } from "@/components/layout/logo";
import { roleMeta } from "@/components/layout/nav";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { COLLEGE } from "@/data/types";

/**
 * Registration is invitation-only.
 *
 * The account is created with no role. The role and assignments are applied by
 * `invitations.redeem`, which checks the invitation code, the expiry and that
 * the code was issued to this signed-in email. Admins cannot be created here.
 */
export default function Register() {
  const { signIn } = useAuthActions();
  const redeem = useMutation(api.invitations.redeem);
  const navigate = useNavigate();

  const [form, setForm] = React.useState({
    name: "",
    email: "",
    password: "",
    code: "",
    collegeId: "",
  });
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const update = (field: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm((current) => ({ ...current, [field]: event.target.value }));

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!form.name.trim()) return setError("Enter your full name.");
    if (!form.email.includes("@")) return setError("Enter the email your invitation was sent to.");
    if (form.password.length < 10) return setError("Use at least 10 characters for your password.");
    if (!/[a-zA-Z]/.test(form.password) || !/[0-9]/.test(form.password)) {
      return setError("Include both letters and numbers in your password.");
    }
    if (!form.code.trim()) return setError("Enter the invitation code from the transport desk.");

    setSubmitting(true);
    try {
      await signIn("password", {
        email: form.email.trim(),
        password: form.password,
        name: form.name.trim(),
        flow: "signUp",
      });

      const result = await redeem({
        code: form.code,
        collegeId: form.collegeId || undefined,
        name: form.name.trim(),
      });

      navigate(roleMeta[result.role].dashboard, { replace: true });
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught);
      if (/already exists|Account already/i.test(message)) {
        setError("An account with this email already exists. Sign in instead, or reset the password.");
      } else {
        setError(
          `${message} If your account was created, sign in and enter the invitation code from the onboarding screen.`,
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas">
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

      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-10 sm:px-6 lg:flex-row lg:items-start lg:gap-10">
        <div className="flex-1">
          <span className="flex size-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
            <BadgeCheck className="size-5" />
          </span>
          <h1 className="mt-4 text-[26px] font-bold text-ink">Join CampusRide</h1>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-muted">
            Students and drivers join with a single-use invitation from the transport office. Your
            route, bus and pickup stop are attached to the invitation, so they appear as soon as you
            register.
          </p>

          <ul className="mt-6 space-y-3 text-[13px] text-ink-soft">
            <li className="flex gap-2.5">
              <BusFront className="mt-0.5 size-4 shrink-0 text-brand-700" />
              Drivers receive their assigned vehicle; only that vehicle can publish a live location.
            </li>
            <li className="flex gap-2.5">
              <BadgeCheck className="mt-0.5 size-4 shrink-0 text-brand-700" />
              Codes expire after 7 days and stop working once used.
            </li>
          </ul>

          <p className="mt-6 rounded-xl bg-white px-3.5 py-3 text-[12px] leading-relaxed text-ink-muted shadow-soft">
            No invitation? Ask the transport desk at {COLLEGE.transportEmail}. Admin accounts are
            created only by the transport office — never through this form.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="w-full animate-fade-up rounded-2xl border border-hairline bg-white p-5 shadow-soft sm:p-6 lg:max-w-md"
          noValidate
        >
          <h2 className="text-[15px] font-semibold text-ink">Create your account</h2>

          <div className="mt-4 space-y-3.5">
            <Field label="Full name" htmlFor="reg-name">
              <Input id="reg-name" autoComplete="name" value={form.name} onChange={update("name")} />
            </Field>
            <Field label="College email" htmlFor="reg-email">
              <Input
                id="reg-email"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={update("email")}
              />
            </Field>
            <Field label="Invitation code" htmlFor="reg-code">
              <Input
                id="reg-code"
                autoComplete="one-time-code"
                placeholder="XXXX-XXXX"
                value={form.code}
                onChange={update("code")}
                className="uppercase tracking-[0.2em]"
              />
            </Field>
            <Field label="College ID / roll number (optional here)" htmlFor="reg-college-id">
              <Input
                id="reg-college-id"
                value={form.collegeId}
                onChange={update("collegeId")}
                placeholder="Filled from your invitation if provided"
              />
            </Field>
            <Field label="Password" htmlFor="reg-password">
              <Input
                id="reg-password"
                type="password"
                autoComplete="new-password"
                value={form.password}
                onChange={update("password")}
              />
            </Field>
            <p className="text-[11px] leading-relaxed text-ink-muted">
              At least 10 characters, with letters and numbers. Passwords are hashed by the auth
              provider; CampusRide never stores them.
            </p>
          </div>

          {error ? (
            <p role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12px] text-rose-700">
              {error}
            </p>
          ) : null}

          <Button type="submit" size="lg" className="mt-5 w-full" disabled={submitting}>
            {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
            Register and activate
          </Button>

          <p className="mt-4 text-center text-[12px] text-ink-muted">
            Already registered?{" "}
            <Link to="/login" className="font-semibold text-brand-700 hover:text-brand-800">
              Sign in
            </Link>
          </p>
        </form>
      </main>
    </div>
  );
}
