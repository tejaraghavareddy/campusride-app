import { Link } from "react-router-dom";

import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "flex size-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm",
        className,
      )}
      aria-hidden
    >
      <svg viewBox="0 0 32 32" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <path d="M9 21V13.5A2.5 2.5 0 0 1 11.5 11h9A2.5 2.5 0 0 1 23 13.5V21" />
        <path d="M7 21h18" />
        <circle cx="12.5" cy="17" r="1.1" fill="currentColor" stroke="none" />
        <circle cx="19.5" cy="17" r="1.1" fill="currentColor" stroke="none" />
      </svg>
    </span>
  );
}

export function Logo({ to = "/", compact = false }: { to?: string; compact?: boolean }) {
  return (
    <Link to={to} className="group flex items-center gap-2.5">
      <BrandMark className="transition-transform duration-300 group-hover:scale-105" />
      {!compact ? (
        <span className="flex flex-col leading-none">
          <span className="font-display text-[17px] font-extrabold tracking-tight text-ink">
            CampusRide
          </span>
          <span className="mt-1 text-[10px] font-medium uppercase tracking-[0.16em] text-ink-muted">
            Bus tracking
          </span>
        </span>
      ) : null}
    </Link>
  );
}
