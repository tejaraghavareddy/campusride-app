import { useAction } from "convex/react";
import { CheckCircle2, Loader2 } from "lucide-react";
import * as React from "react";

import { api } from "@convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/form";

export function ChangePasswordDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const changePassword = useAction(api.password.changePassword);
  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setError(null);
    setSaved(false);
    setSubmitting(false);
  }, [open]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!currentPassword) return setError("Enter your current password.");
    if (newPassword.length < 10) return setError("Use at least 10 characters for the new password.");
    if (!/[a-zA-Z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      return setError("Include both letters and numbers in the new password.");
    }
    if (newPassword !== confirmPassword) return setError("The new passwords do not match.");
    if (newPassword === currentPassword) {
      return setError("Choose a password different from your current one.");
    }

    setSubmitting(true);
    try {
      await changePassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSaved(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Change password"
      description="Update the password used to sign in to this account. Other devices will be signed out."
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
            {saved ? "Close" : "Cancel"}
          </Button>
          {saved ? null : (
            <Button type="submit" form="change-password-form" disabled={submitting}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              Update password
            </Button>
          )}
        </>
      }
    >
      {saved ? (
        <div className="flex items-start gap-3 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-700" />
          <p className="text-[13px] leading-relaxed text-brand-800">
            Password updated. You can keep using this device; other sessions have been signed out.
          </p>
        </div>
      ) : (
        <form id="change-password-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Field label="Current password" htmlFor="current-password">
            <Input
              id="current-password"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
            />
          </Field>
          <Field
            label="New password"
            htmlFor="new-password"
            hint="At least 10 characters, with letters and numbers."
          >
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
            />
          </Field>
          <Field label="Confirm new password" htmlFor="confirm-password">
            <Input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
            />
          </Field>
          {error ? (
            <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-700">
              {error}
            </p>
          ) : null}
        </form>
      )}
    </Dialog>
  );
}
