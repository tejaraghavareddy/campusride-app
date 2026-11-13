import { v } from "convex/values";

import type { Doc } from "./_generated/dataModel";
import { query } from "./_generated/server";
import { requireViewer } from "./authz";
import { serviceDate } from "./lib";

/**
 * One reactive read for the app shell, scoped by the caller's role.
 *
 * - admin: the whole college dataset.
 * - driver: their own profile, vehicle, route, trips, position and notifications.
 * - student: their own profile, assigned route and bus, that route's trips and
 *   their notifications, plus the driver's contact card.
 *
 * Because the query is reactive, a driver publishing a location or ending a trip
 * repaints every subscribed screen without polling. Authorization is enforced
 * here as well as in the individual queries, so a student never receives another
 * route's data even if they call this directly.
 */
export const snapshot = query({
  args: { date: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const viewer = await requireViewer(ctx);
    const date = args.date ?? serviceDate();

    const todayTrips = async (filter: {
      routeId?: Doc<"routes">["_id"];
      driverId?: Doc<"users">["_id"];
    }) => {
      if (filter.driverId) {
        return await ctx.db
          .query("trips")
          .withIndex("by_driver_date", (q) =>
            q.eq("driverId", filter.driverId!).eq("date", date),
          )
          .collect();
      }
      if (filter.routeId) {
        return await ctx.db
          .query("trips")
          .withIndex("by_route_date", (q) => q.eq("routeId", filter.routeId!).eq("date", date))
          .collect();
      }
      return await ctx.db
        .query("trips")
        .withIndex("by_date", (q) => q.eq("date", date))
        .collect();
    };

    const completedTrips = async (filter: {
      routeId?: Doc<"routes">["_id"];
      driverId?: Doc<"users">["_id"];
    }) => {
      const completed = await ctx.db
        .query("trips")
        .withIndex("by_status", (q) => q.eq("status", "completed"))
        .order("desc")
        .take(80);
      if (filter.driverId) return completed.filter((trip) => trip.driverId === filter.driverId);
      if (filter.routeId) return completed.filter((trip) => trip.routeId === filter.routeId);
      return completed;
    };

    const notificationsFor = async (userId: Doc<"users">["_id"]) =>
      await ctx.db
        .query("notifications")
        .withIndex("by_user_created", (q) => q.eq("userId", userId))
        .order("desc")
        .take(100);

    if (viewer.role === "admin") {
      const [users, vehicles, routes, liveLocations, notifications] = await Promise.all([
        ctx.db.query("users").collect(),
        ctx.db.query("vehicles").collect(),
        ctx.db.query("routes").collect(),
        ctx.db.query("liveLocations").collect(),
        ctx.db.query("notifications").order("desc").take(200),
      ]);
      const trips = await todayTrips({});
      const history = await completedTrips({});

      return {
        serverTime: Date.now(),
        date,
        viewer: { id: viewer._id, role: "admin" as const },
        users,
        vehicles,
        routes: routes.map((route) => ({
          ...route,
          pickupStops: [...route.pickupStops].sort((a, b) => a.order - b.order),
        })),
        trips: [
          ...trips,
          ...history.filter((trip) => !trips.some((item) => item._id === trip._id)),
        ],
        liveLocations,
        notifications,
      };
    }

    if (viewer.role === "driver") {
      const vehicle = viewer.assignedVehicleId
        ? await ctx.db.get(viewer.assignedVehicleId)
        : null;
      const routeId = viewer.assignedRouteId ?? vehicle?.routeId ?? undefined;
      const route = routeId ? await ctx.db.get(routeId) : null;
      const live = vehicle
        ? await ctx.db
            .query("liveLocations")
            .withIndex("by_vehicle", (q) => q.eq("vehicleId", vehicle._id))
            .unique()
        : null;

      return {
        serverTime: Date.now(),
        date,
        viewer: { id: viewer._id, role: "driver" as const },
        users: [viewer],
        vehicles: vehicle ? [vehicle] : [],
        routes: route
          ? [
              {
                ...route,
                pickupStops: [...route.pickupStops].sort((a, b) => a.order - b.order),
              },
            ]
          : [],
        trips: [
          ...(await todayTrips({ driverId: viewer._id })),
          ...(await completedTrips({ driverId: viewer._id })),
        ],
        liveLocations: live ? [live] : [],
        notifications: await notificationsFor(viewer._id),
      };
    }

    // Student.
    const route = viewer.assignedRouteId
      ? await ctx.db.get(viewer.assignedRouteId)
      : null;
    const vehicle = viewer.assignedVehicleId
      ? await ctx.db.get(viewer.assignedVehicleId)
      : route?.assignedVehicleId
        ? await ctx.db.get(route.assignedVehicleId)
        : null;
    const driver = vehicle?.driverId ? await ctx.db.get(vehicle.driverId) : null;
    const live = vehicle
      ? await ctx.db
          .query("liveLocations")
          .withIndex("by_vehicle", (q) => q.eq("vehicleId", vehicle._id))
          .unique()
      : null;

    return {
      serverTime: Date.now(),
      date,
      viewer: { id: viewer._id, role: "student" as const },
      users: driver ? [viewer, driver] : [viewer],
      vehicles: vehicle ? [vehicle] : [],
      routes: route
        ? [
            {
              ...route,
              pickupStops: [...route.pickupStops].sort((a, b) => a.order - b.order),
            },
          ]
        : [],
      trips: [
        ...(await todayTrips({ routeId: route?._id })),
        ...(await completedTrips({ routeId: route?._id })),
      ],
      liveLocations: live ? [live] : [],
      notifications: await notificationsFor(viewer._id),
    };
  },
});
