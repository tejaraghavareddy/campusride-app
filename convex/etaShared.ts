import type { Id } from "./_generated/dataModel";
import type { DatabaseReader } from "./_generated/server";

/** GPS older than this is not a live origin for an ETA. */
export const GPS_FRESH_MS = 45_000;
/** A cached Routes API estimate is treated as stale after two minutes. */
export const ETA_FRESH_MS = 120_000;
/** Recompute only after the bus moved this far from the estimate's origin. */
export const ETA_MOVEMENT_THRESHOLD_M = 200;

export type EtaStatus =
  | "ok"
  | "stale"
  | "stale_gps"
  | "not_running"
  | "no_location"
  | "no_pickup"
  | "unavailable";

export interface PickupEta {
  status: EtaStatus;
  /** Rounded up travel time, or null when there is no usable estimate. */
  minutes: number | null;
  distanceMeters: number | null;
  computedAt: number | null;
  expiresAt: number | null;
  gpsAgeMs: number | null;
}

const empty = (status: EtaStatus, extra: Partial<PickupEta> = {}): PickupEta => ({
  status,
  minutes: null,
  distanceMeters: null,
  computedAt: null,
  expiresAt: null,
  gpsAgeMs: null,
  ...extra,
});

/**
 * Reads the cached Routes API estimate for a student's pickup stop and decides
 * whether it can be presented as current. This never invents a duration: with
 * no cached estimate, no fresh GPS, or an inactive trip the minutes are null
 * and the status explains why.
 */
export async function readPickupEta(
  ctx: { db: DatabaseReader },
  args: {
    vehicleId?: Id<"vehicles"> | null;
    stopId?: string | null;
    liveUpdatedAt?: number | null;
    tripStatus?: string | null;
    now: number;
  },
): Promise<PickupEta> {
  if (!args.stopId) return empty("no_pickup");
  if (args.tripStatus && args.tripStatus !== "in_transit" && args.tripStatus !== "boarding") {
    return empty("not_running");
  }
  if (!args.vehicleId) return empty("unavailable");
  if (!args.liveUpdatedAt) return empty("no_location");

  const gpsAgeMs = Math.max(0, args.now - args.liveUpdatedAt);

  const estimate = await ctx.db
    .query("etaEstimates")
    .withIndex("by_vehicle_stop", (q) =>
      q.eq("vehicleId", args.vehicleId!).eq("stopId", args.stopId!),
    )
    .unique();

  if (!estimate) return empty("unavailable", { gpsAgeMs });

  const minutes = Math.max(1, Math.ceil(estimate.durationSeconds / 60));
  const age = args.now - estimate.computedAt;

  return {
    status:
      gpsAgeMs > GPS_FRESH_MS ? "stale_gps" : age > ETA_FRESH_MS ? "stale" : "ok",
    minutes,
    distanceMeters: estimate.distanceMeters,
    computedAt: estimate.computedAt,
    expiresAt: estimate.expiresAt,
    gpsAgeMs,
  };
}
