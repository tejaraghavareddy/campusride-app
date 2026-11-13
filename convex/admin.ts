import { v } from "convex/values";

import type { Doc, Id } from "./_generated/dataModel";
import type { DatabaseWriter } from "./_generated/server";
import { mutation, query } from "./_generated/server";
import { requireAdmin } from "./authz";
import { requireUser, requireVehicle } from "./lib";
import { memberStatusValidator } from "./validators";

/**
 * Admin-only assignment operations.
 *
 * Every student, driver, vehicle and route relationship is written here so the
 * reciprocal links cannot drift: assigning a student moves the route's bus,
 * assigning a driver clears their previous vehicle, and assigning a vehicle
 * checks that neither the route nor the driver is already committed elsewhere.
 * The UI may only propose values; these handlers decide what is consistent.
 */

async function busForRoute(db: Parameters<typeof requireVehicle>[0], route: Doc<"routes">) {
  return route.assignedVehicleId ? await db.get(route.assignedVehicleId) : null;
}

/** Keeps the per-stop boarding counts aligned with the assigned students. */
async function shiftStopCount(
  db: DatabaseWriter,
  routeId: Id<"routes">,
  stopId: string | undefined,
  delta: number,
) {
  if (!stopId) return;
  const route = await db.get(routeId);
  if (!route) return;
  const stops = route.pickupStops.map((stop) =>
    stop.stopId === stopId
      ? { ...stop, studentsCount: Math.max(0, stop.studentsCount + delta) }
      : stop,
  );
  await db.patch(routeId, { pickupStops: stops });
}

export const assignStudent = mutation({
  args: {
    userId: v.id("users"),
    routeId: v.union(v.id("routes"), v.null()),
    stopId: v.union(v.string(), v.null()),
    vehicleId: v.union(v.id("vehicles"), v.null()),
    status: v.optional(memberStatusValidator),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const student = await requireUser(ctx.db, args.userId);
    if (student.role !== "student") throw new Error("That account is not a student");

    if (!args.routeId) {
      if (student.assignedRouteId) {
        await shiftStopCount(ctx.db, student.assignedRouteId, student.pickupStopId, -1);
      }
      await ctx.db.patch(args.userId, {
        assignedRouteId: undefined,
        pickupStopId: undefined,
        assignedVehicleId: undefined,
        status: args.status ?? student.status ?? "active",
      });
      return args.userId;
    }

    const route = await ctx.db.get(args.routeId);
    if (!route) throw new Error("Route not found");

    if (args.stopId && !route.pickupStops.some((stop) => stop.stopId === args.stopId)) {
      throw new Error("That pickup stop does not belong to the selected route");
    }

    let vehicle = args.vehicleId ? await requireVehicle(ctx.db, args.vehicleId) : null;
    if (vehicle) {
      if (vehicle.routeId && vehicle.routeId !== route._id) {
        throw new Error(`Bus ${vehicle.registrationNumber} already serves another route`);
      }
      if (route.assignedVehicleId && route.assignedVehicleId !== vehicle._id) {
        throw new Error("This route already uses a different bus");
      }
      if (!route.assignedVehicleId) {
        await ctx.db.patch(route._id, { assignedVehicleId: vehicle._id });
        await ctx.db.patch(vehicle._id, { routeId: route._id });
        vehicle = (await ctx.db.get(vehicle._id))!;
      }
    } else {
      vehicle = await busForRoute(ctx.db, route);
    }

    const activeStudents = await ctx.db
      .query("users")
      .withIndex("by_route", (q) => q.eq("assignedRouteId", route._id))
      .collect();
    const activeCount = activeStudents.filter(
      (user) => user.role === "student" && user.status !== "inactive" && user._id !== args.userId,
    ).length;
    const nextStatus = args.status ?? student.status ?? "active";
    if (nextStatus !== "inactive" && vehicle?.capacity && activeCount + 1 > vehicle.capacity) {
      throw new Error(
        `Route is full: ${vehicle.registrationNumber} has ${vehicle.capacity} seats and ${activeCount} active students`,
      );
    }

    // Move the boarding count when the stop or route changes.
    if (student.assignedRouteId !== route._id && student.assignedRouteId) {
      await shiftStopCount(ctx.db, student.assignedRouteId, student.pickupStopId, -1);
    } else if (student.pickupStopId && student.pickupStopId !== args.stopId) {
      await shiftStopCount(ctx.db, route._id, student.pickupStopId, -1);
    }
    if (args.stopId && student.pickupStopId !== args.stopId) {
      await shiftStopCount(ctx.db, route._id, args.stopId, 1);
    }

    await ctx.db.patch(args.userId, {
      assignedRouteId: route._id,
      pickupStopId: args.stopId ?? undefined,
      assignedVehicleId: vehicle?._id,
      status: nextStatus,
    });

    return args.userId;
  },
});

export const assignDriver = mutation({
  args: {
    userId: v.id("users"),
    vehicleId: v.union(v.id("vehicles"), v.null()),
    routeId: v.union(v.id("routes"), v.null()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const driver = await requireUser(ctx.db, args.userId);
    if (driver.role !== "driver") throw new Error("That account is not a driver");

    const currentVehicle = await ctx.db
      .query("vehicles")
      .withIndex("by_driver", (q) => q.eq("driverId", args.userId))
      .unique();

    if (!args.vehicleId) {
      if (currentVehicle) await ctx.db.patch(currentVehicle._id, { driverId: undefined });
      await ctx.db.patch(args.userId, {
        assignedVehicleId: undefined,
        assignedRouteId: undefined,
      });
      return args.userId;
    }

    const vehicle = await requireVehicle(ctx.db, args.vehicleId);
    if (vehicle.driverId && vehicle.driverId !== args.userId) {
      throw new Error(`Bus ${vehicle.registrationNumber} already has a driver`);
    }
    if (args.routeId) {
      const route = await ctx.db.get(args.routeId);
      if (!route) throw new Error("Route not found");
      if (vehicle.routeId && vehicle.routeId !== route._id) {
        throw new Error(`Bus ${vehicle.registrationNumber} is assigned to another route`);
      }
      if (route.assignedVehicleId && route.assignedVehicleId !== vehicle._id) {
        throw new Error("This route already uses a different bus");
      }
      await ctx.db.patch(route._id, { assignedVehicleId: vehicle._id });
    }

    if (currentVehicle && currentVehicle._id !== vehicle._id) {
      await ctx.db.patch(currentVehicle._id, { driverId: undefined });
    }

    const routeId = args.routeId ?? vehicle.routeId;
    await ctx.db.patch(vehicle._id, { driverId: args.userId, routeId: routeId ?? undefined });
    await ctx.db.patch(args.userId, {
      assignedVehicleId: vehicle._id,
      assignedRouteId: routeId,
    });
    return args.userId;
  },
});

export const assignVehicle = mutation({
  args: {
    vehicleId: v.id("vehicles"),
    routeId: v.union(v.id("routes"), v.null()),
    driverId: v.union(v.id("users"), v.null()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const vehicle = await requireVehicle(ctx.db, args.vehicleId);

    const route = args.routeId ? await ctx.db.get(args.routeId) : null;
    if (args.routeId && !route) throw new Error("Route not found");
    if (route) {
      if (route.assignedVehicleId && route.assignedVehicleId !== vehicle._id) {
        throw new Error("That route already has a different vehicle");
      }
      if (vehicle.routeId && vehicle.routeId !== route._id) {
        throw new Error(`Bus ${vehicle.registrationNumber} is already assigned to another route`);
      }
    }

    let driver: Doc<"users"> | null = null;
    if (args.driverId) {
      driver = await requireUser(ctx.db, args.driverId);
      if (driver.role !== "driver") throw new Error("That account is not a driver");
      const driving = await ctx.db
        .query("vehicles")
        .withIndex("by_driver", (q) => q.eq("driverId", args.driverId!))
        .unique();
      if (driving && driving._id !== vehicle._id) {
        throw new Error(`That driver already drives ${driving.registrationNumber}`);
      }
    }

    // Release the previous route and driver so a bus is never claimed twice.
    if (vehicle.routeId && vehicle.routeId !== args.routeId) {
      const previous = await ctx.db.get(vehicle.routeId);
      if (previous?.assignedVehicleId === vehicle._id) {
        await ctx.db.patch(previous._id, { assignedVehicleId: undefined });
      }
    }
    if (vehicle.driverId && vehicle.driverId !== args.driverId) {
      await ctx.db.patch(vehicle.driverId, { assignedVehicleId: undefined });
    }

    await ctx.db.patch(vehicle._id, {
      routeId: route?._id,
      driverId: driver?._id,
    });
    if (route) await ctx.db.patch(route._id, { assignedVehicleId: vehicle._id });
    if (driver) {
      await ctx.db.patch(driver._id, {
        assignedVehicleId: vehicle._id,
        assignedRouteId: route?._id,
      });
    }
    return vehicle._id;
  },
});

/** Trip history for one driver, including route and vehicle labels. */
export const driverHistory = query({
  args: { driverId: v.id("users"), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const driver = await ctx.db.get(args.driverId);
    if (!driver) throw new Error("Driver not found");
    if (driver.role !== "driver") throw new Error("That account is not a driver");

    const trips = await ctx.db
      .query("trips")
      .withIndex("by_driver_date", (q) => q.eq("driverId", args.driverId))
      .order("desc")
      .take(Math.min(args.limit ?? 30, 100));

    return await Promise.all(
      trips.map(async (trip) => {
        const route = trip.routeId ? await ctx.db.get(trip.routeId) : null;
        const vehicle = await ctx.db.get(trip.vehicleId);
        return {
          ...trip,
          routeCode: route?.routeCode ?? null,
          routeName: route?.routeName ?? null,
          vehicleRegistration: vehicle?.registrationNumber ?? null,
        };
      }),
    );
  },
});

/** Fleet snapshot for the dashboard: stale pings and unassigned vehicles. */
export const fleetHealth = query({
  args: { staleAfterMs: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const threshold = Date.now() - (args.staleAfterMs ?? 90_000);
    const [vehicles, locations, routes] = await Promise.all([
      ctx.db.query("vehicles").collect(),
      ctx.db.query("liveLocations").collect(),
      ctx.db.query("routes").collect(),
    ]);

    const byVehicle = new Map(locations.map((location) => [location.vehicleId, location]));
    const stale = vehicles
      .map((vehicle) => {
        const location = byVehicle.get(vehicle._id);
        return {
          vehicleId: vehicle._id,
          registrationNumber: vehicle.registrationNumber,
          lastPingAt: location?.updatedAt ?? null,
          stale: !location || location.updatedAt < threshold,
        };
      })
      .filter((entry) => entry.stale);

    return {
      vehicles: vehicles.length,
      unassignedVehicles: vehicles.filter((vehicle) => !vehicle.driverId).length,
      routesWithoutVehicle: routes.filter((route) => !route.assignedVehicleId).length,
      trackedVehicles: locations.length,
      stale,
    };
  },
});
