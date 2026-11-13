import {
  ArrowRight,
  BusFront,
  CalendarClock,
  CheckCircle2,
  MapPin,
  Navigation,
  Radio,
  Satellite,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";

import { RouteMap } from "@/components/map/route-map";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section";
import { ActiveDot, DutyBadge, TripStatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/misc";
import { useDriverContext } from "@/data/hooks";
import { useCampusRide } from "@/data/store";
import type { DriverDuty } from "@/data/types";
import { formatClock, formatDuration, formatRelative } from "@/lib/utils";

export default function DriverDashboard() {
  const { currentDriver, setDriverDuty } = useCampusRide();
  const { route, stops, vehicle, morningTrip, eveningTrip, live, history } = useDriverContext();

  const expectedStudents = stops.reduce((sum, stop) => sum + stop.studentsCount, 0);
  const nextStop = stops.find((stop) => stop.id === live?.nextStopId);
  const isRunning = morningTrip?.status === "in_transit" || morningTrip?.status === "boarding";

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Hello, ${currentDriver.name.split(" ")[0]}`}
        description={`${route.code} · ${route.name} · ${stops.length} stops today`}
        actions={
          <div className="flex items-center gap-2">
            <DutyBadge duty={currentDriver.duty} />
            <select
              value={currentDriver.duty}
              onChange={(event) => setDriverDuty(currentDriver.id, event.target.value as DriverDuty)}
              aria-label="Duty status"
              className="h-9 rounded-xl border border-hairline bg-white px-3 text-[12px] font-semibold text-ink-soft"
            >
              <option value="on_duty">On duty</option>
              <option value="off_duty">Off duty</option>
              <option value="on_leave">On leave</option>
            </select>
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1.65fr_1fr]">
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-5 py-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                  Morning trip
                </p>
                <p className="mt-0.5 text-[15px] font-semibold text-ink">
                  {route.code} · {route.name}
                </p>
              </div>
              <TripStatusBadge status={morningTrip?.status ?? "scheduled"} />
            </div>

            <div className="p-3 sm:p-4">
              <RouteMap
                stops={stops}
                bus={live ? { lat: live.lat, lng: live.lng, label: route.name } : undefined}
                height="260px"
              />
            </div>

            <div className="grid gap-px bg-hairline sm:grid-cols-3">
              {[
                {
                  label: "Next stop",
                  value: nextStop?.name ?? (isRunning ? "Route complete" : "Awaiting start"),
                  hint: live ? `GPS position reported · ${live.speedKmph} km/h` : "Start the trip to publish position",
                  icon: MapPin,
                },
                {
                  label: "Students expected",
                  value: String(expectedStudents),
                  hint: `${morningTrip?.studentsOnBoard ?? 0} currently on board`,
                  icon: Users,
                },
                {
                  label: "GPS device",
                  value: vehicle?.gpsDeviceId ?? "—",
                  hint: isRunning ? "Open trip control for GPS status" : "Idle until trip starts",
                  icon: Satellite,
                },
              ].map((item) => (
                <div key={item.label} className="bg-white px-5 py-4">
                  <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                    <item.icon className="size-3.5" /> {item.label}
                  </p>
                  <p className="mt-1.5 truncate text-[13px] font-semibold text-ink">{item.value}</p>
                  <p className="mt-0.5 truncate text-[11px] text-ink-muted">{item.hint}</p>
                </div>
              ))}
            </div>

            <div className="border-t border-hairline px-5 py-4">
              <div className="mb-2 flex items-center justify-between text-[11px] text-ink-muted">
                <span>Route progress</span>
                <span className="font-semibold tabular text-ink-soft">
                  {morningTrip?.progressPct ?? 0}%
                </span>
              </div>
              <Progress value={morningTrip?.progressPct ?? 0} />
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  to="/driver/trip"
                  className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-[13px] font-semibold text-white transition-colors hover:bg-brand-700 sm:flex-none"
                >
                  <Radio className="size-4" /> {isRunning ? "Open trip control" : "Start trip"}
                </Link>
                <Link
                  to="/driver/route"
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-hairline bg-white px-4 text-[13px] font-semibold text-ink-soft transition-colors hover:border-brand-200 hover:text-brand-700"
                >
                  <Navigation className="size-4" /> Route detail
                </Link>
              </div>
            </div>
          </Card>

          <div className="grid gap-4 sm:grid-cols-2">
            <SectionCard
              title="Today's schedule"
              description="Morning and evening duty"
              action={<CalendarClock className="size-4 text-ink-muted" />}
            >
              <div className="space-y-3">
                {[morningTrip, eveningTrip].filter(Boolean).map((trip) => (
                  <div key={trip!.id} className="rounded-xl border border-hairline p-3.5">
                    <div className="flex items-center justify-between">
                      <p className="text-[13px] font-semibold capitalize text-ink">
                        {trip!.direction}
                      </p>
                      <TripStatusBadge status={trip!.status} />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-ink-muted">
                      <span className="tabular">
                        {trip!.direction === "morning" ? "06:45" : "17:20"} departure
                      </span>
                      <span>
                        {trip!.startedAt ? `Started ${formatClock(trip!.startedAt)}` : "Not started"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </SectionCard>

            <SectionCard
              title="Assigned vehicle"
              description={vehicle?.model}
              action={
                <Link
                  to="/driver/vehicle"
                  className="text-[12px] font-semibold text-brand-700 hover:text-brand-800"
                >
                  Details
                </Link>
              }
            >
              <div className="flex items-center gap-3">
                <span className="flex size-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                  <BusFront className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold tabular text-ink">
                    {vehicle?.registration}
                  </p>
                  <p className="text-[11px] text-ink-muted">
                    {vehicle?.capacity} seats · service {formatRelative(`${vehicle?.lastServiceOn}T09:00:00`)}
                  </p>
                </div>
              </div>
              <div className="mt-3 space-y-2 rounded-xl bg-canvas p-3 text-[12px]">
                <div className="flex justify-between">
                  <span className="text-ink-muted">Insurance</span>
                  <span className="font-medium text-ink">{vehicle?.insuranceValidTill}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-muted">Route length</span>
                  <span className="font-medium text-ink">
                    {route.distanceKm} km · {formatDuration(route.durationMin)}
                  </span>
                </div>
              </div>
            </SectionCard>
          </div>
        </div>

        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-[13px] font-semibold text-ink">GPS sharing</p>
              {isRunning ? <ActiveDot label="Active" /> : <Badge tone="neutral">Idle</Badge>}
            </div>
            <p className="mt-2 text-[12px] leading-relaxed text-ink-muted">
              {isRunning
                ? `Last ping ${live ? formatRelative(live.lastPingAt) : "just now"} with ${
                    live?.accuracyM ?? 0
                  } m accuracy.`
                : "Start the trip in Trip control, then allow location access to share the bus position."}
            </p>
            <div className="mt-3 flex items-center gap-2 rounded-xl bg-canvas px-3.5 py-2.5 text-[11px] text-ink-soft">
              <Satellite className="size-3.5 text-brand-700" />
              {vehicle?.gpsDeviceId}
            </div>
            <Link
              to="/driver/trip"
              className="mt-3 inline-flex items-center gap-1.5 text-[12px] font-semibold text-brand-700 hover:text-brand-800"
            >
              GPS status <ArrowRight className="size-3.5" />
            </Link>
          </Card>

          <SectionCard
            title="Recent trips"
            action={
              <Link
                to="/driver/history"
                className="text-[12px] font-semibold text-brand-700 hover:text-brand-800"
              >
                All trips
              </Link>
            }
          >
            <ul className="space-y-3">
              {history.slice(0, 4).map((trip) => (
                <li key={trip.id} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-brand-600" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[12px] font-medium text-ink">
                      {trip.date} · {trip.direction}
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      {trip.studentsOnBoard} students ·{" "}
                      {trip.delayMin ? `${trip.delayMin} min delay` : "on time"}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </SectionCard>

          <div className="rounded-2xl border border-hairline bg-white p-4">
            <p className="text-[12px] font-semibold text-ink">Safety reminder</p>
            <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
              Do not operate the app while driving. Start or end a trip only when the bus is parked
              at a stop.
            </p>
            <Button variant="ghost" size="sm" className="mt-2 -ml-2">
              View checklist
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
