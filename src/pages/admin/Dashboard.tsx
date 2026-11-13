import {
  AlertTriangle,
  ArrowRight,
  BusFront,
  MapPin,
  Radio,
  Route as RouteIcon,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";

import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { SectionCard } from "@/components/shared/section";
import { ActiveDot, DutyBadge, TripStatusBadge, VehicleStatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/misc";
import { useCampusRide } from "@/data/store";
import { formatClock, formatDate, todayISO } from "@/lib/utils";

export default function AdminDashboard() {
  const { db, routeById, driverById, vehicleById, stopsByRoute } = useCampusRide();
  const today = todayISO();
  const todayTrips = db.trips.filter((trip) => trip.date === today);
  const activeTrips = todayTrips.filter(
    (trip) => trip.status === "in_transit" || trip.status === "boarding",
  );
  const onDuty = db.drivers.filter((driver) => driver.duty === "on_duty").length;
  const activeVehicles = db.vehicles.filter((vehicle) => vehicle.status === "active").length;
  const studentsOnBoard = activeTrips.reduce((sum, trip) => sum + trip.studentsOnBoard, 0);

  const STALE_AFTER_MS = 90_000;
  const pingByRoute = new Map(db.livePositions.map((position) => [position.routeId, position]));
  const staleVehicles = db.vehicles.filter((vehicle) => {
    if (vehicle.status !== "active" || !vehicle.routeId) return false;
    const ping = pingByRoute.get(vehicle.routeId);
    return !ping || Date.now() - new Date(ping.lastPingAt).getTime() > STALE_AFTER_MS;
  });

  const alerts = [
    ...todayTrips
      .filter((trip) => trip.delayMin >= 4 || trip.status === "cancelled")
      .map((trip) => ({
        id: trip.id,
        title:
          trip.status === "cancelled"
            ? `${routeById(trip.routeId)?.code} trip cancelled`
            : `${routeById(trip.routeId)?.code} running ${trip.delayMin} min late`,
        detail:
          trip.status === "cancelled"
            ? `Vehicle ${vehicleById(trip.vehicleId)?.registration} is under maintenance.`
            : `Driver ${driverById(trip.driverId)?.name} reported traffic on the route.`,
        tone: trip.status === "cancelled" ? ("rose" as const) : ("amber" as const),
      })),
    ...staleVehicles.map((vehicle) => ({
      id: `stale-${vehicle.id}`,
      title: `${vehicle.registration} is not reporting GPS`,
      detail: "No location update in the last 90 seconds. Ask the driver to check the app.",
      tone: "rose" as const,
    })),
    ...db.vehicles
      .filter((vehicle) => {
        if (!vehicle.insuranceValidTill) return false;
        const days = Math.ceil(
          (new Date(vehicle.insuranceValidTill).getTime() - Date.now()) / 86_400_000,
        );
        return days <= 60;
      })
      .map((vehicle) => ({
        id: `insurance-${vehicle.id}`,
        title: `${vehicle.registration} insurance expires soon`,
        detail: `Valid till ${formatDate(vehicle.insuranceValidTill)}. Renew before the bus goes off service.`,
        tone: "amber" as const,
      })),
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Transport dashboard"
        description={`${db.routes.length} routes · ${db.students.length} day scholars · ${db.vehicles.length} buses in the fleet`}
        actions={
          <Badge tone="brand" size="lg" dot>
            {activeTrips.length} trips live now
          </Badge>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Active trips"
          value={activeTrips.length}
          hint={`${todayTrips.length} trips scheduled today`}
          icon={Radio}
          tone="brand"
        />
        <StatCard
          label="Students on board"
          value={studentsOnBoard}
          hint="Across all running buses"
          icon={Users}
          tone="sky"
        />
        <StatCard
          label="Drivers on duty"
          value={`${onDuty}/${db.drivers.length}`}
          hint="Duty status reported today"
          icon={UserCheck}
          tone="violet"
        />
        <StatCard
          label="Vehicles in service"
          value={`${activeVehicles}/${db.vehicles.length}`}
          hint={`${db.vehicles.length - activeVehicles} in maintenance`}
          icon={BusFront}
          tone="amber"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.55fr_1fr]">
        <div className="space-y-4">
          <SectionCard
            title="Active trips"
            description="Live position from the driver's GPS"
            action={
              <Link
                to="/admin/monitoring"
                className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand-700 hover:text-brand-800"
              >
                Monitoring <ArrowRight className="size-3.5" />
              </Link>
            }
            bodyClassName="p-0"
          >
            <ul className="divide-y divide-hairline">
              {activeTrips.map((trip) => {
                const route = routeById(trip.routeId);
                const driver = driverById(trip.driverId);
                const vehicle = vehicleById(trip.vehicleId);
                const occupancy = Math.round((trip.studentsOnBoard / trip.capacity) * 100);
                return (
                  <li key={trip.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="flex size-10 items-center justify-center rounded-xl bg-brand-50 text-[12px] font-bold text-brand-700">
                          {route?.code.replace("R-", "")}
                        </span>
                        <div>
                          <p className="text-[13px] font-semibold text-ink">{route?.name}</p>
                          <p className="text-[11px] text-ink-muted">
                            {driver?.name} · {vehicle?.registration}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <TripStatusBadge status={trip.status} />
                        <span className="text-[11px] tabular text-ink-muted">
                          {trip.startedAt ? formatClock(trip.startedAt) : "—"}
                        </span>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center gap-3">
                      <Progress value={trip.progressPct} className="flex-1" />
                      <span className="shrink-0 text-[11px] tabular text-ink-muted">
                        {trip.studentsOnBoard}/{trip.capacity} · {occupancy}%
                      </span>
                    </div>
                  </li>
                );
              })}
              {activeTrips.length === 0 ? (
                <li className="px-5 py-10 text-center text-[13px] text-ink-muted">
                  No trips are running right now.
                </li>
              ) : null}
            </ul>
          </SectionCard>

          <SectionCard
            title="Route occupancy"
            description="Students assigned against vehicle capacity"
            bodyClassName="p-5 sm:p-6"
          >
            <ul className="space-y-4">
              {db.routes.map((route) => {
                const stops = stopsByRoute(route.id);
                const assigned = stops.reduce((sum, stop) => sum + stop.studentsCount, 0);
                const vehicle = vehicleById(route.vehicleId);
                const load = Math.round((assigned / (vehicle?.capacity ?? 1)) * 100);
                return (
                  <li key={route.id}>
                    <div className="mb-1.5 flex items-center justify-between text-[12px]">
                      <span className="flex items-center gap-2 font-medium text-ink">
                        <RouteIcon className="size-3.5 text-ink-muted" />
                        {route.code} · {route.name}
                      </span>
                      <span className="tabular text-ink-muted">
                        {assigned}/{vehicle?.capacity} · {load}%
                      </span>
                    </div>
                    <Progress value={load} tone={load > 92 ? "amber" : "brand"} />
                  </li>
                );
              })}
            </ul>
          </SectionCard>
        </div>

        <div className="space-y-4">
          <SectionCard title="Alerts" description="Needs attention today">
            <ul className="space-y-3">
              {alerts.map((alert) => (
                <li key={alert.id} className="flex gap-2.5">
                  <span
                    className={
                      alert.tone === "rose"
                        ? "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-700"
                        : "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700"
                    }
                  >
                    <AlertTriangle className="size-3.5" />
                  </span>
                  <div>
                    <p className="text-[12px] font-semibold text-ink">{alert.title}</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">{alert.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </SectionCard>

          <SectionCard
            title="Fleet status"
            action={
              <Link
                to="/admin/vehicles"
                className="text-[12px] font-semibold text-brand-700 hover:text-brand-800"
              >
                Manage
              </Link>
            }
            bodyClassName="p-0"
          >
            <ul className="divide-y divide-hairline">
              {db.vehicles.map((vehicle) => {
                const driver = db.drivers.find((item) => item.vehicleId === vehicle.id);
                return (
                  <li key={vehicle.id} className="flex items-center gap-3 px-5 py-3">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-canvas text-brand-700">
                      <BusFront className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-semibold tabular text-ink">
                        {vehicle.registration}
                      </p>
                      <p className="truncate text-[11px] text-ink-muted">
                        {driver ? driver.name : "Unassigned"}
                      </p>
                    </div>
                    <VehicleStatusBadge status={vehicle.status} />
                  </li>
                );
              })}
            </ul>
          </SectionCard>

          <SectionCard
            title="Drivers on duty"
            action={
              <Link
                to="/admin/drivers"
                className="text-[12px] font-semibold text-brand-700 hover:text-brand-800"
              >
                Manage
              </Link>
            }
          >
            <ul className="space-y-3">
              {db.drivers.map((driver) => (
                <li key={driver.id} className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[12px] font-medium text-ink">{driver.name}</p>
                    <p className="truncate text-[11px] text-ink-muted">
                      {routeById(driver.routeId)?.code} · ★ {driver.rating}
                    </p>
                  </div>
                  <DutyBadge duty={driver.duty} />
                </li>
              ))}
            </ul>
          </SectionCard>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          {
            title: "Add or update students",
            description: "Keep route and stop assignments current each semester.",
            to: "/admin/students",
            icon: Users,
          },
          {
            title: "Review active trips",
            description: "Track progress and delays across the whole fleet.",
            to: "/admin/monitoring",
            icon: MapPin,
          },
          {
            title: "Plan route capacity",
            description: "Compare assigned students with each bus capacity.",
            to: "/admin/routes",
            icon: TrendingUp,
          },
        ].map((card) => (
          <Link key={card.to} to={card.to}>
            <Card className="group h-full p-5 transition-all hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lifted">
              <span className="flex size-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                <card.icon className="size-4" />
              </span>
              <p className="mt-3 text-[13px] font-semibold text-ink">{card.title}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">{card.description}</p>
            </Card>
          </Link>
        ))}
      </div>

      <div className="flex items-center justify-between rounded-2xl border border-hairline bg-white px-5 py-4">
        <div className="flex items-center gap-2.5">
          <ActiveDot label="Realtime pipeline ready" />
          <span className="hidden text-[11px] text-ink-muted sm:inline">
            Live trips update from Convex once the deployment is connected.
          </span>
        </div>
        <Link
          to="/admin/monitoring"
          className="text-[12px] font-semibold text-brand-700 hover:text-brand-800"
        >
          Open monitoring
        </Link>
      </div>
    </div>
  );
}
