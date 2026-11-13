import {
  LocationProviderError,
  type LocationPermission,
  type LocationProvider,
  type LocationWatchHandlers,
  type LocationWatchOptions,
} from "./types";

function mapGeolocationError(error: GeolocationPositionError): LocationProviderError {
  switch (error.code) {
    case error.PERMISSION_DENIED:
      return new LocationProviderError(
        "permission-denied",
        "Location permission was denied. Allow it in the browser settings to share the bus position.",
      );
    case error.POSITION_UNAVAILABLE:
      return new LocationProviderError(
        "position-unavailable",
        "GPS is unavailable. Move near a window or check that location services are on.",
      );
    case error.TIMEOUT:
      return new LocationProviderError(
        "timeout",
        "The GPS fix timed out. Waiting for the next attempt.",
      );
    default:
      return new LocationProviderError("provider-error", error.message || "GPS error.");
  }
}

/**
 * Browser Geolocation implementation.
 *
 * Uses `navigator.geolocation.watchPosition` so fixes stream from the device.
 * `maximumAge` is capped at the reporting interval, and high accuracy is
 * requested for a moving vehicle. This is foreground tracking: browsers throttle
 * or suspend watchers when the tab is hidden or the phone is locked.
 */
export const browserGeolocationProvider: LocationProvider = {
  id: "browser-geolocation",
  label: "Browser GPS",
  isSupported() {
    return typeof navigator !== "undefined" && "geolocation" in navigator;
  },
  async queryPermission(): Promise<LocationPermission> {
    if (typeof navigator === "undefined" || !navigator.permissions?.query) return "unknown";
    try {
      const status = await navigator.permissions.query({ name: "geolocation" });
      return status.state;
    } catch {
      // Safari and some embedded browsers reject the geolocation permission name.
      return "unknown";
    }
  },
  watch(handlers: LocationWatchHandlers, options: LocationWatchOptions) {
    if (!this.isSupported()) {
      handlers.onError(
        new LocationProviderError("unsupported", "This browser does not support location tracking."),
      );
      return () => {};
    }

    let active = true;
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        if (!active) return;
        const { coords, timestamp } = position;
        handlers.onFix({
          latitude: coords.latitude,
          longitude: coords.longitude,
          speedKph:
            typeof coords.speed === "number" && Number.isFinite(coords.speed)
              ? Math.max(0, coords.speed * 3.6)
              : null,
          headingDeg:
            typeof coords.heading === "number" && Number.isFinite(coords.heading)
              ? coords.heading
              : null,
          accuracyM: Number.isFinite(coords.accuracy) ? coords.accuracy : 0,
          timestamp: Number.isFinite(timestamp) ? timestamp : Date.now(),
        });
      },
      (error) => {
        if (active) handlers.onError(mapGeolocationError(error));
      },
      {
        enableHighAccuracy: true,
        maximumAge: Math.min(options.intervalMs, 5_000),
        timeout: Math.max(10_000, options.intervalMs * 2),
      },
    );

    return () => {
      active = false;
      navigator.geolocation.clearWatch(watchId);
    };
  },
};
