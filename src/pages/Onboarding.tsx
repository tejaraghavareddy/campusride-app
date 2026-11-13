import { useAuthActions } from "@convex-dev/auth/react";
import { useMutation, useQuery } from "convex/react";
import { Loader2 } from "lucide-react";
import * as React from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";

import { api } from "@convex/_generated/api";
import { Logo } from "@/components/layout/logo";
import { roleMeta } from "@/components/layout/nav";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { COLLEGE } from "@/data/types";

/**
 * Landing screen for an account that signed up but has no role yet.
 *
 * Nothing in the app is reachable from here: `RequireRole` sends every role
 * dashboard back to this screen until the invitation is redeemed server-side.
 */
export default function Onboarding() {
  const { signOut } = useAuthActions();
  const navigate = useNavigate();
  const me = useQuery(api.users.me);
  const redeem = useMutation(api.invitations.redeem);

  const [form, setForm] = React.useState({
    code: "",
    collegeId: "",
    phone: "",
    guardianPhone: "",
    department: "",
    year: "",
  });
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const update = (field: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm((current) => ({ ...current, [field]: event.target.value }));

  if (me && me.role) {
    return <Navigate to={roleMeta[me.role].dashboard} replace />;
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!form.code.trim()) return setError("Enter the invitation code from the transport desk.");
    setSubmitting(true);
    try {
      const result = await redeem({
        code: form.code,
        collegeId: form.collegeId || undefined,
        phone: form.phone || undefined,
        guardianPhone: form.guardianPhone || undefined,
        department: form.department || undefined,
        year: form.year ? Number(form.year) : undefined,
      });
      navigate(roleMeta[result.role].dashboard, { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="border-b border-hairline bg-white">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <button
            type="button"
            onClick={() => signOut()}
            className="text-[13px] font-medium text-ink-muted hover:text-brand-700"
          >
            Sign out
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-lg px-4 py-10 sm:px-6">
        <div className="rounded-2xl border border-hairline bg-white p-5 shadow-soft sm:p-6">
          <h1 className="text-[22px] font-bold text-ink">Finish setting up your account</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            {me?.email ? (
              <>
                Signed in as <span className="font-medium text-ink">{me.email}</span>.{" "}
              </>
            ) : null}
            Your account has no campus role yet. Enter the invitation code the transport desk gave
            you — it decides whether you join as a student or a driver.
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5" noValidate>
            <Field label="Invitation code" htmlFor="invite-code">
              <Input
                id="invite-code"
                autoComplete="one-time-code"
                placeholder="XXXX-XXXX"
                value={form.code}
                onChange={update("code")}
                className="uppercase tracking-[0.2em]"
              />
            </Field>
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field label="College ID / roll number" htmlFor="invite-college-id">
                <Input id="invite-college-id" value={form.collegeId} onChange={update("collegeId")} />
              </Field>
              <Field label="Department" htmlFor="invite-department">
                <Input
                  id="invite-department"
                  value={form.department}
                  onChange={update("department")}
                />
              </Field>
              <Field label="Phone" htmlFor="invite-phone">
                <Input id="invite-phone" value={form.phone} onChange={update("phone")} />
              </Field>
              <Field label="Year (students)" htmlFor="invite-year">
                <Input id="invite-year" inputMode="numeric" value={form.year} onChange={update("year")} />
              </Field>
            </div>

            {error ? (
              <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12px] text-rose-700">
                {error}
              </p>
            ) : null}

            <Button type="submit" size="lg" className="w-full" disabled={submitting}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              Activate my account
            </Button>
          </form>

          <p className="mt-4 text-[12px] leading-relaxed text-ink-muted">
            No code? Contact the transport desk at {COLLEGE.transportEmail}. Only a transport
            administrator can issue one.
          </p>
        </div>

        <p className="mt-4 text-center text-[12px] text-ink-muted">
          Wrong account?{" "}
          <button
            type="button"
            onClick={() => signOut()}
            className="font-semibold text-brand-700 hover:text-brand-800"
          >
            Sign out
          </button>{" "}
          or{" "}
          <Link to="/login" className="font-semibold text-brand-700 hover:text-brand-800">
            sign in again
          </Link>
        </p>
      </main>
    </div>
  );
}
