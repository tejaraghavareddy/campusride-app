import { Clock, Flag, MapPin, Users } from "lucide-react";
import * as React from "react";

import { RouteMap } from "@/components/map/route-map";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { useDriverContext } from "@/data/hooks";
import { CAMPUS_LOCATION } from "@/data/mock";
import type { TripDirection } from "@/data/types";
import { cn, formatDuration } from "@/lib/utils";

export default function DriverRoute() {
  const { route, stops, live } = useDriverContext();
  const [direction, setDirection] = React.useState<TripDirection>("morning");
  const totalStudents = stops.reduce((sum, stop) => sum + stop.studentsCount, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Assigned route"
        description={`${route.code} · ${route.description}`}
        backTo="/driver"
        actions={
          <Badge tone="outline" size="lg">
            {stops.length} stops · {route.distanceKm} km
          </Badge>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-4">
          <Card className="p-3 sm:p-4">
            <RouteMap
              stops={stops}
              bus={live ? { lat: live.lat, lng: live.lng, label: route.name } : undefined}
              height="300px"
            />
          </Card>

          <SectionCard
            title="Stop sequence"
            description={`${stops.length} pickup points · ${totalStudents} students assigned`}
            action={
              <div className="flex rounded-lg border border-hairline bg-canvas p-0.5">
                {(["morning", "evening"] as TripDirection[]).map((option) => (
                  <button
                    key={option}
                    onClick={() => setDirection(option)}
                    className={cn(
                      "rounded-md px-3 py-1.5 text-[12px] font-semibold capitalize transition-colors",
                      direction === option
                        ? "bg-white text-ink shadow-sm"
                        : "text-ink-muted hover:text-ink",
                    )}
                  >
                    {option}
                  </button>
                ))}
              </div>
            }
          >
            <ul className="divide-y divide-hairline">
              {stops.map((stop) => (
                <li key={stop.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                  <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-[11px] font-bold text-brand-700">
                    {stop.order}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-ink">{stop.name}</p>
                    <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-ink-muted">
                      <MapPin className="size-3 shrink-0" /> {stop.landmark}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[12px] font-semibold tabular text-ink">
                      {direction === "morning" ? stop.morningTime : stop.eveningTime}
                    </p>
                    <p className="mt-0.5 flex items-center justify-end gap-1 text-[11px] text-ink-muted">
                      <Users className="size-3" /> {stop.studentsCount}
                    </p>
                  </div>
                </li>
              ))}
              <li className="flex items-start gap-3 pt-3">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg bg-ink text-white">
                  <Flag className="size-3" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-ink">{CAMPUS_LOCATION.name}</p>
                  <p className="mt-0.5 text-[11px] text-ink-muted">{CAMPUS_LOCATION.address}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-[12px] font-semibold tabular text-ink">
                    {direction === "morning" ? "07:37" : "18:05"}
                  </p>
                  <p className="text-[11px] text-ink-muted">arrival</p>
                </div>
              </li>
            </ul>
          </SectionCard>
        </div>

        <div className="space-y-4">
          <Card className="p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
              Route summary
            </p>
            <div className="mt-3 space-y-3 text-[13px]">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-ink-muted">
                  <Clock className="size-3.5" /> Duration
                </span>
                <span className="font-semibold text-ink">{formatDuration(route.durationMin)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-ink-muted">
                  <MapPin className="size-3.5" /> Distance
                </span>
                <span className="font-semibold text-ink">{route.distanceKm} km</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-ink-muted">
                  <Users className="size-3.5" /> Students
                </span>
                <span className="font-semibold text-ink">{totalStudents}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-ink-muted">
                  <Clock className="size-3.5" /> First pickup
                </span>
                <span className="font-semibold tabular text-ink">
                  {stops[0]?.morningTime} AM
                </span>
              </div>
            </div>
          </Card>

          <SectionCard title="Boarding counts">
            <ul className="space-y-2.5">
              {stops.map((stop) => (
                <li key={stop.id} className="flex items-center justify-between gap-3 text-[12px]">
                  <span className="truncate text-ink-soft">{stop.name}</span>
                  <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">
                    {stop.studentsCount}
                  </span>
                </li>
              ))}
            </ul>
          </SectionCard>

          <div className="rounded-2xl border border-hairline bg-white p-4 text-[12px] leading-relaxed text-ink-muted">
            Stop order and timings are set by the transport office. Report a blocked road or a
            shifted stop to the desk before changing where students board.
          </div>
        </div>
      </div>
    </div>
  );
}
