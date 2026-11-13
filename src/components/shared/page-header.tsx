import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";

import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  actions,
  backTo,
  className,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  backTo?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0 space-y-1.5">
        {backTo ? (
          <Link
            to={backTo}
            className="mb-1 inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted transition-colors hover:text-brand-700"
          >
            <ArrowLeft className="size-3.5" /> Back
          </Link>
        ) : null}
        <h1 className="text-[22px] font-bold leading-tight text-ink sm:text-[26px]">{title}</h1>
        {description ? (
          <p className="max-w-2xl text-sm leading-relaxed text-ink-muted">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
