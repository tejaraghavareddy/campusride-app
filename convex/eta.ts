import { v } from "convex/values";

import type { Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, internalQuery, query } from "./_generated/server";
import { requireRole } from "./authz";
import { GPS_FRESH_MS, readPickupEta } from "./etaShared";
import { distanceMeters, requireVehicle, serviceDate } from "./lib";

const ROUTES_ENDPOINT = "https://routes.googleapis.com/directions/v2:computeRoutes";
const CACHE_TTL_MS = 120_000;
const MOVEMENT_THRESHOLD_M = 200;
const MAX_STOPS_PER_REFRESH = 12;

function parseDurationSeconds(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number.parseFloat(value.replace(/s$/, ""));
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

/** Server-side read of what one Routes API refresh needs, if anything. */
export const refreshPlan = internalQuery({
  args: { vehicleId: v.id("vehicles") },
  handler: async (ctx, args) => {
    const vehicle = await requireVehicle(ctx.db, args.vehicleId);
    const date = serviceDate();

    const trips = await ctx.db
      .query("trips")
      .withIndex("by_vehicle_date", (q) => q.eq("vehicleId", args.vehicleId).eq("date", date))
      .collect();
    const trip = trips.find(
      (candidate) =>
        candidate.status === "in_transit" || candidate.status === "boarding",
    );
    if (!trip) return null;
    if (vehicle.status !== "active") return null;

    const live = await ctx.db
      .query("liveLocations")
      .withIndex("by_vehicle", (q) => q.eq("vehicleId", args.vehicleId))
      .unique();
    const now = Date.now();
    if (!live || now - live.updatedAt > GPS_FRESH_MS) return null;

    const routeId = trip.routeId ?? vehicle.routeId;
    if (!routeId) return null;
    const route = await ctx.db.get(routeId);
    if (!route) return null;

    const students = await ctx.db
      .query("users")
      .withIndex("by_route", (q) => q.eq("assignedRouteId", routeId))
      .collect();
    const waitingStopIds = new Set(
      students
        .filter(
          (student) =>
            student.role === "student" &&
            student.status !== "inactive" &&
            student.pickupStopId,
        )
        .map((student) => student.pickupStopId!),
    );
    if (waitingStopIds.size === 0) return null;

    const cached = await ctx.db
      .query("etaEstimates")
      .withIndex("by_vehicle", (q) => q.eq("vehicleId", args.vehicleId))
      .collect();
    const cacheByStop = new Map(cached.map((estimate) => [estimate.stopId, estimate]));

    const stops = route.pickupStops
      .filter((stop) => waitingStopIds.has(stop.stopId))
      .slice(0, MAX_STOPS_PER_REFRESH)
      .filter((stop) => {
        const estimate = cacheByStop.get(stop.stopId);
        if (!estimate) return true;
        if (estimate.expiresAt <= now) return true;
        if (now - estimate.computedAt > CACHE_TTL_MS) return true;
        return (
          distanceMeters(
            { latitude: estimate.originLatitude, longitude: estimate.originLongitude },
            { latitude: live.latitude, longitude: live.longitude },
          ) >= MOVEMENT_THRESHOLD_M
        );
      })
      .map((stop) => ({
        stopId: stop.stopId,
        name: stop.name,
        latitude: stop.latitude,
        longitude: stop.longitude,
      }));

    if (stops.length === 0) return null;

    return {
      vehicleId: args.vehicleId,
      routeId,
      tripId: trip._id,
      origin: { latitude: live.latitude, longitude: live.longitude },
      liveUpdatedAt: live.updatedAt,
      now,
      stops,
    };
  },
});

/**
 * Fetches traffic-aware driving durations from the Google Routes API.
 *
 * The API key is a Convex environment variable (`GOOGLE_ROUTES_API_KEY`) and
 * never reaches the client. Failures leave the previous cached estimate in
 * place; the query marks an ageing cache as stale instead of guessing.
 */
export const refreshForVehicle = internalAction({
  args: { vehicleId: v.id("vehicles") },
  handler: async (ctx, args) => {
    const apiKey = process.env.GOOGLE_ROUTES_API_KEY;
    if (!apiKey) return { updated: 0, reason: "not_configured" as const };

    const plan = await ctx.runQuery(internal.eta.refreshPlan, { vehicleId: args.vehicleId });
    if (!plan) return { updated: 0, reason: "nothing_to_refresh" as const };

    let updated = 0;
    let failed = 0;

    for (const stop of plan.stops) {
      try {
        const response = await fetch(ROUTES_ENDPOINT, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": apiKey,
            "X-Goog-FieldMask": "routes.duration,routes.distanceMeters",
          },
          body: JSON.stringify({
            origin: {
              location: {
                latLng: {
                  latitude: plan.origin.latitude,
                  longitude: plan.origin.longitude,
                },
              },
            },
            destination: {
              location: {
                latLng: { latitude: stop.latitude, longitude: stop.longitude },
              },
            },
            travelMode: "DRIVING",
            routingPreference: "TRAFFIC_AWARE",
            computeAlternativeRoutes: false,
            languageCode: "en-IN",
            units: "METRIC",
          }),
          signal:
            typeof AbortSignal !== "undefined" && "timeout" in AbortSignal
              ? AbortSignal.timeout(8_000)
              : undefined,
        });

        if (!response.ok) {
          failed += 1;
          continue;
        }

        const payload = (await response.json()) as {
          routes?: Array<{ duration?: unknown; distanceMeters?: number }>;
        };
        const route = payload.routes?.[0];
        const durationSeconds = parseDurationSeconds(route?.duration);
        if (!route || durationSeconds === null) {
          failed += 1;
          continue;
        }

        const now = Date.now();
        await ctx.runMutation(internal.eta.saveEstimate, {
          vehicleId: plan.vehicleId,
          routeId: plan.routeId,
          tripId: plan.tripId,
          stopId: stop.stopId,
          originLatitude: plan.origin.latitude,
          originLongitude: plan.origin.longitude,
          destinationLatitude: stop.latitude,
          destinationLongitude: stop.longitude,
          distanceMeters: Math.round(route.distanceMeters ?? 0),
          durationSeconds: Math.round(durationSeconds),
          computedAt: now,
          expiresAt: now + CACHE_TTL_MS,
        });
        updated += 1;
      } catch {
        failed += 1;
      }
    }

    return { updated, failed, reason: "done" as const };
  },
});

export const saveEstimate = internalMutation({
  args: {
    vehicleId: v.id("vehicles"),
    routeId: v.id("routes"),
    tripId: v.id("trips"),
    stopId: v.string(),
    originLatitude: v.number(),
    originLongitude: v.number(),
    destinationLatitude: v.number(),
    destinationLongitude: v.number(),
    distanceMeters: v.number(),
    durationSeconds: v.number(),
    computedAt: v.number(),
    expiresAt: v.number(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("etaEstimates")
      .withIndex("by_vehicle_stop", (q) =>
        q.eq("vehicleId", args.vehicleId).eq("stopId", args.stopId),
      )
      .unique();

    const payload = { ...args };
    if (existing) {
      await ctx.db.patch(existing._id, payload);
      return existing._id;
    }
    return await ctx.db.insert("etaEstimates", payload);
  },
});

/** ETA for the signed-in student's own pickup stop. */
export const forMyPickup = query({
  args: {},
  handler: async (ctx) => {
    const student = await requireRole(ctx, ["student"]);
    if (!student.assignedRouteId) {
      return { eta: await readPickupEta(ctx, { now: Date.now() }) , pickupStopName: null };
    }
    const route = await ctx.db.get(student.assignedRouteId);
    if (!route) return { eta: await readPickupEta(ctx, { now: Date.now() }), pickupStopName: null };

    const vehicleId = student.assignedVehicleId ?? route.assignedVehicleId;
    const vehicle = vehicleId ? await ctx.db.get(vehicleId) : null;
    const pickupStopId = student.pickupStopId ?? route.pickupStops[0]?.stopId;
    const live = vehicle
      ? await ctx.db
          .query("liveLocations")
          .withIndex("by_vehicle", (q) => q.eq("vehicleId", vehicle._id))
          .unique()
      : null;

    const trips = await ctx.db
      .query("trips")
      .withIndex("by_route_date", (q) =>
        q.eq("routeId", route._id).eq("date", serviceDate()),
      )
      .collect();
    const trip =
      trips.find((candidate) => candidate.status === "in_transit" || candidate.status === "boarding") ??
      null;

    const eta = await readPickupEta(ctx, {
      vehicleId: vehicle?._id ?? null,
      stopId: pickupStopId ?? null,
      liveUpdatedAt: live?.updatedAt ?? null,
      tripStatus: trip?.status ?? null,
      now: Date.now(),
    });

    return {
      eta,
      pickupStopName:
        route.pickupStops.find((stop) => stop.stopId === pickupStopId)?.name ?? null,
      routeCode: route.routeCode ?? null,
    };
  },
});
