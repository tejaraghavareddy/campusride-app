import { useQuery_experimental } from "convex/react";
import {
  AlertTriangle,
  BusFront,
  Clock,
  Gauge,
  Loader2,
  MapPin,
  Phone,
  RefreshCw,
  Satellite,
  ShieldCheck,
  Signal,
  Timer,
} from "lucide-react";
import * as React from "react";
import { Link } from "react-router-dom";

import { api } from "@convex/_generated/api";
import { LiveBusMap, type LiveMapStop } from "@/components/map/live-bus-map";
import { PageHeader } from "@/components/shared/page-header";
import { TripStatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Avatar, Progress } from "@/components/ui/misc";
import {
  formatLocationAge,
  formatUpdateClock,
  resolveTrackingFreshness,
  type TrackingFreshness,
} from "@/lib/live-tracking";
import { cn } from "@/lib/utils";

const freshnessMeta: Record<
  TrackingFreshness,
  { label: string; tone: "brand" | "rose" | "amber" | "neutral" }
> = {
  live: { label: "Live", tone: "brand" },
  stale: { label: "Location unavailable", tone: "rose" },
  unavailable: { label: "Location unavailable", tone: "neutral" },
  "not-running": { label: "Trip not running", tone: "amber" },
};

/**
 * Student live tracking.
 *
 * Subscribes to `studentTracking.overview`, a Convex query that resolves the
 * bus from the signed-in student's own assignment and returns only that route's
 * data. New GPS pings repaint the map, and the marker animates between fixes.
 */
export default function StudentLiveTracking() {
  const query = useQuery_experimental({ query: api.studentTracking.overview, args: {} });
  const data = query.status === "success" ? query.data : null;
  const serverNow = useServerNow(data?.serverTime);

  if (query.status === "pending") return <TrackingLoading />;

  if (query.status === "error") {
    return (
      <TrackingError
        message={query.error instanceof Error ? query.error.message : String(query.error)}
      />
    );
  }

  if (!data) return <TrackingError message="No tracking data is available for your account." />;

  const live = data.live;
  const tripStatus = data.trip?.status ?? null;
  const freshness = resolveTrackingFreshness({
    updatedAt: live?.updatedAt ?? null,
    now: serverNow,
    tripStatus,
  });
  const meta = freshnessMeta[freshness];
  const updatedLabel = live ? formatUpdateClock(live.updatedAt) : null;
  const ageMs = live ? Math.max(0, serverNow - live.updatedAt) : null;
  const ageLabel = ageMs !== null ? formatLocationAge(ageMs) : null;
  const liveNow = freshness === "live";
  const eta = data.eta;
  const etaCopy =
    eta.minutes !== null
      ? eta.status === "ok"
        ? `~${eta.minutes} min`
        : `~${eta.minutes} min (earlier estimate)`
      : "Unavailable";
  const etaDetail =
    eta.minutes === null
      ? eta.status === "not_running"
        ? "Your trip is not running, so no arrival estimate is being computed."
        : eta.status === "no_location"
          ? "Waiting for a GPS position from your bus."
          : "No traffic-aware estimate is available for this stop yet."
      : eta.status === "stale_gps"
        ? "The last GPS position is stale, so this estimate is not live."
        : eta.status === "stale"
          ? "This estimate is being refreshed after the bus moved."
          : `Traffic-aware estimate from Google Routes${
              eta.distanceMeters ? ` · ${(eta.distanceMeters / 1000).toFixed(1)} km road distance` : ""
            }${eta.computedAt ? ` · computed ${formatUpdateClock(eta.computedAt)}` : ""}`;

  const mapStops: LiveMapStop[] = data.stops.map((stop) => ({
    id: stop.id,
    name: stop.name,
    order: stop.order,
    lat: stop.latitude,
    lng: stop.longitude,
    isPickup: stop.id === data.pickupStop?.id,
  }));

  const bus = live
    ? {
        lat: live.latitude,
        lng: live.longitude,
        heading: live.heading,
        speedKmph: live.speed,
      }
    : null;

  const routePath = data.route.coordinates.map((point) => ({
    lat: point.latitude,
    lng: point.longitude,
  }));

  const headingCopy =
    freshness === "live"
      ? `Updated ${updatedLabel} · ${ageLabel}`
      : freshness === "stale"
        ? `Last updated ${updatedLabel} (${ageLabel}) — not receiving live GPS`
        : freshness === "not-running"
          ? `Trip ${tripStatus ?? "inactive"} · last updated ${updatedLabel ?? "never"}`
          : "No GPS position has been shared for your bus yet";

  const statusBanner =
    freshness === "live"
      ? null
      : {
          title: freshness === "stale" ? "Location unavailable" : meta.label,
          body:
            freshness === "stale"
              ? `We stopped receiving GPS from your bus. Last updated ${updatedLabel} (${ageLabel}). It may still be on the road, but this position is not live.`
              : freshness === "not-running"
                ? `Your bus is not sharing GPS while the trip is inactive. ${updatedLabel ? `Last updated ${updatedLabel} (${ageLabel}).` : ""}`
                : "Your bus has not shared a location today. Check back when the driver starts the trip.",
        };

  return (
    <div className="-mx-4 -mt-5 -mb-28 lg:mx-0 lg:mt-0 lg:mb-0">
      <div className="hidden pb-4 lg:block">
        <PageHeader
          title="Live bus tracking"
          description={`${data.route.code} · ${data.route.name} · updates arrive from the driver's phone over Convex.`}
          actions={
            <>
              <Badge tone={meta.tone} size="lg" dot={liveNow}>
                {meta.label}
              </Badge>
              <Link
                to="/student/pickup"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-hairline bg-white px-4 text-[13px] font-semibold text-ink transition-colors hover:border-brand-200"
              >
                <MapPin className="size-4" /> Pickup point
              </Link>
            </>
          }
        />
      </div>

      <div className="lg:grid lg:grid-cols-[1.7fr_1fr] lg:gap-4">
        {/* Map: full-screen on mobile, framed panel on desktop. */}
        <div className="relative h-[calc(100dvh-4rem)] w-full overflow-hidden lg:h-[calc(100dvh-14rem)] lg:min-h-[540px] lg:rounded-2xl lg:border lg:border-hairline lg:shadow-soft">
          <LiveBusMap
            stops={mapStops}
            path={routePath}
            bus={bus}
            stale={!liveNow}
            busLabel={`${data.vehicle?.busNumber ?? "Bus"} · ${data.route.code}`}
          />

          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-black/25 via-black/5 to-transparent px-3 pb-12 pt-3">
            <div className="flex items-start justify-between gap-2">
              <div className="pointer-events-auto rounded-xl border border-white/40 bg-white/95 px-3 py-2 shadow-sm backdrop-blur">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                  {data.vehicle?.busNumber ?? "No bus assigned"} · {data.route.code}
                </p>
                <p className="text-[13px] font-semibold leading-tight text-ink">{data.route.name}</p>
              </div>
              <Badge
                tone={meta.tone}
                dot={liveNow}
                className="pointer-events-auto border-white/40 bg-white/95 shadow-sm backdrop-blur"
              >
                {liveNow ? "Live" : meta.label}
              </Badge>
            </div>

            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
              <Satellite className="size-3" />
              {headingCopy}
            </p>
          </div>

          {statusBanner ? (
            <div className="absolute inset-x-3 top-[6.6rem] z-10 lg:top-[7rem]">
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-white/97 px-3.5 py-3 text-[11px] leading-relaxed text-amber-900 shadow-lifted backdrop-blur">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <div>
                  <p className="text-[12px] font-semibold">{statusBanner.title}</p>
                  <p className="mt-0.5">{statusBanner.body}</p>
                </div>
              </div>
            </div>
          ) : null}

          {/* Compact mobile card over the map. */}
          <div className="absolute inset-x-3 bottom-20 z-10 lg:hidden">
            <Card className="p-4 shadow-lifted">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                    <BusFront className="size-[18px]" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-ink">
                      {data.vehicle?.busNumber ?? "No bus assigned"}
                    </p>
                    <p className="truncate text-[11px] text-ink-muted">
                      {data.vehicle?.registrationNumber ?? "—"} · {data.route.code}
                    </p>
                  </div>
                </div>
                {data.trip ? (
                  <TripStatusBadge status={data.trip.status} />
                ) : (
                  <Badge tone="neutral">No trip today</Badge>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-hairline pt-3">
                <div className="flex min-w-0 items-center gap-2">
                  <Avatar name={data.driver?.name ?? "Driver"} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-[12px] font-semibold text-ink">
                      {data.driver?.name ?? "Driver not assigned"}
                    </p>
                    <p className="truncate text-[11px] text-ink-muted">
                      {data.pickupStop?.name ?? "Pickup not set"}
                    </p>
                  </div>
                </div>
                {data.driver?.phone ? (
                  <a
                    href={`tel:${data.driver.phone.replace(/\s/g, "")}`}
                    aria-label={`Call ${data.driver.name}`}
                    className="flex size-9 shrink-0 items-center justify-center rounded-full border border-hairline text-brand-700"
                  >
                    <Phone className="size-4" />
                  </a>
                ) : null}
              </div>

              <div className="mt-2 flex items-center justify-between border-t border-hairline pt-2 text-[11px]">
                <span className="text-ink-muted">ETA to {data.pickupStop?.name ?? "your stop"}</span>
                <span className="font-semibold tabular text-ink">{etaCopy}</span>
              </div>
              <p className="mt-1 text-[11px] tabular text-ink-muted">
                {updatedLabel ? `Last updated ${updatedLabel} · ${ageLabel}` : "Awaiting first GPS update"}
              </p>
            </Card>
          </div>
        </div>

        {/* Desktop detail column. */}
        <aside className="hidden min-h-0 space-y-3 overflow-y-auto pr-1 lg:block lg:max-h-[calc(100dvh-14rem)]">
          <Card className="p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-semibold text-ink">Trip status</p>
              {data.trip ? (
                <TripStatusBadge status={data.trip.status} />
              ) : (
                <Badge tone="neutral">No trip today</Badge>
              )}
            </div>
            <p className="mt-1 text-[11px] text-ink-muted">
              {data.trip
                ? `${data.trip.direction === "morning" ? "Morning" : "Evening"} trip · ${data.trip.startTime ? `started ${formatUpdateClock(data.trip.startTime)}` : "not started"}`
                : "The transport office has not scheduled this route today."}
            </p>

            <div className="mt-3">
              <div className="mb-1.5 flex items-center justify-between text-[11px] text-ink-muted">
                <span>Route progress</span>
                <span className="font-semibold tabular text-ink-soft">
                  {data.trip?.progressPct ?? 0}%
                </span>
              </div>
              <Progress value={data.trip?.progressPct ?? 0} />
            </div>

            <dl className="mt-4 space-y-2 text-[12px]">
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-1.5 text-ink-muted">
                  <Satellite className="size-3.5" /> Last GPS update
                </dt>
                <dd className="text-right font-medium tabular text-ink">
                  {updatedLabel ? `${updatedLabel} · ${ageLabel}` : "Never"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-1.5 text-ink-muted">
                  <Gauge className="size-3.5" /> Speed
                </dt>
                <dd className="font-medium tabular text-ink">
                  {liveNow && live ? `${Math.round(live.speed)} km/h` : "—"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-1.5 text-ink-muted">
                  <Signal className="size-3.5" /> GPS accuracy
                </dt>
                <dd className="font-medium tabular text-ink">
                  {liveNow && live?.accuracyM != null ? `±${Math.round(live.accuracyM)} m` : "—"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-1.5 text-ink-muted">
                  <Timer className="size-3.5" /> ETA to your stop
                </dt>
                <dd className="text-right font-medium tabular text-ink">{etaCopy}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-1.5 text-ink-muted">
                  <Timer className="size-3.5" /> Delay
                </dt>
                <dd className="font-medium tabular text-ink">
                  {data.trip?.delayMin ? `${data.trip.delayMin} min` : "On schedule"}
                </dd>
              </div>
            </dl>
            <p className="mt-2 text-[11px] leading-relaxed text-ink-muted">{etaDetail}</p>

            {!liveNow ? (
              <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] leading-relaxed text-amber-900">
                {freshness === "not-running"
                  ? "GPS is shared only while a trip is running, so this is not a live position."
                  : freshness === "stale"
                    ? "The last position is older than 45 seconds. Treat it as the last known location, not a live one."
                    : "No position has been received yet."}
              </p>
            ) : null}
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-2">
              <BusFront className="size-4 text-brand-700" />
              <p className="text-[13px] font-semibold text-ink">Your bus</p>
            </div>
            <p className="mt-2 font-display text-xl font-bold text-ink">
              {data.vehicle?.busNumber ?? "Not assigned"}
            </p>
            <p className="text-[12px] text-ink-muted">
              {data.vehicle
                ? `${data.vehicle.registrationNumber}${data.vehicle.model ? ` · ${data.vehicle.model}` : ""}`
                : "Contact the transport office to be assigned a bus."}
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <Badge tone="outline" size="sm">
                {data.route.code}
              </Badge>
              <Badge tone="outline" size="sm">
                {data.stops.length} stops
              </Badge>
              {data.vehicle?.capacity ? (
                <Badge tone="outline" size="sm">
                  {data.vehicle.capacity} seats
                </Badge>
              ) : null}
              {data.vehicle ? (
                <Badge
                  tone={data.vehicle.status === "active" ? "brand" : "amber"}
                  size="sm"
                  className="capitalize"
                >
                  {data.vehicle.status}
                </Badge>
              ) : null}
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-2">
              <Phone className="size-4 text-brand-700" />
              <p className="text-[13px] font-semibold text-ink">Driver</p>
            </div>
            <div className="mt-3 flex items-center gap-3">
              <Avatar name={data.driver?.name ?? "Driver"} />
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-ink">
                  {data.driver?.name ?? "Not assigned"}
                </p>
                <p className="text-[11px] text-ink-muted">
                  {data.driver?.rating != null ? `★ ${data.driver.rating.toFixed(1)}` : "No rating"} ·{" "}
                  {data.driver?.experienceYears ?? 0} yrs experience
                </p>
              </div>
            </div>
            {data.driver?.phone ? (
              <a
                href={`tel:${data.driver.phone.replace(/\s/g, "")}`}
                className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-hairline text-[13px] font-semibold text-ink-soft transition-colors hover:border-brand-200 hover:text-brand-700"
              >
                <Phone className="size-4" /> Call driver
              </a>
            ) : null}
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-2">
              <MapPin className="size-4 text-brand-700" />
              <p className="text-[13px] font-semibold text-ink">Your pickup point</p>
            </div>
            <p className="mt-2 text-[13px] font-semibold text-ink">
              {data.pickupStop?.name ?? "Not set"}
            </p>
            <p className="text-[11px] text-ink-muted">{data.pickupStop?.landmark}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge tone="outline" size="sm">
                <Clock className="size-3" /> Morning {data.pickupStop?.morningTime ?? "—"}
              </Badge>
              <Badge tone="outline" size="sm">
                <Clock className="size-3" /> Evening {data.pickupStop?.eveningTime ?? "—"}
              </Badge>
            </div>
            <p className="mt-2 text-[11px] text-ink-muted">
              Stop {data.pickupStop?.order ?? "—"} of {data.stops.length} · highlighted as “P” on the
              map.
            </p>
          </Card>

          <Card className="p-5">
            <p className="text-[13px] font-semibold text-ink">Route stops</p>
            <ol className="mt-3 space-y-2.5">
              {data.stops.map((stop) => {
                const pickup = stop.id === data.pickupStop?.id;
                return (
                  <li key={stop.id} className="flex items-center gap-2.5 text-[12px]">
                    <span
                      className={cn(
                        "flex size-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
                        pickup
                          ? "bg-ink text-white"
                          : "border border-hairline bg-white text-ink-muted",
                      )}
                    >
                      {pickup ? "P" : stop.order}
                    </span>
                    <span
                      className={cn(
                        "min-w-0 flex-1 truncate",
                        pickup ? "font-semibold text-ink" : "text-ink-soft",
                      )}
                    >
                      {stop.name}
                    </span>
                    <span className="shrink-0 text-[11px] tabular text-ink-muted">
                      {stop.morningTime}
                    </span>
                  </li>
                );
              })}
            </ol>
          </Card>

          <div className="flex gap-2.5 rounded-2xl border border-hairline bg-white p-4 text-[11px] leading-relaxed text-ink-muted">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-700" />
            <p>
              This feed is limited to the bus assigned to your account. Positions come from the
              driver's phone while the trip is running; when those updates stop, the screen shows
              “Location unavailable” and the last update time instead of a live position.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

/** Server-aligned clock, so staleness does not depend on the student's device clock. */
function useServerNow(serverTime: number | undefined) {
  const [now, setNow] = React.useState(() => Date.now());
  const offsetRef = React.useRef(0);

  React.useEffect(() => {
    if (serverTime !== undefined) offsetRef.current = serverTime - Date.now();
  }, [serverTime]);

  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  return now + offsetRef.current;
}

function TrackingLoading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="flex flex-col items-center gap-3 text-center">
        <Loader2 className="size-6 animate-spin text-brand-600" />
        <div>
          <p className="text-[14px] font-semibold text-ink">Loading your bus</p>
          <p className="mt-0.5 text-[12px] text-ink-muted">
            Resolving your route, pickup point and latest GPS position…
          </p>
        </div>
      </div>
    </div>
  );
}

function TrackingError({ message }: { message: string }) {
  return (
    <div className="space-y-5">
      <PageHeader
        title="Live bus tracking"
        description="We could not load tracking for your account."
        backTo="/student"
      />
      <Card className="p-6">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-700">
            <AlertTriangle className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[14px] font-semibold text-ink">Tracking unavailable</p>
            <p className="mt-1 text-[12px] leading-relaxed text-ink-muted">{message}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-brand-600 px-4 text-[13px] font-semibold text-white transition-colors hover:bg-brand-700"
        >
          <RefreshCw className="size-4" /> Try again
        </button>
      </Card>
    </div>
  );
}
