import { BusFront, Clock, MapPin, Route as RouteIcon, Star } from "lucide-react";
import * as React from "react";

import { RouteMap } from "@/components/map/route-map";
import { PageHeader } from "@/components/shared/page-header";
import { RouteTimeline } from "@/components/shared/route-timeline";
import { SectionCard } from "@/components/shared/section";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Avatar } from "@/components/ui/misc";
import { useStudentContext } from "@/data/hooks";
import type { TripDirection } from "@/data/types";
import { cn, formatDuration } from "@/lib/utils";

export default function MyRoute() {
  const { route, stops, stop, driver, vehicle } = useStudentContext();
  const [direction, setDirection] = React.useState<TripDirection>("morning");

  return (
    <div className="space-y-5">
      <PageHeader
        title="Assigned route"
        description={`${route.code} · ${route.description}`}
        backTo="/student"
        actions={<Badge tone="brand">Active route</Badge>}
      />

      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="grid gap-px bg-hairline sm:grid-cols-4">
              {[
                { label: "Route", value: route.code, icon: RouteIcon },
                { label: "Distance", value: `${route.distanceKm} km`, icon: MapPin },
                { label: "Duration", value: formatDuration(route.durationMin), icon: Clock },
                { label: "Stops", value: String(stops.length), icon: BusFront },
              ].map((item) => (
                <div key={item.label} className="bg-white px-4 py-4">
                  <p className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-ink-muted">
                    <item.icon className="size-3" /> {item.label}
                  </p>
                  <p className="mt-1 font-display text-base font-bold text-ink">{item.value}</p>
                </div>
              ))}
            </div>
            <div className="p-3 sm:p-4">
              <RouteMap stops={stops} height="270px" />
            </div>
          </Card>

          <SectionCard
            title="Stops and timings"
            description="Morning pickup and evening drop times"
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
            <RouteTimeline stops={stops} direction={direction} highlightStopId={stop.id} />
          </SectionCard>
        </div>

        <div className="space-y-4">
          <Card className="p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
              Your boarding point
            </p>
            <p className="mt-2 text-[15px] font-semibold text-ink">{stop.name}</p>
            <p className="mt-0.5 text-xs text-ink-muted">{stop.landmark}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <Badge tone="brand" size="sm">
                <Clock className="size-3" /> {stop.morningTime} AM
              </Badge>
              <Badge tone="outline" size="sm">
                Stop {stop.order} of {stops.length}
              </Badge>
            </div>
          </Card>

          <SectionCard title="Driver and vehicle">
            <div className="flex items-center gap-3">
              <Avatar name={driver?.name ?? "Driver"} size="lg" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{driver?.name}</p>
                <p className="mt-0.5 flex items-center gap-1 text-[12px] text-ink-muted">
                  <Star className="size-3 fill-amber-400 text-amber-400" />
                  {driver?.rating} · {driver?.experienceYears} years driving
                </p>
                <p className="mt-0.5 text-[12px] text-ink-muted">{driver?.phone}</p>
              </div>
            </div>
            <div className="mt-4 space-y-2 rounded-xl bg-canvas p-3.5 text-[12px]">
              <div className="flex justify-between">
                <span className="text-ink-muted">Vehicle</span>
                <span className="font-semibold tabular text-ink">{vehicle?.registration}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Model</span>
                <span className="text-right font-medium text-ink">{vehicle?.model}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Capacity</span>
                <span className="font-medium text-ink">{vehicle?.capacity} seats</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">GPS device</span>
                <span className="font-medium text-ink">{vehicle?.gpsDeviceId}</span>
              </div>
            </div>
          </SectionCard>

          <div className="rounded-2xl border border-hairline bg-brand-50/60 p-4 text-[12px] leading-relaxed text-brand-900">
            Route assignments are managed by the transport office. Visit room 104 if your stop or
            route needs to change.
          </div>
        </div>
      </div>
    </div>
  );
}
