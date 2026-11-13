import {
  AlertTriangle,
  BusFront,
  Clock,
  Gauge,
  MapPin,
  Phone,
  Radio,
  Satellite,
  Users,
  WifiOff,
} from "lucide-react";
import * as React from "react";
import { Link } from "react-router-dom";

import { RouteMap } from "@/components/map/route-map";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section";
import { StatCard } from "@/components/shared/stat-card";
import { ActiveDot, TripStatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/misc";
import { useCampusRide } from "@/data/store";
import { formatClock, formatRelative, todayISO } from "@/lib/utils";

export default function AdminMonitoring() {
  const { db, routeById, driverById, vehicleById, stopsByRoute } = useCampusRide();
  const today = todayISO();
  const todayTrips = db.trips.filter((trip) => trip.date === today);
  const running = todayTrips.filter(
    (trip) => trip.status === "in_transit" || trip.status === "boarding",
  );

  const [selectedTripId, setSelectedTripId] = React.useState<string | undefined>(
    running[0]?.id ?? todayTrips[0]?.id,
  );
  const selectedTrip =
    todayTrips.find((trip) => trip.id === selectedTripId) ?? running[0] ?? todayTrips[0];

  const selectedRoute = selectedTrip ? routeById(selectedTrip.routeId) : undefined;
  const selectedStops = selectedTrip ? stopsByRoute(selectedTrip.routeId) : [];
  const selectedDriver = selectedTrip ? driverById(selectedTrip.driverId) : undefined;
  const selectedVehicle = selectedTrip ? vehicleById(selectedTrip.vehicleId) : undefined;
  const live = db.livePositions.find((position) => position.routeId === selectedTrip?.routeId);
  const nextStop = selectedStops.find((stop) => stop.id === live?.nextStopId);

  const totalOnBoard = running.reduce((sum, trip) => sum + trip.studentsOnBoard, 0);
  const delayed = todayTrips.filter((trip) => trip.delayMin >= 4);

  // A vehicle is stale when its last GPS ping is older than 90 seconds, or when
  // it has never reported. Only buses on duty are considered, so parked
  // vehicles do not raise noise.
  const STALE_AFTER_MS = 90_000;
  const pingByRoute = new Map(db.livePositions.map((position) => [position.routeId, position]));
  const staleVehicles = db.vehicles
    .filter((vehicle) => vehicle.status === "active" && vehicle.routeId)
    .map((vehicle) => {
      const ping = pingByRoute.get(vehicle.routeId);
      const ageMs = ping ? Date.now() - new Date(ping.lastPingAt).getTime() : Infinity;
      return { vehicle, ping, ageMs, stale: ageMs > STALE_AFTER_MS };
    })
    .filter((entry) => entry.stale);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Active trip monitoring"
        description={`${running.length} trips running · ${totalOnBoard} students on board across the fleet.`}
        backTo="/admin"
        actions={
          <Badge tone="brand" size="lg" dot>
            Live view
          </Badge>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Trips running" value={running.length} icon={Radio} hint={`${todayTrips.length} today`} />
        <StatCard label="Students on board" value={totalOnBoard} icon={Users} tone="sky" hint="Sum of all buses" />
        <StatCard
          label="Average progress"
          value={`${
            running.length
              ? Math.round(running.reduce((sum, trip) => sum + trip.progressPct, 0) / running.length)
              : 0
          }%`}
          icon={Gauge}
          tone="violet"
          hint="Across running trips"
        />
        <StatCard
          label="Delayed trips"
          value={delayed.length}
          icon={Clock}
          tone="amber"
          hint="4 minutes or more"
        />
        <StatCard
          label="Stale GPS"
          value={staleVehicles.length}
          icon={WifiOff}
          tone="rose"
          hint="No ping for 90 seconds"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-5 py-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                  {selectedRoute?.code} · {selectedRoute?.name}
                </p>
                <p className="mt-0.5 text-[14px] font-semibold text-ink">
                  {selectedTrip?.direction} trip · {selectedVehicle?.registration}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <TripStatusBadge status={selectedTrip?.status ?? "scheduled"} />
                {live ? <ActiveDot label="GPS live" /> : null}
              </div>
            </div>

            <div className="p-3 sm:p-4">
              <RouteMap
                stops={selectedStops}
                bus={live ? { lat: live.lat, lng: live.lng, label: selectedRoute?.name } : undefined}
                height="300px"
              />
            </div>

            <div className="grid gap-px border-t border-hairline bg-hairline sm:grid-cols-3">
              {[
                {
                  label: "Next stop",
                  value: nextStop?.name ?? "—",
                  hint: live ? `Last position · ${live.speedKmph} km/h` : "No ping",
                  icon: MapPin,
                },
                {
                  label: "Students on board",
                  value: `${selectedTrip?.studentsOnBoard ?? 0}/${selectedTrip?.capacity ?? 0}`,
                  hint: `Started ${selectedTrip?.startedAt ? formatClock(selectedTrip.startedAt) : "—"}`,
                  icon: Users,
                },
                {
                  label: "Driver",
                  value: selectedDriver?.name ?? "—",
                  hint: selectedDriver?.phone,
                  icon: Phone,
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
                  {selectedTrip?.progressPct ?? 0}%
                </span>
              </div>
              <Progress value={selectedTrip?.progressPct ?? 0} />
            </div>
          </Card>

          <SectionCard
            title="All trips today"
            description="Every scheduled departure and its current state"
            action={
              <Link
                to="/admin/routes"
                className="text-[12px] font-semibold text-brand-700 hover:text-brand-800"
              >
                Manage routes
              </Link>
            }
            bodyClassName="p-0"
          >
            <ul className="divide-y divide-hairline">
              {todayTrips.map((trip) => {
                const route = routeById(trip.routeId);
                const driver = driverById(trip.driverId);
                const vehicle = vehicleById(trip.vehicleId);
                const isSelected = trip.id === selectedTrip?.id;
                return (
                  <li key={trip.id}>
                    <button
                      onClick={() => setSelectedTripId(trip.id)}
                      className={`flex w-full items-center gap-3 px-5 py-3.5 text-left transition-colors ${
                        isSelected ? "bg-brand-50/60" : "hover:bg-canvas"
                      }`}
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-[11px] font-bold text-brand-700 ring-1 ring-hairline">
                        {route?.code.replace("R-", "")}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-semibold text-ink">
                          {route?.name} · <span className="capitalize">{trip.direction}</span>
                        </p>
                        <p className="truncate text-[11px] text-ink-muted">
                          {driver?.name} · {vehicle?.registration}
                        </p>
                      </div>
                      <div className="hidden shrink-0 text-right sm:block">
                        <p className="text-[11px] tabular text-ink-soft">
                          {trip.studentsOnBoard}/{trip.capacity}
                        </p>
                        <p className="text-[10px] text-ink-muted">on board</p>
                      </div>
                      <TripStatusBadge status={trip.status} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </SectionCard>
        </div>

        <div className="space-y-4">
          <SectionCard
            title="Stale location updates"
            description="Active buses that stopped reporting"
            action={
              <Link to="/admin/vehicles" className="text-[12px] font-semibold text-brand-700 hover:text-brand-800">
                Fleet
              </Link>
            }
            bodyClassName="p-0"
          >
            {staleVehicles.length === 0 ? (
              <p className="px-5 py-4 text-[12px] text-ink-muted">
                Every active bus has reported within the last 90 seconds.
              </p>
            ) : (
              <ul className="divide-y divide-hairline">
                {staleVehicles.map(({ vehicle, ping, ageMs }) => (
                  <li key={vehicle.id} className="flex items-center gap-3 px-5 py-3">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
                      <WifiOff className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-semibold tabular text-ink">
                        {vehicle.registration}
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        {ping
                          ? `Last ping ${formatRelative(ping.lastPingAt)} · ${Math.round(ageMs / 1000)}s ago`
                          : "No GPS report received"}
                      </p>
                    </div>
                    <Link
                      to="/admin/vehicles"
                      className="shrink-0 text-[11px] font-semibold text-brand-700 hover:text-brand-800"
                    >
                      Inspect
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="Live signals" description="Latest GPS reports">
            <ul className="space-y-3.5">
              {db.livePositions.map((position) => {
                const route = routeById(position.routeId);
                return (
                  <li key={position.routeId} className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                      <Satellite className="size-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-semibold text-ink">
                        {route?.code} · {position.speedKmph} km/h
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        {formatRelative(position.lastPingAt)} · ±{position.accuracyM} m
                      </p>
                    </div>
                    {Date.now() - new Date(position.lastPingAt).getTime() > STALE_AFTER_MS ? (
                      <span className="shrink-0 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-600">
                        stale
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </SectionCard>

          <SectionCard title="Needs attention" description="Delays and cancellations">
            <ul className="space-y-3">
              {delayed.map((trip) => (
                <li key={trip.id} className="flex gap-2.5">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                  <div>
                    <p className="text-[12px] font-semibold text-ink">
                      {routeById(trip.routeId)?.code} delayed {trip.delayMin} min
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      Driver {driverById(trip.driverId)?.name} · {trip.direction} trip
                    </p>
                  </div>
                </li>
              ))}
              {todayTrips
                .filter((trip) => trip.status === "cancelled")
                .map((trip) => (
                  <li key={trip.id} className="flex gap-2.5">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-600" />
                    <div>
                      <p className="text-[12px] font-semibold text-ink">
                        {routeById(trip.routeId)?.code} trip cancelled
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        Vehicle {vehicleById(trip.vehicleId)?.registration} unavailable
                      </p>
                    </div>
                  </li>
                ))}
              {delayed.length === 0 && todayTrips.every((trip) => trip.status !== "cancelled") ? (
                <li className="text-[12px] text-ink-muted">No delays reported right now.</li>
              ) : null}
            </ul>
          </SectionCard>

          <Card className="p-5">
            <div className="flex items-center gap-2">
              <BusFront className="size-4 text-brand-700" />
              <p className="text-[13px] font-semibold text-ink">Selected trip</p>
            </div>
            <div className="mt-3 space-y-2 text-[12px]">
              <div className="flex justify-between">
                <span className="text-ink-muted">Vehicle</span>
                <span className="font-medium tabular text-ink">{selectedVehicle?.registration}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Capacity</span>
                <span className="font-medium text-ink">{selectedVehicle?.capacity} seats</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">GPS device</span>
                <span className="font-medium text-ink">{selectedVehicle?.gpsDeviceId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Stops covered</span>
                <span className="font-medium text-ink">
                  {Math.round(((selectedTrip?.progressPct ?? 0) / 100) * selectedStops.length)}/
                  {selectedStops.length}
                </span>
              </div>
            </div>
            <a
              href={`tel:${selectedDriver?.phone.replace(/\s/g, "")}`}
              className="mt-4 inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-hairline text-[12px] font-semibold text-ink-soft transition-colors hover:border-brand-200 hover:text-brand-700"
            >
              <Phone className="size-3.5" /> Call driver
            </a>
          </Card>
        </div>
      </div>
    </div>
  );
}
