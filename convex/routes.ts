import { v } from "convex/values";

import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { requireAdmin } from "./authz";
import { assignVehicleToRoute, CAMPUS_COORDINATES, clearEtaEstimates } from "./lib";
import {
  coordinateValidator,
  pickupStopValidator,
  routeStatusValidator,
} from "./validators";

/** Routes with their assigned vehicle and driver resolved. */
export const list = query({
  args: { status: v.optional(routeStatusValidator) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const routes = args.status
      ? await ctx.db
          .query("routes")
          .withIndex("by_status", (q) => q.eq("status", args.status!))
          .collect()
      : await ctx.db.query("routes").collect();

    return await Promise.all(
      routes.map(async (route) => {
        const vehicle = route.assignedVehicleId
          ? await ctx.db.get(route.assignedVehicleId)
          : null;
        const driver = vehicle?.driverId ? await ctx.db.get(vehicle.driverId) : null;
        return {
          ...route,
          pickupStops: [...route.pickupStops].sort((a, b) => a.order - b.order),
          vehicle,
          driver,
        };
      }),
    );
  },
});

export const get = query({
  args: { routeId: v.id("routes") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const route = await ctx.db.get(args.routeId);
    if (!route) return null;
    const vehicle = route.assignedVehicleId
      ? await ctx.db.get(route.assignedVehicleId)
      : null;
    return {
      ...route,
      pickupStops: [...route.pickupStops].sort((a, b) => a.order - b.order),
      vehicle,
      driver: vehicle?.driverId ? await ctx.db.get(vehicle.driverId) : null,
    };
  },
});

export const create = mutation({
  args: {
    routeName: v.string(),
    routeCode: v.optional(v.string()),
    description: v.string(),
    pickupStops: v.optional(v.array(pickupStopValidator)),
    coordinates: v.optional(v.array(coordinateValidator)),
    assignedVehicleId: v.optional(v.id("vehicles")),
    driverId: v.optional(v.id("users")),
    distanceKm: v.optional(v.number()),
    durationMin: v.optional(v.number()),
    status: v.optional(routeStatusValidator),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const routeName = args.routeName.trim();
    if (!routeName) throw new Error("Route name is required");

    if (args.routeCode) {
      const code = args.routeCode.trim().toUpperCase();
      const duplicate = await ctx.db
        .query("routes")
        .withIndex("by_route_code", (q) => q.eq("routeCode", code))
        .first();
      if (duplicate) throw new Error(`Route code ${code} is already in use`);
    }

    if (args.driverId) {
      const driver = await ctx.db.get(args.driverId);
      if (!driver || driver.role !== "driver") throw new Error("Assigned user is not a driver");
      const driving = await ctx.db
        .query("vehicles")
        .withIndex("by_driver", (q) => q.eq("driverId", args.driverId!))
        .unique();
      if (driving && driving._id !== args.assignedVehicleId) {
        throw new Error(`Driver already drives ${driving.registrationNumber}`);
      }
    }

    const stops = [...(args.pickupStops ?? [])].sort((a, b) => a.order - b.order);
    const routeId = await ctx.db.insert("routes", {
      routeName,
      routeCode: args.routeCode?.trim().toUpperCase(),
      description: args.description,
      pickupStops: stops,
      coordinates:
        args.coordinates ??
        [
          ...stops.map((stop) => ({
            latitude: stop.latitude,
            longitude: stop.longitude,
          })),
          CAMPUS_COORDINATES,
        ],
      assignedVehicleId: args.assignedVehicleId,
      distanceKm: args.distanceKm,
      durationMin: args.durationMin,
      status: args.status ?? "active",
    });

    if (args.assignedVehicleId) {
      await assignVehicleToRoute(ctx.db, routeId, args.assignedVehicleId);
    }
    if (args.driverId) {
      const driver = await ctx.db.get(args.driverId);
      if (!driver || driver.role !== "driver") throw new Error("Assigned user is not a driver");
      await ctx.db.patch(args.driverId, {
        assignedRouteId: routeId,
        ...(args.assignedVehicleId ? { assignedVehicleId: args.assignedVehicleId } : {}),
      });
      if (args.assignedVehicleId) {
        await ctx.db.patch(args.assignedVehicleId, { driverId: args.driverId });
      }
    }

    return routeId;
  },
});

export const update = mutation({
  args: {
    routeId: v.id("routes"),
    routeName: v.optional(v.string()),
    routeCode: v.optional(v.string()),
    description: v.optional(v.string()),
    assignedVehicleId: v.optional(v.union(v.id("vehicles"), v.null())),
    distanceKm: v.optional(v.number()),
    durationMin: v.optional(v.number()),
    status: v.optional(routeStatusValidator),
    driverId: v.optional(v.union(v.id("users"), v.null())),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const route = await ctx.db.get(args.routeId);
    if (!route) throw new Error("Route not found");

    const patch: Partial<Doc<"routes">> = {};
    if (args.routeName !== undefined) patch.routeName = args.routeName.trim();
    if (args.routeCode !== undefined) patch.routeCode = args.routeCode.trim().toUpperCase();
    if (args.description !== undefined) patch.description = args.description;
    if (args.distanceKm !== undefined) patch.distanceKm = args.distanceKm;
    if (args.durationMin !== undefined) patch.durationMin = args.durationMin;
    if (args.status !== undefined) patch.status = args.status;

    if (args.assignedVehicleId !== undefined) {
      await assignVehicleToRoute(ctx.db, args.routeId, args.assignedVehicleId ?? undefined);
    }

    if (args.driverId !== undefined) {
      const vehicleId = args.assignedVehicleId ?? route.assignedVehicleId;
      if (!vehicleId) throw new Error("Assign a vehicle before assigning a driver");
      const vehicle = await ctx.db.get(vehicleId);
      if (!vehicle) throw new Error("Vehicle not found");

      if (vehicle.driverId && vehicle.driverId !== args.driverId) {
        await ctx.db.patch(vehicle.driverId, {
          assignedVehicleId: undefined,
          assignedRouteId: undefined,
        });
      }

      if (args.driverId) {
        const driver = await ctx.db.get(args.driverId);
        if (!driver || driver.role !== "driver") throw new Error("Assigned user is not a driver");
        const driving = await ctx.db
          .query("vehicles")
          .withIndex("by_driver", (q) => q.eq("driverId", args.driverId!))
          .unique();
        if (driving && driving._id !== vehicleId) {
          throw new Error(`Driver already drives ${driving.registrationNumber}`);
        }
        await ctx.db.patch(args.driverId, {
          assignedRouteId: args.routeId,
          assignedVehicleId: vehicleId,
        });
      }
      await ctx.db.patch(vehicleId, { driverId: args.driverId ?? undefined });
    }

    await ctx.db.patch(args.routeId, patch);
    return args.routeId;
  },
});

export const remove = mutation({
  args: { routeId: v.id("routes") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const route = await ctx.db.get(args.routeId);
    if (!route) throw new Error("Route not found");

    const trip = await ctx.db
      .query("trips")
      .withIndex("by_route_date", (q) => q.eq("routeId", args.routeId))
      .first();
    if (trip) {
      throw new Error(
        "This route has trip history. Set its status to inactive instead of deleting it.",
      );
    }

    if (route.assignedVehicleId) {
      const vehicle = await ctx.db.get(route.assignedVehicleId);
      if (vehicle?.driverId) {
        await ctx.db.patch(vehicle.driverId, {
          assignedRouteId: undefined,
          assignedVehicleId: undefined,
        });
      }
      await ctx.db.patch(route.assignedVehicleId, {
        routeId: undefined,
        driverId: undefined,
      });

      const locations = await ctx.db
        .query("liveLocations")
        .withIndex("by_vehicle", (q) => q.eq("vehicleId", route.assignedVehicleId!))
        .collect();
      for (const location of locations) await ctx.db.delete(location._id);
      await clearEtaEstimates(ctx.db, route.assignedVehicleId);
    }

    const assignedUsers = await ctx.db
      .query("users")
      .withIndex("by_route", (q) => q.eq("assignedRouteId", args.routeId))
      .collect();
    for (const user of assignedUsers) {
      await ctx.db.patch(user._id, {
        assignedRouteId: undefined,
        pickupStopId: undefined,
        assignedVehicleId: undefined,
      });
    }

    await ctx.db.delete(args.routeId);
    return true;
  },
});

/** The map path is always the ordered stops followed by the campus gate. */
function withCoordinates(stops: Doc<"routes">["pickupStops"]) {
  return [
    ...[...stops]
      .sort((a, b) => a.order - b.order)
      .map((stop) => ({ latitude: stop.latitude, longitude: stop.longitude })),
    CAMPUS_COORDINATES,
  ];
}

export const addStop = mutation({
  args: {
    routeId: v.id("routes"),
    name: v.string(),
    landmark: v.string(),
    morningTime: v.string(),
    eveningTime: v.string(),
    latitude: v.number(),
    longitude: v.number(),
    studentsCount: v.optional(v.number()),
    order: v.optional(v.number()),
    stopId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const route = await ctx.db.get(args.routeId);
    if (!route) throw new Error("Route not found");

    const stopId =
      args.stopId?.trim() ||
      `stp_${args.name.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 24)}_${Date.now()
        .toString(36)
        .slice(-4)}`;
    if (route.pickupStops.some((stop) => stop.stopId === stopId)) {
      throw new Error("A stop with this id already exists on the route");
    }

    const order =
      args.order ?? (route.pickupStops.length
        ? Math.max(...route.pickupStops.map((stop) => stop.order)) + 1
        : 1);
    const nextStops = [
      ...route.pickupStops,
      {
        stopId,
        name: args.name,
        landmark: args.landmark,
        order,
        morningTime: args.morningTime,
        eveningTime: args.eveningTime,
        latitude: args.latitude,
        longitude: args.longitude,
        studentsCount: args.studentsCount ?? 0,
      },
    ];

    await ctx.db.patch(args.routeId, {
      pickupStops: nextStops,
      coordinates: withCoordinates(nextStops),
    });
    return stopId;
  },
});

export const updateStop = mutation({
  args: {
    routeId: v.id("routes"),
    stopId: v.string(),
    name: v.optional(v.string()),
    landmark: v.optional(v.string()),
    order: v.optional(v.number()),
    morningTime: v.optional(v.string()),
    eveningTime: v.optional(v.string()),
    latitude: v.optional(v.number()),
    longitude: v.optional(v.number()),
    studentsCount: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const route = await ctx.db.get(args.routeId);
    if (!route) throw new Error("Route not found");
    if (!route.pickupStops.some((stop) => stop.stopId === args.stopId)) {
      throw new Error("Stop not found on this route");
    }

    const nextStops = route.pickupStops.map((stop) =>
      stop.stopId === args.stopId
        ? {
            ...stop,
            name: args.name ?? stop.name,
            landmark: args.landmark ?? stop.landmark,
            order: args.order ?? stop.order,
            morningTime: args.morningTime ?? stop.morningTime,
            eveningTime: args.eveningTime ?? stop.eveningTime,
            latitude: args.latitude ?? stop.latitude,
            longitude: args.longitude ?? stop.longitude,
            studentsCount: args.studentsCount ?? stop.studentsCount,
          }
        : stop,
    );

    await ctx.db.patch(args.routeId, {
      pickupStops: nextStops,
      coordinates: withCoordinates(nextStops),
    });
    return args.stopId;
  },
});

export const removeStop = mutation({
  args: { routeId: v.id("routes"), stopId: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const route = await ctx.db.get(args.routeId);
    if (!route) throw new Error("Route not found");

    const nextStops = route.pickupStops.filter((stop) => stop.stopId !== args.stopId);
    if (nextStops.length === route.pickupStops.length) {
      throw new Error("Stop not found on this route");
    }

    // Students can not keep boarding at a stop that no longer exists.
    const affected = await ctx.db
      .query("users")
      .withIndex("by_route", (q) => q.eq("assignedRouteId", args.routeId))
      .collect();
    for (const user of affected) {
      if (user.pickupStopId === args.stopId) {
        await ctx.db.patch(user._id, { pickupStopId: undefined });
      }
    }

    await ctx.db.patch(args.routeId, {
      pickupStops: nextStops,
      coordinates: withCoordinates(nextStops),
    });
    return true;
  },
});

/** Replaces the boarding order with the given stop ids. */
export const reorderStops = mutation({
  args: { routeId: v.id("routes"), stopIds: v.array(v.string()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const route = await ctx.db.get(args.routeId);
    if (!route) throw new Error("Route not found");
    if (args.stopIds.length !== route.pickupStops.length) {
      throw new Error("Provide every stop id exactly once");
    }

    const byId = new Map(route.pickupStops.map((stop) => [stop.stopId, stop]));
    if (args.stopIds.some((stopId) => !byId.has(stopId))) {
      throw new Error("Unknown stop id in the new order");
    }

    const nextStops = args.stopIds.map((stopId, index) => ({
      ...byId.get(stopId)!,
      order: index + 1,
    }));
    await ctx.db.patch(args.routeId, {
      pickupStops: nextStops,
      coordinates: withCoordinates(nextStops),
    });
    return args.routeId;
  },
});

