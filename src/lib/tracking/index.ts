import { browserGeolocationProvider } from "./browser-provider";
import type { LocationProvider } from "./types";

export * from "./types";
export { browserGeolocationProvider } from "./browser-provider";
export { useDriverTracking } from "./use-driver-tracking";
export type { PublishLocation, TrackingPhase, TrackingStatus } from "./use-driver-tracking";

declare global {
  interface Window {
    /**
     * Native provider registration point.
     *
     * A Capacitor/Android build can define `window.CampusRideLocation` before the
     * React bundle runs (for example in the WebView bootstrap) with an object
     * implementing `LocationProvider`. No screen or backend change is needed.
     */
    CampusRideLocation?: LocationProvider;
  }
}

export const DEFAULT_LOCATION_INTERVAL_MS = 15_000;
export const MIN_LOCATION_INTERVAL_MS = 5_000;
export const MAX_LOCATION_INTERVAL_MS = 60_000;

/** Reporting interval, configurable through `VITE_LOCATION_UPDATE_INTERVAL_MS`. */
export function resolveLocationIntervalMs(): number {
  const raw = Number(import.meta.env.VITE_LOCATION_UPDATE_INTERVAL_MS);
  const value = Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_LOCATION_INTERVAL_MS;
  return Math.min(MAX_LOCATION_INTERVAL_MS, Math.max(MIN_LOCATION_INTERVAL_MS, Math.round(value)));
}

/** Native provider when one is registered, otherwise the browser's GPS. */
export function resolveLocationProvider(): LocationProvider {
  if (typeof window !== "undefined" && window.CampusRideLocation) {
    return window.CampusRideLocation;
  }
  return browserGeolocationProvider;
}
