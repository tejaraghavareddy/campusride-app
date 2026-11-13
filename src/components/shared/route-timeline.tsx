import { MapPin, Users } from "lucide-react";

import type { RouteStop, TripDirection } from "@/data/types";
import { cn } from "@/lib/utils";

export function RouteTimeline({
  stops,
  direction = "morning",
  activeStopId,
  highlightStopId,
  compact = false,
}: {
  stops: RouteStop[];
  direction?: TripDirection;
  activeStopId?: string;
  highlightStopId?: string;
  compact?: boolean;
}) {
  const ordered = [...stops].sort((a, b) => a.order - b.order);

  return (
    <ol className="relative">
      {ordered.map((stop, index) => {
        const isActive = stop.id === activeStopId;
        const isHighlighted = stop.id === highlightStopId;
        const isLast = index === ordered.length - 1;
        return (
          <li key={stop.id} className="relative flex gap-3 pb-5 last:pb-0">
            {!isLast ? (
              <span
                className={cn(
                  "absolute left-[6px] top-4 h-full w-px",
                  stop.order < (ordered.find((item) => item.id === activeStopId)?.order ?? 0)
                    ? "bg-brand-500"
                    : "bg-hairline",
                )}
                aria-hidden
              />
            ) : null}
            <span
              className={cn(
                "relative z-10 mt-0.5 flex size-3.5 shrink-0 items-center justify-center rounded-full border-2",
                isActive
                  ? "border-brand-600 bg-white ring-4 ring-brand-100"
                  : isHighlighted
                    ? "border-brand-600 bg-brand-600"
                    : "border-slate-300 bg-white",
              )}
            >
              {isActive ? <span className="size-1.5 animate-pulse rounded-full bg-brand-600" /> : null}
            </span>

            <div className="-mt-0.5 flex min-w-0 flex-1 items-start justify-between gap-3">
              <div className="min-w-0">
                <p
                  className={cn(
                    "truncate text-sm font-medium",
                    isHighlighted || isActive ? "text-ink" : "text-ink-soft",
                  )}
                >
                  {stop.name}
                  {isHighlighted ? (
                    <span className="ml-2 rounded-full bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand-700">
                      Your stop
                    </span>
                  ) : null}
                </p>
                {!compact ? (
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-muted">
                    <MapPin className="size-3" /> {stop.landmark}
                  </p>
                ) : null}
              </div>
              <div className="shrink-0 text-right">
                <p className="text-xs font-semibold tabular text-ink">
                  {direction === "morning" ? stop.morningTime : stop.eveningTime}
                </p>
                {!compact ? (
                  <p className="mt-0.5 flex items-center justify-end gap-1 text-[11px] text-ink-muted">
                    <Users className="size-3" /> {stop.studentsCount}
                  </p>
                ) : null}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
