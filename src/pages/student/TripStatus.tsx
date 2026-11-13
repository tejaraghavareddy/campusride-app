import {
  AlertTriangle,
  BusFront,
  CheckCircle2,
  Circle,
  Clock,
  MapPin,
  Timer,
  Users,
} from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section";
import { TripStatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Avatar, Progress } from "@/components/ui/misc";
import { useStudentContext } from "@/data/hooks";
import type { Trip } from "@/data/types";
import { cn, formatClock } from "@/lib/utils";

export default function TripStatus() {
  const { route, stops, stop, driver, vehicle, morningTrip, eveningTrip } = useStudentContext();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Trip status"
        description="Where today's morning and evening trips stand, and what happened so far."
        backTo="/student"
        actions={
          <Badge tone="outline" size="lg">
            {new Date().toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}
          </Badge>
        }
      />

      {morningTrip?.status === "cancelled" ? (
        <div className="flex gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-[13px] text-rose-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <p>
            Today's morning trip was cancelled. Contact the transport desk for an alternate stop on
            another route.
          </p>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {[morningTrip, eveningTrip].filter(Boolean).map((trip) => (
          <TripCard
            key={trip!.id}
            trip={trip!}
            routeName={`${route.code} · ${route.name}`}
            driverName={driver?.name ?? ""}
            driverRating={driver?.rating ?? 0}
            registration={vehicle?.registration ?? ""}
          />
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <SectionCard
          title="Trip log"
          description="Recorded events for the active trip"
          action={<TripStatusBadge status={morningTrip?.status ?? "scheduled"} />}
        >
          <ol className="relative space-y-4">
            {buildEvents(morningTrip, stop.name, stops[stops.length - 1]?.name ?? "Campus").map(
              (event, index, list) => (
                <li key={event.title} className="flex gap-3">
                  <div className="relative flex flex-col items-center">
                    <span
                      className={cn(
                        "flex size-6 items-center justify-center rounded-full",
                        event.state === "done"
                          ? "bg-brand-50 text-brand-700"
                          : event.state === "current"
                            ? "bg-brand-600 text-white"
                            : "bg-canvas text-ink-muted",
                      )}
                    >
                      {event.state === "done" ? (
                        <CheckCircle2 className="size-3.5" />
                      ) : event.state === "current" ? (
                        <Timer className="size-3.5" />
                      ) : (
                        <Circle className="size-3" />
                      )}
                    </span>
                    {index < list.length - 1 ? <span className="mt-1 w-px flex-1 bg-hairline" /> : null}
                  </div>
                  <div className="flex-1 pb-1">
                    <div className="flex items-start justify-between gap-3">
                      <p
                        className={cn(
                          "text-[13px] font-medium",
                          event.state === "pending" ? "text-ink-muted" : "text-ink",
                        )}
                      >
                        {event.title}
                      </p>
                      <span className="shrink-0 text-[11px] tabular text-ink-muted">{event.time}</span>
                    </div>
                    <p className="mt-0.5 text-[12px] text-ink-muted">{event.detail}</p>
                  </div>
                </li>
              ),
            )}
          </ol>
        </SectionCard>

        <div className="space-y-4">
          <Card className="p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
              Your boarding summary
            </p>
            <div className="mt-3 space-y-3">
              <SummaryRow icon={MapPin} label="Stop" value={stop.name} />
              <SummaryRow icon={Clock} label="Boarding time" value={`${stop.morningTime} AM`} />
              <SummaryRow icon={BusFront} label="Vehicle" value={vehicle?.registration ?? "—"} />
              <SummaryRow
                icon={Timer}
                label="Reported delay"
                value={morningTrip?.delayMin ? `${morningTrip.delayMin} minutes` : "None"}
              />
            </div>
          </Card>

          <div className="flex items-start gap-2.5 rounded-2xl border border-hairline bg-white p-4 text-[12px] leading-relaxed text-ink-muted">
            <Clock className="mt-0.5 size-4 shrink-0 text-brand-700" />
            <p>
              The evening trip is scheduled to leave campus at 5:20 PM from bay 3. Timings update
              automatically once the driver starts the return trip.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function TripCard({
  trip,
  routeName,
  driverName,
  driverRating,
  registration,
}: {
  trip: Trip;
  routeName: string;
  driverName: string;
  driverRating: number;
  registration: string;
}) {
  const occupancy = Math.round((trip.studentsOnBoard / trip.capacity) * 100);

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-hairline px-5 py-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
            {trip.direction} trip
          </p>
          <p className="mt-0.5 text-[14px] font-semibold text-ink">{routeName}</p>
        </div>
        <TripStatusBadge status={trip.status} />
      </div>

      <div className="space-y-4 px-5 py-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-canvas p-3">
            <p className="text-[10px] uppercase tracking-wider text-ink-muted">Started</p>
            <p className="mt-1 text-[13px] font-semibold tabular text-ink">
              {trip.startedAt ? formatClock(trip.startedAt) : "—"}
            </p>
          </div>
          <div className="rounded-xl bg-canvas p-3">
            <p className="text-[10px] uppercase tracking-wider text-ink-muted">
              {trip.status === "completed" ? "Ended" : "Delay"}
            </p>
            <p className="mt-1 text-[13px] font-semibold tabular text-ink">
              {trip.status === "completed"
                ? trip.endedAt
                  ? formatClock(trip.endedAt)
                  : "—"
                : `${trip.delayMin} min`}
            </p>
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-ink-muted">
            <span className="flex items-center gap-1">
              <Users className="size-3" /> {trip.studentsOnBoard} of {trip.capacity} on board
            </span>
            <span className="font-semibold tabular text-ink-soft">{trip.progressPct}%</span>
          </div>
          <Progress value={trip.progressPct} tone={occupancy > 90 ? "amber" : "brand"} />
        </div>

        <div className="flex items-center gap-2.5 border-t border-hairline pt-3">
          <Avatar name={driverName} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12px] font-semibold text-ink">{driverName}</p>
            <p className="text-[11px] text-ink-muted">
              {registration} · ★ {driverRating}
            </p>
          </div>
        </div>
      </div>
    </Card>
  );
}

function SummaryRow({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 text-[13px]">
      <span className="flex items-center gap-2 text-ink-muted">
        <Icon className="size-3.5" /> {label}
      </span>
      <span className="text-right font-medium text-ink">{value}</span>
    </div>
  );
}

function buildEvents(trip: Trip | undefined, myStop: string, lastStop: string) {
  if (!trip || trip.status === "scheduled") {
    return [
      {
        title: "Waiting for the driver to start",
        detail: "Tracking begins the moment the driver starts the trip.",
        time: "—",
        state: "current" as const,
      },
      { title: "Boarding at stops", detail: "Students board along the route.", time: "—", state: "pending" as const },
      { title: `Arrival at ${lastStop}`, detail: "Trip is marked complete.", time: "—", state: "pending" as const },
    ];
  }

  if (trip.status === "cancelled") {
    return [
      {
        title: "Trip cancelled",
        detail: "The transport office cancelled this trip. An alternate arrangement will be shared.",
        time: "Today",
        state: "done" as const,
      },
    ];
  }

  return [
    {
      title: "Trip started",
      detail: "Driver opened the location session for this route.",
      time: trip.startedAt ? formatClock(trip.startedAt) : "—",
      state: "done" as const,
    },
    {
      title: `${myStop} boarding complete`,
      detail: `${myStop} students boarded without incident.`,
      time: "12 min ago",
      state: "done" as const,
    },
    {
      title: "Delay reported",
      detail: trip.delayMin
        ? `Driver reported ${trip.delayMin} minutes of traffic delay.`
        : "No delay reported so far.",
      time: "14 min ago",
      state: "done" as const,
    },
    {
      title: trip.status === "completed" ? "Trip completed" : "En route to campus",
      detail:
        trip.status === "completed"
          ? "The bus reached the campus and tracking stopped."
          : "Live tracking is running. ETA refreshes with each GPS ping.",
      time: trip.endedAt ? formatClock(trip.endedAt) : "Live",
      state: trip.status === "completed" ? ("done" as const) : ("current" as const),
    },
  ];
}
