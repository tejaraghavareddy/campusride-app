import { useMutation } from "convex/react";
import {
  AlertTriangle,
  CheckCircle2,
  CircleDot,
  Crosshair,
  Loader2,
  MapPin,
  Play,
  Radio,
  Satellite,
  Square,
  Wifi,
  WifiOff,
  Users,
} from "lucide-react";
import * as React from "react";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { RouteMap } from "@/components/map/route-map";
import { PageHeader } from "@/components/shared/page-header";
import { ConfirmDialog } from "@/components/shared/record-form";
import { SectionCard } from "@/components/shared/section";
import { ActiveDot, TripStatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/misc";
import { useDriverContext } from "@/data/hooks";
import { useCampusRide } from "@/data/store";
import { distanceMeters } from "@/lib/tracking/geo";
import { useDriverTracking, type TrackingPhase } from "@/lib/tracking";
import { formatClock } from "@/lib/utils";

const phaseMeta: Record<TrackingPhase, { label: string; tone: "brand" | "amber" | "rose" | "neutral" }> = {
  idle: { label: "Not sharing", tone: "neutral" },
  starting: { label: "Waiting for GPS", tone: "amber" },
  tracking: { label: "Sharing live", tone: "brand" },
  paused: { label: "Paused · tab hidden", tone: "amber" },
  stale: { label: "GPS signal lost", tone: "rose" },
  denied: { label: "Permission blocked", tone: "rose" },
  unsupported: { label: "GPS unsupported", tone: "rose" },
  error: { label: "Tracking error", tone: "rose" },
};

function relativeSeconds(timestamp: number | null) {
  if (!timestamp) return "never";
  const seconds = Math.max(0, Math.round((Date.now() - timestamp) / 1000));
  if (seconds < 5) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  return `${minutes} min ago`;
}

export default function TripControl() {
  const { endTrip } = useCampusRide();
  const { route, stops, vehicle, morningTrip, live } = useDriverContext();
  const publishLocation = useMutation(api.liveLocations.publish);
  const startMine = useMutation(api.trips.startMine);
  const [starting, setStarting] = React.useState(false);
  const [startedTripId, setStartedTripId] = React.useState<string | null>(null);
  const [startError, setStartError] = React.useState<string | null>(null);

  const [checklist, setChecklist] = React.useState({
    walkaround: true,
    students: false,
    fuel: true,
  });
  const [confirmEnd, setConfirmEnd] = React.useState(false);

  const status = morningTrip?.status ?? "scheduled";
  const running = status === "in_transit" || status === "boarding";
  const trackingTripId = running && morningTrip ? morningTrip.id : startedTripId ?? undefined;
  const completed = status === "completed";
  const expected = stops.reduce((sum, stop) => sum + stop.studentsCount, 0);
  const allChecked = Object.values(checklist).every(Boolean);

  // The hook watches the device and publishes through the authenticated mutation.
  const tracking = useDriverTracking({
    active: Boolean(vehicle && trackingTripId),
    vehicleId: vehicle?.id,
    tripId: trackingTripId,
    publish: (input) =>
      publishLocation({
        vehicleId: input.vehicleId as Id<"vehicles">,
        tripId: input.tripId as Id<"trips">,
        latitude: input.latitude,
        longitude: input.longitude,
        speed: input.speed,
        heading: input.heading,
        accuracyM: input.accuracyM,
      }),
  });

  const meta = phaseMeta[tracking.phase];
  const mapBus = tracking.fix
    ? { lat: tracking.fix.latitude, lng: tracking.fix.longitude, label: route.name }
    : running && live
      ? { lat: live.lat, lng: live.lng, label: route.name }
      : undefined;

  // Nearest stop is derived locally from the real fix; the backend still owns
  // what students see, and only requires coordinates for a ping.
  const nearest = tracking.fix
    ? stops
        .map((stop) => ({
          stop,
          metres: distanceMeters(
            { latitude: tracking.fix!.latitude, longitude: tracking.fix!.longitude },
            { latitude: stop.lat, longitude: stop.lng },
          ),
        }))
        .sort((a, b) => a.metres - b.metres)[0]
    : undefined;

  const handleStart = async () => {
    setStarting(true);
    setStartError(null);
    try {
      // The backend validates the driver's assigned vehicle and creates or
      // activates today's trip, then returns the id we publish against.
      const started = await startMine({});
      setStartedTripId(started.tripId);
    } catch (error) {
      setStartError(
        error instanceof Error ? error.message : "The trip could not be started.",
      );
    } finally {
      setStarting(false);
    }
  };

  const handleEnd = () => {
    const tripId = morningTrip?.id ?? startedTripId;
    if (!tripId) return;
    tracking.disable();
    endTrip(tripId);
    setStartedTripId(null);
    setConfirmEnd(false);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Trip control"
        description="Start the trip to create the active record, then share the device's real GPS position until you end it."
        backTo="/driver"
        actions={
          <div className="flex items-center gap-2">
            {tracking.phase === "tracking" ? <ActiveDot label="GPS live" /> : null}
            <TripStatusBadge status={status} />
          </div>
        }
      />

      {running && tracking.phase === "tracking" ? (
        <div className="flex items-center gap-2.5 rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3 text-[12px] font-medium text-brand-900">
          <span className="relative flex size-2.5">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand-500 opacity-70" />
            <span className="relative inline-flex size-2.5 rounded-full bg-brand-600" />
          </span>
          Sharing live location with students · updates every {Math.round(tracking.intervalMs / 1000)}s
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-5 py-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                  {morningTrip?.direction ?? "Morning"} trip · {morningTrip?.date ?? "today"}
                </p>
                <p className="mt-0.5 text-[15px] font-semibold text-ink">
                  {route.code} · {route.name}
                </p>
              </div>
              {running ? (
                <ActiveDot label="Trip live" />
              ) : completed ? (
                <Badge tone="slate">Trip closed</Badge>
              ) : (
                <Badge tone="neutral">Not started</Badge>
              )}
            </div>

            <div className="p-3 sm:p-4">
              <RouteMap stops={stops} bus={mapBus} height="240px" />
            </div>

            <div className="space-y-4 border-t border-hairline px-5 py-5">
              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  { label: "Started", value: morningTrip?.startedAt ? formatClock(morningTrip.startedAt) : "—" },
                  { label: "Ended", value: morningTrip?.endedAt ? formatClock(morningTrip.endedAt) : "—" },
                  { label: "On board", value: `${morningTrip?.studentsOnBoard ?? 0}/${expected}` },
                ].map((item) => (
                  <div key={item.label} className="rounded-xl bg-canvas px-3.5 py-3">
                    <p className="text-[10px] uppercase tracking-wider text-ink-muted">{item.label}</p>
                    <p className="mt-1 text-[13px] font-semibold tabular text-ink">{item.value}</p>
                  </div>
                ))}
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-[11px] text-ink-muted">
                  <span>Progress</span>
                  <span className="font-semibold tabular text-ink-soft">
                    {morningTrip?.progressPct ?? 0}%
                  </span>
                </div>
                <Progress value={morningTrip?.progressPct ?? 0} />
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  size="lg"
                  className="flex-1"
                  disabled={running || completed || !allChecked || starting}
                  onClick={() => void handleStart()}
                >
                  {starting ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Play className="size-4" />
                  )}{" "}
                  {completed ? "Trip completed" : running ? "Trip running" : starting ? "Starting…" : "Start trip"}
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className="flex-1"
                  disabled={!running}
                  onClick={() => setConfirmEnd(true)}
                >
                  <Square className="size-4" /> End trip
                </Button>
              </div>
              {startError ? (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-700">
                  {startError}
                </p>
              ) : null}
              {!allChecked && !running ? (
                <p className="text-[11px] text-amber-700">
                  Complete the pre-trip checklist before starting the trip.
                </p>
              ) : null}
              <p className="text-[11px] leading-relaxed text-ink-muted">
                Ending the trip marks it completed on the server and deletes the shared position, so
                students stop seeing the bus.
              </p>
            </div>
          </Card>

          <SectionCard title="Trip log" description="Recorded from the trip and GPS session">
            <ol className="space-y-3">
              {[
                {
                  label: morningTrip
                    ? `${morningTrip.direction} trip scheduled for ${morningTrip.date}`
                    : "Waiting for today's schedule",
                  time: "scheduled",
                  done: Boolean(morningTrip),
                },
                {
                  label: morningTrip?.startedAt
                    ? `Trip started at ${formatClock(morningTrip.startedAt)}`
                    : "Waiting for driver to start",
                  time: morningTrip?.startedAt ? "—" : "pending",
                  done: Boolean(morningTrip?.startedAt),
                },
                {
                  label: tracking.fix
                    ? `GPS fix ±${Math.round(tracking.fix.accuracyM)} m${
                        nearest ? ` · nearest ${nearest.stop.name} (${Math.round(nearest.metres)} m)` : ""
                      }`
                    : "No GPS fix yet",
                  time: tracking.lastSentAt ? `sent ${relativeSeconds(tracking.lastSentAt)}` : "—",
                  done: Boolean(tracking.lastSentAt),
                },
                {
                  label: morningTrip?.endedAt
                    ? `Trip ended at ${formatClock(morningTrip.endedAt)}`
                    : "Trip end pending",
                  time: morningTrip?.endedAt ? "—" : "pending",
                  done: Boolean(morningTrip?.endedAt),
                },
              ].map((event) => (
                <li key={event.label} className="flex items-start gap-3">
                  {event.done ? (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-600" />
                  ) : (
                    <CircleDot className="mt-0.5 size-4 shrink-0 text-ink-muted" />
                  )}
                  <p className="flex-1 text-[12px] text-ink-soft">{event.label}</p>
                  <span className="shrink-0 text-[11px] tabular text-ink-muted">{event.time}</span>
                </li>
              ))}
            </ol>
          </SectionCard>
        </div>

        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Satellite className="size-4 text-brand-700" />
                <p className="text-[13px] font-semibold text-ink">GPS & network</p>
              </div>
              <Badge tone={meta.tone} dot={tracking.phase === "tracking"}>
                {meta.label}
              </Badge>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline px-2.5 py-1 text-[11px] text-ink-muted">
                <Crosshair className="size-3" /> {tracking.providerLabel}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] ${
                  tracking.online
                    ? "border-brand-200 bg-brand-50 text-brand-800"
                    : "border-rose-200 bg-rose-50 text-rose-700"
                }`}
              >
                {tracking.online ? <Wifi className="size-3" /> : <WifiOff className="size-3" />}
                {tracking.online ? "Online" : "Offline"}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 text-[12px]">
              <div className="rounded-xl bg-canvas px-3 py-2.5">
                <p className="text-[10px] uppercase tracking-wider text-ink-muted">Last fix</p>
                <p className="mt-0.5 font-semibold text-ink">
                  {tracking.fix ? relativeSeconds(tracking.fix.timestamp) : "—"}
                </p>
              </div>
              <div className="rounded-xl bg-canvas px-3 py-2.5">
                <p className="text-[10px] uppercase tracking-wider text-ink-muted">Last sent</p>
                <p className="mt-0.5 font-semibold text-ink">
                  {tracking.sending ? "sending…" : relativeSeconds(tracking.lastSentAt)}
                </p>
              </div>
              <div className="rounded-xl bg-canvas px-3 py-2.5">
                <p className="text-[10px] uppercase tracking-wider text-ink-muted">Accuracy</p>
                <p className="mt-0.5 font-semibold tabular text-ink">
                  {tracking.fix ? `±${Math.round(tracking.fix.accuracyM)} m` : "—"}
                </p>
              </div>
              <div className="rounded-xl bg-canvas px-3 py-2.5">
                <p className="text-[10px] uppercase tracking-wider text-ink-muted">Speed</p>
                <p className="mt-0.5 font-semibold tabular text-ink">
                  {tracking.fix ? `${Math.round(tracking.fix.speedKph ?? 0)} km/h` : "—"}
                </p>
              </div>
            </div>

            {tracking.fix ? (
              <p className="mt-2 text-[11px] tabular text-ink-muted">
                {tracking.fix.latitude.toFixed(5)}, {tracking.fix.longitude.toFixed(5)}
              </p>
            ) : null}

            <div className="mt-4 border-t border-hairline pt-4">
              {!running ? (
                <p className="rounded-xl bg-canvas px-3.5 py-2.5 text-[11px] leading-relaxed text-ink-muted">
                  Location sharing is available only while a trip is running. It starts after you
                  start the trip and allow location access.
                </p>
              ) : tracking.enabled ? (
                <div className="space-y-2.5">
                  {tracking.waitingForFix ? (
                    <p className="flex items-center gap-2 rounded-xl bg-canvas px-3 py-2.5 text-[11px] text-ink-muted">
                      <Loader2 className="size-3.5 shrink-0 animate-spin" />
                      Allow the browser's location prompt and keep the app open while GPS locks on.
                    </p>
                  ) : null}
                  {tracking.stale ? (
                    <p className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] leading-relaxed text-amber-900">
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                      No GPS fix for a while. Students see the last known position as stale. Move to
                      an open area; tracking resumes automatically.
                    </p>
                  ) : null}
                  {tracking.paused ? (
                    <p className="rounded-xl bg-canvas px-3 py-2.5 text-[11px] leading-relaxed text-ink-muted">
                      This tab is in the background, so tracking is paused. Keep the app visible
                      while driving.
                    </p>
                  ) : null}
                  {!tracking.online ? (
                    <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[11px] leading-relaxed text-rose-700">
                      You are offline. The latest fix is kept in memory and sent when the connection
                      returns.
                    </p>
                  ) : null}
                  <Button variant="outline" className="w-full" onClick={tracking.disable}>
                    Stop sharing location
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-[11px] leading-relaxed text-ink-soft">
                    CampusRide uses this phone's GPS <strong>only while this trip is running</strong>{" "}
                    to show students where the bus is. Coordinates are sent to your college's Convex
                    deployment every {Math.round(tracking.intervalMs / 1000)} seconds. Sharing stops
                    the moment you end the trip or leave this screen.
                  </p>
                  <Button
                    className="w-full"
                    onClick={() => void tracking.enable()}
                    disabled={!tracking.isSupported || tracking.phase === "denied"}
                  >
                    {tracking.phase === "denied" ? (
                      "Location blocked in browser"
                    ) : (
                      <>
                        <Radio className="size-4" /> Allow location & start sharing
                      </>
                    )}
                  </Button>
                  {tracking.phase === "denied" ? (
                    <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[11px] leading-relaxed text-rose-700">
                      Allow location for this site in your browser settings, then reload and try
                      again.
                    </p>
                  ) : null}
                  {!tracking.isSupported ? (
                    <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[11px] text-rose-700">
                      This browser does not support GPS. Use Chrome on Android for tracking.
                    </p>
                  ) : null}
                </div>
              )}

              {tracking.message && tracking.enabled ? (
                <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
                  {tracking.message}
                </p>
              ) : null}
              {tracking.sending ? (
                <p className="mt-2 flex items-center gap-1.5 text-[11px] text-ink-muted">
                  <Loader2 className="size-3 animate-spin" /> Sending position…
                </p>
              ) : null}
            </div>
          </Card>

          <SectionCard title="Pre-trip checklist" description="Tick every item before starting">
            <div className="space-y-3.5">
              {[
                { key: "walkaround" as const, label: "Walk-around and tyre check" },
                { key: "students" as const, label: "Boarding list verified with stop counts" },
                { key: "fuel" as const, label: "Fuel level sufficient for the route" },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-start gap-2.5 text-[12px] text-ink-soft"
                >
                  <input
                    type="checkbox"
                    checked={checklist[item.key]}
                    onChange={(event) =>
                      setChecklist((prev) => ({ ...prev, [item.key]: event.target.checked }))
                    }
                    className="mt-0.5 size-4 rounded border-hairline text-brand-600 focus:ring-brand-500"
                  />
                  {item.label}
                </label>
              ))}
            </div>
          </SectionCard>

          <div className="flex gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-[12px] leading-relaxed text-amber-900">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-semibold">Foreground tracking only</p>
              <p className="mt-1">
                Keep CampusRide open while driving. Locking the phone, switching apps or closing the
                browser suspends GPS updates; this browser build cannot track in the background. End
                the trip immediately after the last stop.
              </p>
            </div>
          </div>

          <Card className="p-5">
            <div className="flex items-center gap-2">
              <Users className="size-4 text-brand-700" />
              <p className="text-[13px] font-semibold text-ink">Boarding expected</p>
            </div>
            <p className="mt-2 text-[12px] text-ink-muted">
              {expected} students across {stops.length} stops.{" "}
              {nearest ? (
                <>
                  Nearest stop is <span className="font-medium text-ink">{nearest.stop.name}</span>,
                  about {Math.round(nearest.metres)} m away.
                </>
              ) : (
                "Start sharing to see the nearest stop."
              )}
            </p>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirmEnd}
        onClose={() => setConfirmEnd(false)}
        title="End this trip?"
        description="Students will stop seeing the bus, the shared position is deleted, and no further GPS updates are accepted."
        confirmLabel="End trip"
        onConfirm={handleEnd}
      />
    </div>
  );
}
