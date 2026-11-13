/**
 * Pure helpers for the student live-tracking screen.
 *
 * Kept free of React and Google Maps so the staleness and animation rules can
 * be unit tested, and so the UI never presents an old fix as a live one.
 */

/** Three reporting intervals (15 s default) without an update means stale. */
export const STALE_AFTER_MS = 45_000;

/** Marker animation duration when a new fix arrives. */
export const MARKER_ANIMATION_MS = 900;

export function isLocationStale(updatedAt: number | null | undefined, now: number) {
  if (!updatedAt) return true;
  return now - updatedAt > STALE_AFTER_MS;
}

/** "just now", "12s ago", "3 min ago", "1 hr ago". */
export function formatLocationAge(ageMs: number) {
  if (!Number.isFinite(ageMs) || ageMs < 0) return "just now";
  const seconds = Math.round(ageMs / 1000);
  if (seconds < 5) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  return `${Math.round(hours / 24)} days ago`;
}

/** Epoch ms -> local wall clock, e.g. "17:42:08". */
export function formatUpdateClock(timestamp: number) {
  return new Date(timestamp).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

export interface LatLng {
  lat: number;
  lng: number;
}

/** Cubic ease-out used for between-fix marker movement. */
export function easeOutCubic(t: number) {
  const clamped = Math.min(1, Math.max(0, t));
  return 1 - (1 - clamped) ** 3;
}

/** Linear interpolation between two coordinates at progress `t` (0–1). */
export function interpolatePosition(from: LatLng, to: LatLng, t: number): LatLng {
  const progress = Math.min(1, Math.max(0, t));
  return {
    lat: from.lat + (to.lat - from.lat) * progress,
    lng: from.lng + (to.lng - from.lng) * progress,
  };
}

export type TrackingFreshness = "live" | "stale" | "unavailable" | "not-running";

/**
 * Single source of truth for the "is this bus actually moving live?" label.
 * A position from a finished trip is never presented as live.
 */
export function resolveTrackingFreshness({
  updatedAt,
  now,
  tripStatus,
}: {
  updatedAt: number | null | undefined;
  now: number;
  tripStatus?: "scheduled" | "boarding" | "in_transit" | "completed" | "cancelled" | null;
}): TrackingFreshness {
  if (!updatedAt) return "unavailable";
  if (tripStatus === "completed" || tripStatus === "cancelled") return "not-running";
  if (tripStatus === "scheduled") return "not-running";
  return isLocationStale(updatedAt, now) ? "stale" : "live";
}
