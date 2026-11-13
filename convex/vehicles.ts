import { v } from "convex/values";

import type { Doc } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { requireAdmin } from "./authz";
import { clearEtaEstimates, requireVehicle } from "./lib";
import { vehicleStatusValidator } from "./validators";

/** Fleet list with the driver name and route code resolved. */
export const list = query({
  args: { status: v.optional(vehicleStatusValidator) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const vehicles = args.status
      ? await ctx.db
          .query("vehicles")
          .withIndex("by_status", (q) => q.eq("status", args.status!))
          .collect()
      : await ctx.db.query("vehicles").collect();

    return await Promise.all(
      vehicles.map(async (vehicle) => {
        const driver = vehicle.driverId ? await ctx.db.get(vehicle.driverId) : null;
        const route = vehicle.routeId ? await ctx.db.get(vehicle.routeId) : null;
        return {
          ...vehicle,
          driverName: driver?.name ?? null,
          routeCode: route?.routeCode ?? null,
          routeName: route?.routeName ?? null,
        };
      }),
    );
  },
});

export const get = query({
  args: { vehicleId: v.id("vehicles") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    return await ctx.db.get(args.vehicleId);
  },
});

export const create = mutation({
  args: {
    busNumber: v.string(),
    registrationNumber: v.string(),
    driverId: v.optional(v.id("users")),
    routeId: v.optional(v.id("routes")),
    status: vehicleStatusValidator,
    capacity: v.optional(v.number()),
    model: v.optional(v.string()),
    gpsDeviceId: v.optional(v.string()),
    lastServiceOn: v.optional(v.string()),
    insuranceValidTill: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const registrationNumber = args.registrationNumber.trim().toUpperCase();
    const busNumber = args.busNumber.trim();
    if (!registrationNumber) throw new Error("Registration number is required");
    if (!busNumber) throw new Error("Bus number is required");
    if (args.capacity !== undefined && (args.capacity < 0 || args.capacity > 200)) {
      throw new Error("Capacity must be between 0 and 200");
    }
    const duplicate = await ctx.db
      .query("vehicles")
      .withIndex("by_registration", (q) => q.eq("registrationNumber", registrationNumber))
      .unique();
    if (duplicate) {
      throw new Error(`Vehicle ${registrationNumber} is already in the fleet`);
    }

    let route: Awaited<ReturnType<typeof ctx.db.get>> | null = null;
    if (args.routeId) {
      route = await ctx.db.get(args.routeId);
      if (!route) throw new Error("Route not found");
      if (route.assignedVehicleId) {
        throw new Error("That route already has a vehicle assigned");
      }
    }

    if (args.driverId) {
      const driver = await ctx.db.get(args.driverId);
      if (!driver) throw new Error("Assigned driver not found");
      if (driver.role !== "driver") throw new Error("Assigned user is not a driver");
      const existing = await ctx.db
        .query("vehicles")
        .withIndex("by_driver", (q) => q.eq("driverId", args.driverId!))
        .unique();
      if (existing) throw new Error(`Driver is already assigned to ${existing.registrationNumber}`);
    }

    const vehicleId = await ctx.db.insert("vehicles", {
      ...args,
      registrationNumber,
      busNumber,
    });

    if (args.routeId) {
      await ctx.db.patch(args.routeId, { assignedVehicleId: vehicleId });
    }

    if (args.driverId) {
      await ctx.db.patch(args.driverId, {
        assignedVehicleId: vehicleId,
        ...(args.routeId ? { assignedRouteId: args.routeId } : {}),
      });
    }

    return vehicleId;
  },
});

export const update = mutation({
  args: {
    vehicleId: v.id("vehicles"),
    busNumber: v.optional(v.string()),
    registrationNumber: v.optional(v.string()),
    driverId: v.optional(v.union(v.id("users"), v.null())),
    routeId: v.optional(v.union(v.id("routes"), v.null())),
    status: v.optional(vehicleStatusValidator),
    capacity: v.optional(v.number()),
    model: v.optional(v.string()),
    gpsDeviceId: v.optional(v.string()),
    lastServiceOn: v.optional(v.string()),
    insuranceValidTill: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const vehicle = await requireVehicle(ctx.db, args.vehicleId);
    if (args.driverId !== undefined || args.routeId !== undefined) {
      throw new Error(
        "Change a bus's route or driver through admin.assignVehicle so both sides stay in sync",
      );
    }
    if (
      args.capacity !== undefined &&
      (args.capacity < 0 || args.capacity > 200)
    ) {
      throw new Error("Capacity must be between 0 and 200");
    }
    const patch: Partial<Doc<"vehicles">> = {};

    if (args.registrationNumber !== undefined) {
      const registrationNumber = args.registrationNumber.trim().toUpperCase();
      const duplicate = await ctx.db
        .query("vehicles")
        .withIndex("by_registration", (q) => q.eq("registrationNumber", registrationNumber))
        .unique();
      if (duplicate && duplicate._id !== args.vehicleId) {
        throw new Error(`Vehicle ${registrationNumber} is already in the fleet`);
      }
      patch.registrationNumber = registrationNumber;
    }
    if (args.busNumber !== undefined) patch.busNumber = args.busNumber;
    if (args.status !== undefined) patch.status = args.status;
    if (args.capacity !== undefined) patch.capacity = args.capacity;
    if (args.model !== undefined) patch.model = args.model;
    if (args.gpsDeviceId !== undefined) patch.gpsDeviceId = args.gpsDeviceId;
    if (args.lastServiceOn !== undefined) patch.lastServiceOn = args.lastServiceOn;
    if (args.insuranceValidTill !== undefined) patch.insuranceValidTill = args.insuranceValidTill;

    await ctx.db.patch(args.vehicleId, patch);
    return args.vehicleId;
  },
});

export const remove = mutation({
  args: { vehicleId: v.id("vehicles") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const vehicle = await requireVehicle(ctx.db, args.vehicleId);
    const trips = await ctx.db
      .query("trips")
      .withIndex("by_vehicle_date", (q) => q.eq("vehicleId", args.vehicleId))
      .collect();
    if (trips.length > 0) {
      throw new Error(
        "This bus has trip history. Set its status to inactive instead of deleting it.",
      );
    }

    if (vehicle.routeId) await ctx.db.patch(vehicle.routeId, { assignedVehicleId: undefined });
    if (vehicle.driverId) await ctx.db.patch(vehicle.driverId, { assignedVehicleId: undefined });

    const locations = await ctx.db
      .query("liveLocations")
      .withIndex("by_vehicle", (q) => q.eq("vehicleId", args.vehicleId))
      .collect();
    for (const location of locations) await ctx.db.delete(location._id);
    await clearEtaEstimates(ctx.db, args.vehicleId);

    await ctx.db.delete(args.vehicleId);
    return true;
  },
});
