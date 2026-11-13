/**
 * Location tracking contracts.
 *
 * The UI and the Convex publisher depend only on these types. A native
 * Capacitor/Android provider can implement `LocationProvider` and register
 * itself on `window.CampusRideLocation` without touching the screens or the
 * backend.
 */

export interface LocationFix {
  latitude: number;
  longitude: number;
  /** Kilometres per hour, or null when the device does not report it. */
  speedKph: number | null;
  /** Degrees clockwise from north, or null when unavailable. */
  headingDeg: number | null;
  /** Horizontal accuracy in metres. */
  accuracyM: number;
  /** Device timestamp for the fix, in epoch milliseconds. */
  timestamp: number;
}

export type LocationErrorCode =
  | "unsupported"
  | "permission-denied"
  | "position-unavailable"
  | "timeout"
  | "provider-error";

export class LocationProviderError extends Error {
  readonly code: LocationErrorCode;

  constructor(code: LocationErrorCode, message: string) {
    super(message);
    this.name = "LocationProviderError";
    this.code = code;
  }
}

export interface LocationWatchOptions {
  /** Desired interval between fixes, in milliseconds. */
  intervalMs: number;
}

export interface LocationWatchHandlers {
  onFix: (fix: LocationFix) => void;
  onError: (error: LocationProviderError) => void;
}

export type LocationPermission = PermissionState | "unknown";

export interface LocationProvider {
  /** Stable id, e.g. `browser-geolocation` or `capacitor-native`. */
  readonly id: string;
  /** Human label for the driver UI. */
  readonly label: string;
  isSupported(): boolean;
  /** Reads permission without prompting, where the browser allows it. */
  queryPermission(): Promise<LocationPermission>;
  /**
   * Starts watching. Returns a function that stops the watch and releases the
   * device subscription. Calling the returned function twice must be safe.
   */
  watch(handlers: LocationWatchHandlers, options: LocationWatchOptions): () => void;
}
