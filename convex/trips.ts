import { v } from "convex/values";

import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { requireAdmin, requireRole, requireViewer } from "./authz";
import { clearEtaEstimates, raiseNotification, requireTrip, requireVehicle, serviceDate } from "./lib";
import { tripDirectionValidator, tripStatusValidator } from "./validators";

async function assertTripAccess(
  ctx: Parameters<typeof requireViewer>[0],
  trip: Doc<"trips">,
) {
  const viewer = await requireViewer(ctx);
  if (viewer.role === "admin") return viewer;
  if (viewer.role === "driver") {
    if (trip.driverId !== viewer._id) throw new Error("This trip belongs to another driver");
    return viewer;
  }
  if (viewer.role === "student") {
    if (!viewer.assignedRouteId || trip.routeId !== viewer.assignedRouteId) {
      throw new Error("You can only view trips on your assigned route");
    }
    return viewer;
  }
  throw new Error("You do not have permission to view this trip");
}

/** Today's trips, scoped to the caller's role. */
export const today = query({
  args: {
    date: v.optional(v.string()),
    routeId: v.optional(v.id("routes")),
    driverId: v.optional(v.id("users")),
  },
  handler: async (ctx, args) => {
    const viewer = await requireViewer(ctx);
    const date = args.date ?? serviceDate();

    if (args.routeId) {
      if (viewer.role === "student" && viewer.assignedRouteId !== args.routeId) {
        throw new Error("You can only read trips on your assigned route");
      }
      if (viewer.role === "driver" && viewer.assignedRouteId !== args.routeId) {
        throw new Error("You can only read trips on your assigned route");
      }
      if (viewer.role === "admin" || viewer.assignedRouteId === args.routeId) {
        return await ctx.db
          .query("trips")
          .withIndex("by_route_date", (q) => q.eq("routeId", args.routeId!).eq("date", date))
          .collect();
      }
    }

    if (viewer.role === "admin") {
      if (args.driverId) {
        return await ctx.db
          .query("trips")
          .withIndex("by_driver_date", (q) => q.eq("driverId", args.driverId!).eq("date", date))
          .collect();
      }
      return await ctx.db
        .query("trips")
        .withIndex("by_date", (q) => q.eq("date", date))
        .collect();
    }

    if (viewer.role === "driver") {
      return await ctx.db
        .query("trips")
        .withIndex("by_driver_date", (q) => q.eq("driverId", viewer._id).eq("date", date))
        .collect();
    }

    if (!viewer.assignedRouteId) return [];
    return await ctx.db
      .query("trips")
      .withIndex("by_route_date", (q) =>
        q.eq("routeId", viewer.assignedRouteId!).eq("date", date),
      )
      .collect();
  },
});

/** Running trips visible to the transport office or the assigned driver. */
export const active = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await requireViewer(ctx);
    const boarding = await ctx.db
      .query("trips")
      .withIndex("by_status", (q) => q.eq("status", "boarding"))
      .collect();
    const moving = await ctx.db
      .query("trips")
      .withIndex("by_status", (q) => q.eq("status", "in_transit"))
      .collect();
    const trips = [...moving, ...boarding];

    if (viewer.role === "admin") return trips;
    if (viewer.role === "driver") return trips.filter((trip) => trip.driverId === viewer._id);
    return trips.filter((trip) => trip.routeId === viewer.assignedRouteId);
  },
});

export const history = query({
  args: { routeId: v.optional(v.id("routes")), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const viewer = await requireViewer(ctx);
    if (args.routeId) {
      if (viewer.role !== "admin" && viewer.assignedRouteId !== args.routeId) {
        throw new Error("You can only read trips on your assigned route");
      }
    }

    const completed = await ctx.db
      .query("trips")
      .withIndex("by_status", (q) => q.eq("status", "completed"))
      .order("desc")
      .take(Math.min(args.limit ?? 60, 200));

    if (viewer.role === "admin") {
      return args.routeId ? completed.filter((trip) => trip.routeId === args.routeId) : completed;
    }
    if (viewer.role === "driver") {
      return completed.filter((trip) => trip.driverId === viewer._id);
    }
    return completed.filter((trip) => trip.routeId === viewer.assignedRouteId);
  },
});

export const get = query({
  args: { tripId: v.id("trips") },
  handler: async (ctx, args) => {
    const trip = await requireTrip(ctx.db, args.tripId);
    await assertTripAccess(ctx, trip);
    return trip;
  },
});

/** Admin-only scheduling. */
export const create = mutation({
  args: {
    vehicleId: v.id("vehicles"),
    driverId: v.id("users"),
    routeId: v.optional(v.id("routes")),
    date: v.optional(v.string()),
    direction: tripDirectionValidator,
    status: v.optional(tripStatusValidator),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const vehicle = await requireVehicle(ctx.db, args.vehicleId);
    const driver = await ctx.db.get(args.driverId);
    if (!driver || driver.role !== "driver") throw new Error("Assigned user is not a driver");
    if (vehicle.driverId && vehicle.driverId !== args.driverId) {
      throw new Error("This bus is assigned to another driver");
    }
    if (args.routeId && vehicle.routeId && args.routeId !== vehicle.routeId) {
      throw new Error("This bus is assigned to another route");
    }

    const date = args.date ?? serviceDate();
    const existing = await ctx.db
      .query("trips")
      .withIndex("by_vehicle_date", (q) => q.eq("vehicleId", args.vehicleId).eq("date", date))
      .collect();
    if (existing.some((trip) => trip.direction === args.direction)) {
      throw new Error(`A ${args.direction} trip already exists for this vehicle on ${date}`);
    }
    const driverTrips = await ctx.db
      .query("trips")
      .withIndex("by_driver_date", (q) => q.eq("driverId", args.driverId).eq("date", date))
      .collect();
    if (driverTrips.some((trip) => trip.direction === args.direction)) {
      throw new Error(
        `This driver already has a ${args.direction} trip on ${date}`,
      );
    }

    return await ctx.db.insert("trips", {
      vehicleId: args.vehicleId,
      driverId: args.driverId,
      routeId: args.routeId ?? vehicle.routeId,
      startTime: null,
      endTime: null,
      status: args.status ?? "scheduled",
      lastLocationUpdate: null,
      date,
      direction: args.direction,
      delayMin: 0,
      studentsOnBoard: 0,
      capacity: vehicle.capacity ?? 0,
      progressPct: 0,
    });
  },
});

/** Only the assigned driver can start their trip. */
export const start = mutation({
  args: { tripId: v.id("trips") },
  handler: async (ctx, args) => {
    const driver = await requireRole(ctx, ["driver"]);
    const trip = await requireTrip(ctx.db, args.tripId);
    if (trip.driverId !== driver._id) throw new Error("This trip is assigned to another driver");
    if (driver.assignedVehicleId !== trip.vehicleId) {
      throw new Error("This trip does not use your assigned vehicle");
    }
    const vehicle = await requireVehicle(ctx.db, trip.vehicleId);
    if (vehicle.status === "inactive") throw new Error("This vehicle is out of service");
    if (vehicle.status === "maintenance") {
      throw new Error("This vehicle is under maintenance and cannot start a trip");
    }
    if (vehicle.driverId && vehicle.driverId !== driver._id) {
      throw new Error("This vehicle is assigned to another driver");
    }
    if (trip.status === "in_transit" || trip.status === "boarding") {
      throw new Error("This trip is already running");
    }
    if (trip.status === "completed") throw new Error("This trip has already ended");
    if (trip.status === "cancelled") throw new Error("This trip was cancelled");

    const sameVehicleTrips = await ctx.db
      .query("trips")
      .withIndex("by_vehicle_date", (q) =>
        q.eq("vehicleId", trip.vehicleId).eq("date", trip.date),
      )
      .collect();
    if (
      sameVehicleTrips.some(
        (candidate) =>
          candidate._id !== trip._id &&
          (candidate.status === "in_transit" || candidate.status === "boarding"),
      )
    ) {
      throw new Error("This bus already has a running trip");
    }
    if (vehicle.routeId && trip.routeId && vehicle.routeId !== trip.routeId) {
      throw new Error("This trip does not belong to the bus's assigned route");
    }
    const tripRoute = trip.routeId ? await ctx.db.get(trip.routeId) : null;
    if (tripRoute && tripRoute.status !== "active") {
      throw new Error("This route is inactive");
    }

    const now = Date.now();
    await ctx.db.patch(args.tripId, {
      status: "in_transit",
      startTime: trip.startTime ?? now,
      lastLocationUpdate: now,
      progressPct: Math.max(trip.progressPct ?? 0, 4),
    });

    await clearEtaEstimates(ctx.db, trip.vehicleId);
    const route = trip.routeId ? await ctx.db.get(trip.routeId) : null;
    if (trip.routeId) {
      const students = await ctx.db
        .query("users")
        .withIndex("by_route", (q) => q.eq("assignedRouteId", trip.routeId!))
        .collect();
      for (const student of students) {
        if (student.role !== "student") continue;
        await raiseNotification(ctx, {
          userId: student._id,
          title: "Trip started",
          message: `Your bus on ${route?.routeCode ?? "your route"} has started and is sharing its position.`,
          type: "trip",
          tripId: args.tripId,
          routeId: trip.routeId,
          category: "tripStarted",
          dedupeKey: `start:${args.tripId}:${student._id}`,
        });
      }
    }

    return { tripId: args.tripId, startTime: trip.startTime ?? now };
  },
});

/**
 * Driver-initiated start.
 *
 * Validates the caller's assigned vehicle and route, then activates today's
 * trip for that direction. If the transport office did not schedule one, the
 * active trip document is created here. Idempotent for a running trip.
 */
export const startMine = mutation({
  args: { direction: v.optional(tripDirectionValidator) },
  handler: async (ctx, args) => {
    const driver = await requireRole(ctx, ["driver"]);
    if (!driver.assignedVehicleId) {
      throw new Error("No vehicle is assigned to your account");
    }
    const vehicle = await requireVehicle(ctx.db, driver.assignedVehicleId);
    if (vehicle.status === "inactive") throw new Error("This vehicle is out of service");
    if (vehicle.status === "maintenance") {
      throw new Error("This vehicle is under maintenance and cannot start a trip");
    }
    if (vehicle.driverId && vehicle.driverId !== driver._id) {
      throw new Error("This vehicle is assigned to another driver");
    }

    const date = serviceDate();
    const direction =
      args.direction ?? (new Date().getHours() < 12 ? "morning" : "evening");
    if (driver.assignedRouteId && vehicle.routeId && driver.assignedRouteId !== vehicle.routeId) {
      throw new Error("Your assigned route does not match your assigned bus");
    }
    const routeId = driver.assignedRouteId ?? vehicle.routeId;

    const vehicleTrips = await ctx.db
      .query("trips")
      .withIndex("by_vehicle_date", (q) => q.eq("vehicleId", vehicle._id).eq("date", date))
      .collect();
    const driverTrips = await ctx.db
      .query("trips")
      .withIndex("by_driver_date", (q) => q.eq("driverId", driver._id).eq("date", date))
      .collect();
    const vehicleTrip = vehicleTrips.find((trip) => trip.direction === direction);
    const driverTrip = driverTrips.find((trip) => trip.direction === direction);

    if (vehicleTrip && vehicleTrip.driverId !== driver._id) {
      throw new Error(`The ${direction} trip for this bus is assigned to another driver`);
    }
    if (!vehicleTrip && driverTrip) {
      throw new Error(`Your ${direction} trip is scheduled for another bus`);
    }
    const existing = vehicleTrip ?? null;

    const now = Date.now();
    let tripId: Id<"trips">;

    if (existing) {
      if (existing.status === "in_transit" || existing.status === "boarding") {
        return { tripId: existing._id, startTime: existing.startTime ?? now, created: false };
      }
      if (existing.status === "completed") throw new Error("This trip has already ended");
      if (existing.status === "cancelled") throw new Error("This trip was cancelled");
      if (existing.vehicleId !== vehicle._id) {
        throw new Error("This trip uses a different vehicle");
      }
      await ctx.db.patch(existing._id, {
        status: "in_transit",
        startTime: existing.startTime ?? now,
        lastLocationUpdate: now,
        progressPct: Math.max(existing.progressPct ?? 0, 4),
      });
      tripId = existing._id;
    } else {
      tripId = await ctx.db.insert("trips", {
        vehicleId: vehicle._id,
        driverId: driver._id,
        routeId,
        startTime: now,
        endTime: null,
        status: "in_transit",
        lastLocationUpdate: now,
        date,
        direction,
        delayMin: 0,
        studentsOnBoard: 0,
        capacity: vehicle.capacity ?? 0,
        progressPct: 4,
      });
    }

    await clearEtaEstimates(ctx.db, vehicle._id);
    if (routeId) {
      const route = await ctx.db.get(routeId);
      const students = await ctx.db
        .query("users")
        .withIndex("by_route", (q) => q.eq("assignedRouteId", routeId))
        .collect();
      for (const student of students) {
        if (student.role !== "student") continue;
        await raiseNotification(ctx, {
          userId: student._id,
          title: "Trip started",
          message: `Your bus on ${route?.routeCode ?? "your route"} has started and is sharing its position.`,
          type: "trip",
          tripId,
          routeId,
          category: "tripStarted",
          dedupeKey: `start:${tripId}:${student._id}`,
        });
      }
    }

    return { tripId, startTime: existing?.startTime ?? now, created: !existing };
  },
});

/** Only the assigned driver can end their trip. */
export const end = mutation({
  args: { tripId: v.id("trips") },
  handler: async (ctx, args) => {
    const driver = await requireRole(ctx, ["driver"]);
    const trip = await requireTrip(ctx.db, args.tripId);
    if (trip.driverId !== driver._id) throw new Error("This trip is assigned to another driver");
    if (trip.status !== "in_transit" && trip.status !== "boarding") {
      throw new Error("Only a running trip can be ended");
    }

    const now = Date.now();
    await ctx.db.patch(args.tripId, {
      status: "completed",
      endTime: now,
      progressPct: 100,
      lastLocationUpdate: now,
    });

    const location = await ctx.db
      .query("liveLocations")
      .withIndex("by_vehicle", (q) => q.eq("vehicleId", trip.vehicleId))
      .unique();
    if (location) await ctx.db.delete(location._id);
    await clearEtaEstimates(ctx.db, trip.vehicleId);

    if (trip.routeId) {
      const students = await ctx.db
        .query("users")
        .withIndex("by_route", (q) => q.eq("assignedRouteId", trip.routeId!))
        .collect();
      for (const student of students) {
        if (student.role !== "student") continue;
        await raiseNotification(ctx, {
          userId: student._id,
          title: "Trip completed",
          message: "The bus has finished its route. Live tracking is now paused.",
          type: "trip",
          tripId: args.tripId,
          routeId: trip.routeId,
          category: "general",
          dedupeKey: `end:${args.tripId}:${student._id}`,
        });
      }
    }

    return { tripId: args.tripId, endTime: now };
  },
});

export const reportProgress = mutation({
  args: {
    tripId: v.id("trips"),
    studentsOnBoard: v.optional(v.number()),
    delayMin: v.optional(v.number()),
    progressPct: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const driver = await requireRole(ctx, ["driver"]);
    const trip = await requireTrip(ctx.db, args.tripId);
    if (trip.driverId !== driver._id) throw new Error("This trip is assigned to another driver");
    if (trip.status === "completed" || trip.status === "cancelled") {
      throw new Error("This trip is closed");
    }

    const patch: Partial<Doc<"trips">> = {};
    if (args.studentsOnBoard !== undefined) {
      if (args.studentsOnBoard < 0) throw new Error("Students on board cannot be negative");
      patch.studentsOnBoard = args.studentsOnBoard;
    }
    if (args.delayMin !== undefined) {
      if (args.delayMin < 0) throw new Error("Delay cannot be negative");
      patch.delayMin = args.delayMin;
    }
    if (args.progressPct !== undefined) {
      patch.progressPct = Math.min(100, Math.max(0, args.progressPct));
    }
    await ctx.db.patch(args.tripId, patch);
    return args.tripId;
  },
});

/** Admins may cancel any trip; a driver may cancel their own. */
export const cancel = mutation({
  args: { tripId: v.id("trips"), reason: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const viewer = await requireViewer(ctx);
    const trip = await requireTrip(ctx.db, args.tripId);
    if (viewer.role !== "admin" && trip.driverId !== viewer._id) {
      throw new Error("You do not have permission to cancel this trip");
    }
    if (trip.status === "completed") throw new Error("This trip is already completed");
    if (trip.status === "cancelled") throw new Error("This trip is already cancelled");

    await ctx.db.patch(args.tripId, {
      status: "cancelled",
      endTime: trip.endTime ?? Date.now(),
    });

    // A cancelled trip must not keep sharing a live position.
    const location = await ctx.db
      .query("liveLocations")
      .withIndex("by_vehicle", (q) => q.eq("vehicleId", trip.vehicleId))
      .unique();
    if (location) await ctx.db.delete(location._id);
    await clearEtaEstimates(ctx.db, trip.vehicleId);

    if (trip.routeId) {
      const students = await ctx.db
        .query("users")
        .withIndex("by_route", (q) => q.eq("assignedRouteId", trip.routeId!))
        .collect();
      for (const student of students) {
        if (student.role !== "student") continue;
        await raiseNotification(ctx, {
          userId: student._id,
          title: "Trip cancelled",
          message: args.reason ?? "Today's trip was cancelled. Contact the transport desk.",
          type: "route",
          tripId: args.tripId,
          routeId: trip.routeId,
        });
      }
    }

    return true;
  },
});
