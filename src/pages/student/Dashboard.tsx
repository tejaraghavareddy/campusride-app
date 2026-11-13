import {
  ArrowRight,
  BellRing,
  BusFront,
  Clock,
  MapPin,
  Navigation,
  Phone,
  Ticket,
} from "lucide-react";
import { Link } from "react-router-dom";

import { useQuery } from "convex/react";

import { api } from "@convex/_generated/api";
import { RouteMap } from "@/components/map/route-map";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section";
import { TripStatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, Progress } from "@/components/ui/misc";
import { useStudentContext } from "@/data/hooks";
import { useCampusRide } from "@/data/store";
import { formatClock, formatDuration, formatRelative } from "@/lib/utils";

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default function StudentDashboard() {
  const { currentStudent, db, markNotificationRead } = useCampusRide();
  const { route, stops, stop, driver, vehicle, live, nextStop, morningTrip, eveningTrip } =
    useStudentContext();

  const unread = db.notifications.filter((item) => !item.read).slice(0, 3);
  const progress = live ? (morningTrip?.progressPct ?? 0) : 0;
  const etaQuery = useQuery(api.eta.forMyPickup);
  const eta = etaQuery?.eta;
  const etaHint =
    eta?.minutes != null
      ? eta.status === "ok"
        ? `~${eta.minutes} min · traffic-aware`
        : `~${eta.minutes} min · earlier estimate, refreshing`
      : eta?.status === "not_running"
        ? "Trip not running"
        : "ETA unavailable";

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${greeting()}, ${currentStudent.name.split(" ")[0]}`}
        description={`${new Date().toLocaleDateString("en-IN", {
          weekday: "long",
          day: "numeric",
          month: "long",
        })} · ${currentStudent.department}, year ${currentStudent.year}`}
        actions={
          <Badge tone="brand" size="lg" dot>
            {morningTrip?.status === "in_transit" ? "Morning trip running" : "Morning trip scheduled"}
          </Badge>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1.65fr_1fr]">
        <div className="space-y-4">
          {/* Live bus card */}
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-brand-50 text-[13px] font-bold text-brand-700">
                  {route.code.replace("R-", "")}
                </span>
                <div>
                  <p className="text-[15px] font-semibold text-ink">{route.name}</p>
                  <p className="text-xs text-ink-muted">
                    {route.code} · {stops.length} stops · {formatDuration(route.durationMin)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <TripStatusBadge status={morningTrip?.status ?? "scheduled"} />
                <Link
                  to="/student/tracking"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-brand-700"
                >
                  <Navigation className="size-3.5" /> Track live
                </Link>
              </div>
            </div>

            <div className="p-3 sm:p-4">
              <RouteMap
                stops={stops}
                bus={live ? { lat: live.lat, lng: live.lng, label: route.name } : undefined}
                height="248px"
              />
            </div>

            <div className="grid gap-px bg-hairline sm:grid-cols-3">
              {[
                {
                  label: "Next stop",
                  value: nextStop?.name ?? "—",
                  hint: nextStop ? etaHint : "Trip not started",
                  icon: MapPin,
                },
                {
                  label: "Your pickup",
                  value: stop.name,
                  hint: `Boarding at ${stop.morningTime}`,
                  icon: Clock,
                },
                {
                  label: "Assigned bus",
                  value: vehicle?.registration ?? "—",
                  hint: vehicle?.model,
                  icon: BusFront,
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
                <span>Trip progress</span>
                <span className="font-semibold text-ink-soft tabular">{progress}%</span>
              </div>
              <Progress value={progress} />
              <div className="mt-3 flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Avatar name={driver?.name ?? "Driver"} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-ink">{driver?.name}</p>
                    <p className="text-[11px] text-ink-muted">
                      Driver · ★ {driver?.rating} · {driver?.experienceYears} yrs
                    </p>
                  </div>
                </div>
                <a
                  href={`tel:${driver?.phone.replace(/\s/g, "")}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-hairline px-3 text-[12px] font-semibold text-ink-soft transition-colors hover:border-brand-200 hover:text-brand-700"
                >
                  <Phone className="size-3.5" /> Call driver
                </a>
              </div>
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          {/* Today */}
          <SectionCard title="Today's trips" description="Both directions of your route">
            <div className="space-y-3">
              {[morningTrip, eveningTrip].filter(Boolean).map((trip) => (
                <div
                  key={trip!.id}
                  className="rounded-xl border border-hairline bg-canvas/60 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[13px] font-semibold capitalize text-ink">
                      {trip!.direction} trip
                    </p>
                    <TripStatusBadge status={trip!.status} />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-ink-muted">
                    <span className="flex items-center gap-1">
                      <Clock className="size-3" />
                      {trip!.direction === "morning" ? "06:45" : "17:20"}
                    </span>
                    <span>
                      {trip!.startedAt ? `Started ${formatClock(trip!.startedAt)}` : "Not started"}
                    </span>
                  </div>
                </div>
              ))}
              <Link
                to="/student/trip"
                className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand-700 hover:text-brand-800"
              >
                View trip detail <ArrowRight className="size-3.5" />
              </Link>
            </div>
          </SectionCard>

          {/* Pickup */}
          <SectionCard
            title="Your pickup point"
            action={
              <Link
                to="/student/pickup"
                className="text-[12px] font-semibold text-brand-700 hover:text-brand-800"
              >
                Details
              </Link>
            }
          >
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                <MapPin className="size-[18px]" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">{stop.name}</p>
                <p className="mt-0.5 text-xs text-ink-muted">{stop.landmark}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <Badge tone="outline" size="sm">
                    <Clock className="size-3" /> {stop.morningTime} AM
                  </Badge>
                  <Badge tone="outline" size="sm">
                    <Ticket className="size-3" /> {stop.studentsCount} students
                  </Badge>
                </div>
              </div>
            </div>
          </SectionCard>

          {/* Notifications */}
          <SectionCard
            title="Notifications"
            description={`${db.notifications.filter((item) => !item.read).length} unread`}
            action={
              <Link
                to="/student/notifications"
                className="text-[12px] font-semibold text-brand-700 hover:text-brand-800"
              >
                View all
              </Link>
            }
          >
            {unread.length === 0 ? (
              <p className="text-[13px] text-ink-muted">You are all caught up.</p>
            ) : (
              <ul className="space-y-3">
                {unread.map((item) => (
                  <li key={item.id} className="flex gap-3">
                    <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                      <BellRing className="size-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-ink">{item.title}</p>
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-ink-muted">
                        {item.body}
                      </p>
                      <button
                        onClick={() => markNotificationRead(item.id)}
                        className="mt-1 text-[11px] font-medium text-brand-700 hover:text-brand-800"
                      >
                        {formatRelative(item.at)} · Mark read
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
