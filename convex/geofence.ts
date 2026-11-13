import type { Doc } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { distanceMeters, raiseNotification } from "./lib";

/** Alert radius around the student's pickup stop. */
export const APPROACH_RADIUS_M = 600;

/**
 * Server-side geofence check run on each accepted GPS ping.
 *
 * The bus is matched to students through the trip's route, never through client
 * input. One alert per student, trip and stop is enforced by a dedupe key, so a
 * bus lingering in the radius cannot spam notifications.
 */
export async function checkApproachNotifications(
  ctx: MutationCtx,
  args: { trip: Doc<"trips">; latitude: number; longitude: number },
) {
  if (!args.trip.routeId) return;
  if (args.trip.status !== "in_transit" && args.trip.status !== "boarding") return;

  const route = await ctx.db.get(args.trip.routeId);
  if (!route) return;

  const students = await ctx.db
    .query("users")
    .withIndex("by_route", (q) => q.eq("assignedRouteId", args.trip.routeId!))
    .collect();

  const waiting = students.filter(
    (student) =>
      student.role === "student" &&
      student.status !== "inactive" &&
      student.pickupStopId,
  );
  if (waiting.length === 0) return;

  const stopById = new Map(route.pickupStops.map((stop) => [stop.stopId, stop]));
  const busPoint = { latitude: args.latitude, longitude: args.longitude };

  for (const student of waiting) {
    const stop = stopById.get(student.pickupStopId!);
    if (!stop) continue;

    const metres = distanceMeters(busPoint, {
      latitude: stop.latitude,
      longitude: stop.longitude,
    });
    if (metres > APPROACH_RADIUS_M) continue;

    const rounded = Math.max(50, Math.round(metres / 50) * 50);
    await raiseNotification(ctx, {
      userId: student._id,
      title: `Bus approaching ${stop.name}`,
      message: `Your bus is about ${rounded} m from ${stop.name}. Please head to your pickup point.`,
      type: "trip",
      tripId: args.trip._id,
      routeId: route._id,
      category: "busApproaching",
      dedupeKey: `approach:${args.trip._id}:${stop.stopId}:${student._id}`,
    });
  }
}
