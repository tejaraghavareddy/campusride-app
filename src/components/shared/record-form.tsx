import * as React from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/form";

export interface FormField {
  name: string;
  label: string;
  type?: "text" | "email" | "tel" | "number" | "date" | "time" | "select" | "textarea";
  options?: { label: string; value: string }[];
  required?: boolean;
  placeholder?: string;
  hint?: string;
  full?: boolean;
}

export function RecordFormDialog({
  open,
  onClose,
  title,
  description,
  fields,
  initialValues,
  submitLabel = "Save",
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  fields: FormField[];
  initialValues?: Record<string, string>;
  submitLabel?: string;
  onSubmit: (values: Record<string, string>) => void;
}) {
  const [values, setValues] = React.useState<Record<string, string>>(initialValues ?? {});
  const [errors, setErrors] = React.useState<Record<string, boolean>>({});

  React.useEffect(() => {
    if (!open) return;
    const next: Record<string, string> = {};
    fields.forEach((field) => {
      next[field.name] = initialValues?.[field.name] ?? "";
    });
    setValues(next);
    setErrors({});
  }, [open, fields, initialValues]);

  const setValue = (name: string, value: string) =>
    setValues((prev) => ({ ...prev, [name]: value }));

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const missing: Record<string, boolean> = {};
    fields.forEach((field) => {
      if (field.required && !values[field.name]?.trim()) missing[field.name] = true;
    });
    setErrors(missing);
    if (Object.keys(missing).length > 0) return;
    onSubmit(values);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="record-form">
            {submitLabel}
          </Button>
        </>
      }
    >
      <form id="record-form" onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
        {fields.map((field) => (
          <Field
            key={field.name}
            label={field.label}
            htmlFor={`field-${field.name}`}
            hint={field.hint}
            className={field.full ? "sm:col-span-2" : undefined}
          >
            {field.type === "select" ? (
              <Select
                id={`field-${field.name}`}
                value={values[field.name] ?? ""}
                onChange={(event) => setValue(field.name, event.target.value)}
                aria-invalid={errors[field.name]}
                className={errors[field.name] ? "border-rose-400" : undefined}
              >
                <option value="">Select…</option>
                {field.options?.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            ) : field.type === "textarea" ? (
              <Textarea
                id={`field-${field.name}`}
                value={values[field.name] ?? ""}
                placeholder={field.placeholder}
                onChange={(event) => setValue(field.name, event.target.value)}
              />
            ) : (
              <Input
                id={`field-${field.name}`}
                type={field.type ?? "text"}
                value={values[field.name] ?? ""}
                placeholder={field.placeholder}
                onChange={(event) => setValue(field.name, event.target.value)}
                aria-invalid={errors[field.name]}
                className={errors[field.name] ? "border-rose-400" : undefined}
              />
            )}
          </Field>
        ))}
      </form>
    </Dialog>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  title,
  description,
  confirmLabel = "Delete",
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm text-ink-soft">
        This change is saved to the college database immediately. Related records are updated on
        the server so assignments stay consistent.
      </p>
    </Dialog>
  );
}
