import * as React from "react";

import { bearingDegrees, distanceMeters } from "./geo";
import { resolveLocationIntervalMs, resolveLocationProvider } from "./index";
import type {
  LocationFix,
  LocationProvider,
  LocationProviderError,
  LocationPermission,
} from "./types";

/** Payload handed to the Convex publisher; ids stay strings for provider swaps. */
export interface PublishLocation {
  vehicleId: string;
  tripId: string;
  latitude: number;
  longitude: number;
  speed: number;
  heading: number;
  accuracyM?: number;
}

export type TrackingPhase =
  | "idle"
  | "starting"
  | "tracking"
  | "paused"
  | "stale"
  | "denied"
  | "unsupported"
  | "error";

export interface TrackingStatus {
  phase: TrackingPhase;
  /** Explanation for the driver when something needs attention. */
  message: string | null;
  fix: LocationFix | null;
  lastSentAt: number | null;
  online: boolean;
  enabled: boolean;
  paused: boolean;
  stale: boolean;
  waitingForFix: boolean;
  sending: boolean;
  permission: LocationPermission;
  providerLabel: string;
  intervalMs: number;
  isSupported: boolean;
}

/** Do not write again until the bus moved this far… */
const MIN_MOVEMENT_M = 12;
/** …or this many intervals passed, whichever comes first (a parked-bus heartbeat). */
const MAX_INTERVALS_WITHOUT_MOVEMENT = 3;

/**
 * Foreground GPS tracking for a driver's running trip.
 *
 * - Watches the device only while the trip is active, the driver enabled
 *   sharing, and the tab is visible.
 * - Publishes at most once per configured interval, and skips writes when the
 *   bus has not moved and the last ping is still fresh.
 * - Stops and releases the watcher when the trip ends or the page unmounts.
 * - Never invents coordinates: every fix comes from the provider.
 *
 * Limitations by design: a locked phone, backgrounded tab or closed browser
 * suspends browser geolocation. This is not continuous background tracking; a
 * native build should replace the provider.
 */
export function useDriverTracking({
  active,
  vehicleId,
  tripId,
  publish,
  intervalMs = resolveLocationIntervalMs(),
  provider: injectedProvider,
}: {
  active: boolean;
  vehicleId: string | undefined;
  tripId: string | undefined;
  publish: (input: PublishLocation) => Promise<unknown>;
  intervalMs?: number;
  provider?: LocationProvider;
}): TrackingStatus & { enable: () => Promise<void>; disable: () => void } {
  const providerRef = React.useRef<LocationProvider | null>(null);
  if (!providerRef.current) providerRef.current = injectedProvider ?? resolveLocationProvider();
  const provider = providerRef.current;

  const [enabled, setEnabled] = React.useState(false);
  const [paused, setPaused] = React.useState(false);
  const [phase, setPhase] = React.useState<TrackingPhase>("idle");
  const [message, setMessage] = React.useState<string | null>(null);
  const [fix, setFix] = React.useState<LocationFix | null>(null);
  const [lastSentAt, setLastSentAt] = React.useState<number | null>(null);
  const [sending, setSending] = React.useState(false);
  const [online, setOnline] = React.useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  const [permission, setPermission] = React.useState<LocationPermission>("unknown");
  const [clock, setClock] = React.useState(() => Date.now());

  const latestFixRef = React.useRef<LocationFix | null>(null);
  const lastSentFixRef = React.useRef<LocationFix | null>(null);
  const inFlightRef = React.useRef(false);
  const watchStopRef = React.useRef<(() => void) | null>(null);
  const publishRef = React.useRef(publish);
  publishRef.current = publish;

  const stopWatch = React.useCallback(() => {
    watchStopRef.current?.();
    watchStopRef.current = null;
  }, []);

  // Network status, so a lost connection is visible and sending pauses.
  React.useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  // Read the current permission without prompting the driver.
  React.useEffect(() => {
    let cancelled = false;
    void provider.queryPermission().then((state) => {
      if (cancelled) return;
      setPermission(state);
      if (state === "denied") {
        setPhase("denied");
        setMessage(
          "Location permission is blocked for this site. Allow it in the browser settings, then press Retry.",
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [provider]);

  const send = React.useCallback(
    async (sample: LocationFix) => {
      if (!vehicleId || !tripId || inFlightRef.current) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) return;

      inFlightRef.current = true;
      setSending(true);
      try {
        await publishRef.current({
          vehicleId,
          tripId,
          latitude: sample.latitude,
          longitude: sample.longitude,
          speed: Math.round(sample.speedKph ?? 0),
          heading: Math.round(sample.headingDeg ?? 0),
          accuracyM: Math.round(sample.accuracyM),
        });
        lastSentFixRef.current = sample;
        setLastSentAt(Date.now());
        setMessage(null);
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Could not send the location.");
      } finally {
        inFlightRef.current = false;
        setSending(false);
      }
    },
    [tripId, vehicleId],
  );

  const sendRef = React.useRef(send);
  sendRef.current = send;

  // One watcher per active session; always released on teardown.
  React.useEffect(() => {
    if (!active || !enabled || paused) {
      stopWatch();
      return;
    }
    if (!provider.isSupported()) {
      setEnabled(false);
      setPhase("unsupported");
      setMessage("This browser does not provide GPS. Use a device with location support.");
      return;
    }

    setPhase("starting");
    const stop = provider.watch(
      {
        onFix: (next) => {
          const previous = latestFixRef.current;
          const elapsedSeconds = previous
            ? Math.max(0.5, (next.timestamp - previous.timestamp) / 1000)
            : 0;
          const normalized: LocationFix = {
            ...next,
            // Fall back to derived speed/heading when the device omits them.
            speedKph:
              next.speedKph ??
              (previous
                ? (distanceMeters(previous, next) / elapsedSeconds) * 3.6
                : 0),
            headingDeg:
              next.headingDeg ?? (previous ? bearingDegrees(previous, next) : 0),
          };
          latestFixRef.current = normalized;
          setFix(normalized);
          setClock(Date.now());
          setPhase("tracking");
          setMessage(null);
          setPermission((current) => (current === "unknown" ? "granted" : current));
          if (!lastSentFixRef.current) void sendRef.current(normalized);
        },
        onError: (error: LocationProviderError) => {
          if (error.code === "permission-denied") {
            stopWatch();
            setEnabled(false);
            setPhase("denied");
            setPermission("denied");
          } else if (error.code === "unsupported") {
            stopWatch();
            setEnabled(false);
            setPhase("unsupported");
          } else {
            setPhase("stale");
          }
          setMessage(error.message);
        },
      },
      { intervalMs },
    );
    watchStopRef.current = stop;

    return () => {
      stop();
      if (watchStopRef.current === stop) watchStopRef.current = null;
    };
  }, [active, enabled, paused, intervalMs, provider, stopWatch]);

  // Publish loop: throttled, skips parked repeats, resumes after reconnecting.
  React.useEffect(() => {
    if (!active || !enabled || paused) return;

    const flush = () => {
      const sample = latestFixRef.current;
      if (!sample) return;
      const last = lastSentFixRef.current;
      if (last) {
        const elapsed = sample.timestamp - last.timestamp;
        const moved = distanceMeters(last, sample);
        if (
          moved < MIN_MOVEMENT_M &&
          elapsed < intervalMs * MAX_INTERVALS_WITHOUT_MOVEMENT
        ) {
          return;
        }
      }
      void sendRef.current(sample);
    };

    flush();
    const timer = window.setInterval(flush, intervalMs);
    return () => window.clearInterval(timer);
  }, [active, enabled, paused, intervalMs, online]);

  // Ticks for the stale indicator.
  React.useEffect(() => {
    if (!active || !enabled) return;
    const timer = window.setInterval(() => setClock(Date.now()), 5_000);
    return () => window.clearInterval(timer);
  }, [active, enabled]);

  // Browsers stop or throttle geolocation in hidden tabs; pause openly instead
  // of pretending to track in the background.
  React.useEffect(() => {
    if (!active || !enabled) return;
    const onVisibility = () => setPaused(document.hidden);
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [active, enabled]);

  // A finished trip turns sharing off and releases the watcher.
  React.useEffect(() => {
    if (active) return;
    stopWatch();
    setEnabled(false);
    setPaused(false);
    setPhase("idle");
    setMessage(null);
    setFix(null);
    setLastSentAt(null);
    latestFixRef.current = null;
    lastSentFixRef.current = null;
  }, [active, stopWatch]);

  // Unmount cleanup.
  React.useEffect(() => stopWatch, [stopWatch]);

  const enable = React.useCallback(async () => {
    setMessage(null);
    const state = await provider.queryPermission();
    setPermission(state);
    if (state === "denied") {
      setPhase("denied");
      setMessage(
        "Location permission is blocked for this site. Allow it in the browser settings, then press Retry.",
      );
      return;
    }
    setEnabled(true);
    setPaused(document.hidden);
    setPhase("starting");
  }, [provider]);

  const disable = React.useCallback(() => {
    setEnabled(false);
    setPaused(false);
    setPhase("idle");
    setMessage(null);
    stopWatch();
  }, [stopWatch]);

  const derivedPhase: TrackingPhase = !active
    ? "idle"
    : !enabled
      ? phase === "denied" || phase === "unsupported" ? phase : "idle"
      : paused
        ? "paused"
        : fix && clock - fix.timestamp > Math.max(30_000, intervalMs * 3)
          ? "stale"
          : phase;

  return {
    phase: derivedPhase,
    message,
    fix,
    lastSentAt,
    online,
    enabled,
    paused,
    stale: derivedPhase === "stale",
    waitingForFix: enabled && active && !paused && fix === null,
    sending,
    permission,
    providerLabel: provider.label,
    intervalMs,
    isSupported: provider.isSupported(),
    enable,
    disable,
  };
}
