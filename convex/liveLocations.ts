import { v } from "convex/values";

import type { Doc } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { assertDriverVehicle, requireAdmin, requireRole, requireViewer } from "./authz";
import { internal } from "./_generated/api";
import { checkApproachNotifications } from "./geofence";
import { distanceMeters, requireTrip, requireVehicle } from "./lib";

/** Minimum gap between accepted pings, so a chatty client cannot spam writes. */
const MIN_WRITE_GAP_MS = 2_000;

/** A student may read only their own bus; a driver only their own vehicle. */
export const latestForVehicle = query({
  args: { vehicleId: v.id("vehicles") },
  handler: async (ctx, args) => {
    const viewer = await requireViewer(ctx);
    if (viewer.role === "student" && viewer.assignedVehicleId !== args.vehicleId) {
      throw new Error("You can only read the location of your assigned bus");
    }
    if (viewer.role === "driver" && viewer.assignedVehicleId !== args.vehicleId) {
      throw new Error("You can only read the location of your assigned vehicle");
    }
    return await ctx.db
      .query("liveLocations")
      .withIndex("by_vehicle", (q) => q.eq("vehicleId", args.vehicleId))
      .unique();
  },
});

/** Fleet-wide positions for the transport office. */
export const listLatest = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return await ctx.db.query("liveLocations").order("desc").take(200);
  },
});

/**
 * Publishes a GPS ping from the driver app.
 *
 * Only the driver assigned to the vehicle may publish, the trip must belong to
 * that driver and vehicle, and the trip must be running. There is exactly one
 * document per vehicle: an existing row is patched, never duplicated.
 */
export const publish = mutation({
  args: {
    vehicleId: v.id("vehicles"),
    tripId: v.optional(v.id("trips")),
    latitude: v.number(),
    longitude: v.number(),
    speed: v.number(),
    heading: v.number(),
    accuracyM: v.optional(v.number()),
    nextStopId: v.optional(v.string()),
    etaMin: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const driver = await requireRole(ctx, ["driver"]);
    assertDriverVehicle(driver, args.vehicleId);
    await requireVehicle(ctx.db, args.vehicleId);

    if (args.latitude < -90 || args.latitude > 90) throw new Error("Invalid latitude");
    if (args.longitude < -180 || args.longitude > 180) throw new Error("Invalid longitude");
    if (args.speed < 0 || args.speed > 140) throw new Error("Invalid speed");
    if (args.heading < 0 || args.heading > 360) throw new Error("Invalid heading");
    if (args.accuracyM !== undefined && (args.accuracyM < 0 || args.accuracyM > 5_000)) {
      throw new Error("Invalid accuracy");
    }
    if (args.etaMin !== undefined && (args.etaMin < 0 || args.etaMin > 240)) {
      throw new Error("Invalid ETA");
    }

    const now = Date.now();
    let tripId = args.tripId;
    let trip: Doc<"trips"> | null = null;

    if (tripId) {
      trip = await requireTrip(ctx.db, tripId);
      if (trip.driverId !== driver._id) throw new Error("This trip is assigned to another driver");
      if (trip.vehicleId !== args.vehicleId) {
        throw new Error("This trip does not use the given vehicle");
      }
    } else {
      const trips = await ctx.db
        .query("trips")
        .withIndex("by_vehicle_date", (q) => q.eq("vehicleId", args.vehicleId))
        .collect();
      trip =
        trips.find(
          (candidate) =>
            candidate.driverId === driver._id &&
            (candidate.status === "in_transit" || candidate.status === "boarding"),
        ) ?? null;
      if (!trip) throw new Error("Start a trip before sharing the bus location");
      tripId = trip._id;
    }

    // Refuse to publish for a completed, cancelled or not-yet-started trip.
    if (trip.status !== "in_transit" && trip.status !== "boarding") {
      throw new Error("Location updates are only accepted for a running trip");
    }

    // A next stop must belong to this trip's route.
    if (args.nextStopId) {
      const route = trip.routeId ? await ctx.db.get(trip.routeId) : null;
      if (!route || !route.pickupStops.some((stop) => stop.stopId === args.nextStopId)) {
        throw new Error("Unknown next stop for this trip");
      }
    }

    const existing = await ctx.db
      .query("liveLocations")
      .withIndex("by_vehicle", (q) => q.eq("vehicleId", args.vehicleId))
      .unique();

    // Throttle: keep one latest document and skip redundant writes.
    if (existing && now - existing.updatedAt < MIN_WRITE_GAP_MS) {
      return existing._id;
    }

    await ctx.db.patch(trip._id, { lastLocationUpdate: now });

    const payload = {
      vehicleId: args.vehicleId,
      tripId,
      latitude: args.latitude,
      longitude: args.longitude,
      speed: args.speed,
      heading: args.heading,
      accuracyM: args.accuracyM,
      nextStopId: args.nextStopId,
      etaMin: args.etaMin,
      updatedAt: now,
    };

    const locationId = existing
      ? await ctx.db.patch(existing._id, payload).then(() => existing._id)
      : await ctx.db.insert("liveLocations", payload);

    // Geofence and ETA work happens on the server from the validated trip and
    // the freshly stored ping, never from client-supplied stop ids.
    await checkApproachNotifications(ctx, {
      trip,
      latitude: args.latitude,
      longitude: args.longitude,
    });
    await maybeScheduleEtaRefresh(ctx, {
      vehicleId: args.vehicleId,
      latitude: args.latitude,
      longitude: args.longitude,
      now,
    });

    return locationId;
  },
});

/** Stops sharing for a vehicle; driver or admin only. */
export const clear = mutation({
  args: { vehicleId: v.id("vehicles") },
  handler: async (ctx, args) => {
    const viewer = await requireViewer(ctx);
    if (viewer.role !== "admin") {
      if (viewer.role !== "driver") throw new Error("Not allowed");
      assertDriverVehicle(viewer, args.vehicleId);
    }
    const existing = await ctx.db
      .query("liveLocations")
      .withIndex("by_vehicle", (q) => q.eq("vehicleId", args.vehicleId))
      .unique();
    if (existing) await ctx.db.delete(existing._id);
    return true;
  },
});

/** Minimum movement before traffic-aware ETAs are recomputed. */
const ETA_CACHE_TTL_MS = 120_000;
const ETA_MOVEMENT_THRESHOLD_M = 200;

/**
 * Schedules a Routes API refresh only when it is useful: no cached estimate,
 * an expired one, or a bus that has moved at least 200 m since the estimate was
 * taken. Without a server-side key nothing is scheduled and the student UI
 * reports ETA as unavailable.
 */
async function maybeScheduleEtaRefresh(
  ctx: Parameters<typeof checkApproachNotifications>[0],
  args: { vehicleId: Doc<"vehicles">["_id"]; latitude: number; longitude: number; now: number },
) {
  if (!process.env.GOOGLE_ROUTES_API_KEY) return false;

  const cached = await ctx.db
    .query("etaEstimates")
    .withIndex("by_vehicle", (q) => q.eq("vehicleId", args.vehicleId))
    .collect();

  const needsRefresh =
    cached.length === 0 ||
    cached.some(
      (estimate) =>
        estimate.expiresAt <= args.now ||
        args.now - estimate.computedAt > ETA_CACHE_TTL_MS ||
        distanceMeters(
          { latitude: estimate.originLatitude, longitude: estimate.originLongitude },
          { latitude: args.latitude, longitude: args.longitude },
        ) >= ETA_MOVEMENT_THRESHOLD_M,
    );

  if (!needsRefresh) return false;
  await ctx.scheduler.runAfter(0, internal.eta.refreshForVehicle, {
    vehicleId: args.vehicleId,
  });
  return true;
}
