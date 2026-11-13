import { useAuthActions } from "@convex-dev/auth/react";
import { ArrowLeft, ArrowRight, BusFront, Loader2, Lock, Mail, ShieldCheck, Users } from "lucide-react";
import * as React from "react";
import { Link } from "react-router-dom";

import { Logo } from "@/components/layout/logo";
import { roleMeta } from "@/components/layout/nav";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { COLLEGE, type Role } from "@/data/types";

const roles: { id: Role; icon: typeof Users }[] = [
  { id: "student", icon: Users },
  { id: "driver", icon: BusFront },
  { id: "admin", icon: ShieldCheck },
];

function readableAuthError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  if (/InvalidSecret|InvalidAccountId|invalid credentials/i.test(message)) {
    return "That email and password do not match. Check them and try again.";
  }
  if (/TooManyFailedAttempts|rate/i.test(message)) {
    return "Too many attempts. Wait a minute and try again.";
  }
  return message;
}

export default function Login() {
  const { signIn } = useAuthActions();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError("Enter your college email and password to continue.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      // The password provider verifies the hash server-side; no role is sent.
      await signIn("password", { email: email.trim(), password, flow: "signIn" });
    } catch (caught) {
      setError(readableAuthError(caught));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-[0.95fr_1.05fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-brand-700 p-10 lg:flex">
        <div
          className="pointer-events-none absolute inset-0 opacity-15"
          style={{
            backgroundImage:
              "linear-gradient(to right, white 1px, transparent 1px), linear-gradient(to bottom, white 1px, transparent 1px)",
            backgroundSize: "36px 36px",
          }}
        />
        <div className="relative">
          <Link
            to="/"
            className="inline-flex items-center gap-2.5 text-white"
            aria-label="CampusRide home"
          >
            <span className="flex size-9 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
              <BusFront className="size-5" />
            </span>
            <span className="font-display text-lg font-extrabold tracking-tight">CampusRide</span>
          </Link>
        </div>

        <div className="relative max-w-md">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-100">
            {COLLEGE.shortName}
          </p>
          <h2 className="mt-4 text-[30px] font-bold leading-tight text-white">
            The whole campus commute, in one place.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-brand-50/85">
            Students, drivers and the transport office work from the same live trip — no calls, no
            guessing which gate the bus stopped at.
          </p>

          <ul className="mt-8 space-y-3">
            {[
              "Live bus position shared from the driver's phone",
              "Assigned route, stop and boarding time for every student",
              "Fleet, route and stop management for the transport desk",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-[13px] text-brand-50/90">
                <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-white/15">
                  <ArrowRight className="size-2.5" />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-[11px] text-brand-100/70">
          Authorised use only · Campus transport operations
        </p>
      </aside>

      <main className="flex flex-col">
        <div className="flex items-center justify-between border-b border-hairline px-5 py-4 lg:hidden">
          <Logo />
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-brand-700"
          >
            <ArrowLeft className="size-3.5" /> Home
          </Link>
        </div>

        <div className="flex flex-1 items-center justify-center px-5 py-10 sm:px-8">
          <div className="w-full max-w-[420px] animate-fade-up">
            <div className="mb-7">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-700">
                Welcome back
              </p>
              <h1 className="mt-2 text-[26px] font-bold text-ink">Sign in to CampusRide</h1>
              <p className="mt-2 text-sm text-ink-muted">
                Use the email registered with the transport office. Your role is applied
                automatically from your account.
              </p>
            </div>

            <div className="mb-6 flex flex-wrap gap-2" aria-hidden>
              {roles.map((option) => (
                <span
                  key={option.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-canvas px-2.5 py-1 text-[11px] font-medium text-ink-muted"
                >
                  <option.icon className="size-3" />
                  {roleMeta[option.id].label}
                </span>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <Field label="College email" htmlFor="email">
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@northline.edu.in"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="pl-10"
                  />
                </div>
              </Field>

              <Field label="Password" htmlFor="password">
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
                  <Input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="pl-10"
                  />
                </div>
              </Field>

              <div className="flex items-center justify-between">
                <span className="text-[12px] text-ink-muted">Sessions stay signed in on this device.</span>
                <Link
                  to="/forgot-password"
                  className="text-[13px] font-medium text-brand-700 hover:text-brand-800"
                >
                  Forgot password?
                </Link>
              </div>

              {error ? (
                <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-700">
                  {error}
                </p>
              ) : null}

              <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
                Sign in
              </Button>
            </form>

            <div className="my-6 flex items-center gap-3">
              <span className="h-px flex-1 bg-hairline" />
              <span className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                New here
              </span>
              <span className="h-px flex-1 bg-hairline" />
            </div>

            <Link
              to="/register"
              className="group flex items-center gap-3 rounded-xl border border-hairline bg-white px-4 py-3 transition-all hover:border-brand-200 hover:bg-brand-50/40"
            >
              <span className="flex size-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700 transition-colors group-hover:bg-brand-600 group-hover:text-white">
                <Users className="size-4" />
              </span>
              <span className="flex-1">
                <span className="block text-[13px] font-semibold text-ink">
                  Register with an invitation
                </span>
                <span className="block text-[11px] text-ink-muted">
                  Students and drivers join with a one-time code from the transport desk
                </span>
              </span>
              <ArrowRight className="size-4 text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:text-brand-700" />
            </Link>

            <p className="mt-6 text-center text-[12px] text-ink-muted">
              Need an account? Contact the transport desk at{" "}
              <span className="font-medium text-ink-soft">{COLLEGE.transportEmail}</span>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
