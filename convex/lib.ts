import type { Doc, Id } from "./_generated/dataModel";
import type { DatabaseReader, DatabaseWriter, MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";

/**
 * Server-side helpers shared by the CampusRide functions.
 *
 * Auth is not enabled yet, so mutations take the acting user id explicitly and
 * validate it inside the handler. When sign-in is added, replace `actorId`
 * arguments with the identity from `ctx.auth.getUserIdentity().subject` and look
 * the user up through the `by_auth_subject` index.
 */

/** Campus gate, the last point of every route path. */
export const CAMPUS_COORDINATES = { latitude: 12.9352, longitude: 77.6961 };

export function serviceDate(timestamp: number = Date.now()) {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

export async function requireUser(db: DatabaseWriter | DatabaseReader, userId: Id<"users">) {
  const user = await db.get(userId);
  if (!user) throw new Error("User not found");
  return user;
}

export async function requireVehicle(db: DatabaseWriter | DatabaseReader, vehicleId: Id<"vehicles">) {
  const vehicle = await db.get(vehicleId);
  if (!vehicle) throw new Error("Vehicle not found");
  return vehicle;
}

export async function requireTrip(db: DatabaseWriter | DatabaseReader, tripId: Id<"trips">) {
  const trip = await db.get(tripId);
  if (!trip) throw new Error("Trip not found");
  return trip;
}

export function userDisplayName(user: Doc<"users"> | null | undefined) {
  return user?.name ?? "Unassigned";
}

/** Great-circle distance in metres. */
export function distanceMeters(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
) {
  const earthRadius = 6_371_000;
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRadians(b.latitude - a.latitude);
  const dLon = toRadians(b.longitude - a.longitude);
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * earthRadius * Math.asin(Math.sqrt(h));
}

export type NotificationCategory =
  | "busApproaching"
  | "tripStarted"
  | "tripCancelled"
  | "general";

export const DEFAULT_NOTIFICATION_PREFERENCES = {
  busApproaching: true,
  tripStarted: true,
  tripCancelled: true,
  /** Push is opt-in: the browser must grant permission first. */
  pushEnabled: false,
} as const;

export async function getNotificationPreferences(
  db: DatabaseReader,
  userId: Id<"users">,
) {
  const stored = await db
    .query("notificationPreferences")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .unique();
  return {
    busApproaching: stored?.busApproaching ?? DEFAULT_NOTIFICATION_PREFERENCES.busApproaching,
    tripStarted: stored?.tripStarted ?? DEFAULT_NOTIFICATION_PREFERENCES.tripStarted,
    tripCancelled: stored?.tripCancelled ?? DEFAULT_NOTIFICATION_PREFERENCES.tripCancelled,
    pushEnabled: stored?.pushEnabled ?? DEFAULT_NOTIFICATION_PREFERENCES.pushEnabled,
  };
}

/**
 * Inserts a notification after checking the recipient's preferences and
 * de-duplicating the event. When the user opted into Web Push, the delivery
 * action is scheduled; the notification's `pushState` records what actually
 * happened, so the UI never claims an undelivered push.
 */
export async function raiseNotification(
  ctx: MutationCtx,
  args: {
    userId: Id<"users">;
    title: string;
    message: string;
    type: "route" | "delay" | "trip" | "system";
    tripId?: Id<"trips">;
    routeId?: Id<"routes">;
    category?: NotificationCategory;
    dedupeKey?: string;
  },
) {
  const category = args.category ?? "general";
  const preferences = await getNotificationPreferences(ctx.db, args.userId);
  if (category !== "general" && preferences[category] === false) return null;

  if (args.dedupeKey) {
    const existing = await ctx.db
      .query("notifications")
      .withIndex("by_dedupe", (q) => q.eq("dedupeKey", args.dedupeKey))
      .first();
    if (existing) return existing._id;
  } else if (args.tripId) {
    const existing = await ctx.db
      .query("notifications")
      .withIndex("by_trip", (q) => q.eq("tripId", args.tripId))
      .collect();
    const duplicate = existing.find(
      (notification) => notification.userId === args.userId && notification.title === args.title,
    );
    if (duplicate) return duplicate._id;
  }

  const notificationId = await ctx.db.insert("notifications", {
    userId: args.userId,
    title: args.title,
    message: args.message,
    type: args.type,
    createdAt: Date.now(),
    readAt: null,
    tripId: args.tripId,
    routeId: args.routeId,
    dedupeKey: args.dedupeKey,
  });

  if (preferences.pushEnabled) {
    await ctx.scheduler.runAfter(0, internal.pushNode.deliver, { notificationId });
  }

  return notificationId;
}

/** Removes cached ETAs when a trip starts, ends or is cancelled. */
export async function clearEtaEstimates(db: DatabaseWriter, vehicleId: Id<"vehicles">) {
  const estimates = await db
    .query("etaEstimates")
    .withIndex("by_vehicle", (q) => q.eq("vehicleId", vehicleId))
    .collect();
  for (const estimate of estimates) await db.delete(estimate._id);
}

/** Keeps a vehicle's `driverId` / `routeId` in sync when a route is edited. */
export async function assignVehicleToRoute(
  db: DatabaseWriter,
  routeId: Id<"routes">,
  vehicleId: Id<"vehicles"> | undefined,
) {
  const route = await db.get(routeId);
  if (!route) throw new Error("Route not found");

  const previous = await db
    .query("vehicles")
    .withIndex("by_route", (q) => q.eq("routeId", routeId))
    .collect();
  for (const vehicle of previous) {
    if (vehicle._id !== vehicleId) {
      if (vehicle.driverId) {
        await db.patch(vehicle.driverId, {
          assignedRouteId: undefined,
          assignedVehicleId: undefined,
        });
      }
      await db.patch(vehicle._id, { routeId: undefined, driverId: undefined });
    }
  }

  if (vehicleId) {
    const vehicle = await db.get(vehicleId);
    if (!vehicle) throw new Error("Vehicle not found");
    if (vehicle.routeId && vehicle.routeId !== routeId) {
      throw new Error(
        `Vehicle ${vehicle.registrationNumber} is already assigned to another route`,
      );
    }
    await db.patch(vehicleId, { routeId });
    // A driver follows their bus onto its route.
    if (vehicle.driverId) {
      await db.patch(vehicle.driverId, { assignedRouteId: routeId });
    }
  }
  await db.patch(routeId, { assignedVehicleId: vehicleId });
}

/** Notification insert that never duplicates the same event for the same user. */
export async function notifyOnce(
  db: DatabaseWriter,
  args: {
    userId: Id<"users">;
    title: string;
    message: string;
    type: "route" | "delay" | "trip" | "system";
    tripId?: Id<"trips">;
    routeId?: Id<"routes">;
  },
) {
  if (args.tripId) {
    const existing = await db
      .query("notifications")
      .withIndex("by_trip", (q) => q.eq("tripId", args.tripId))
      .collect();
    const duplicate = existing.some(
      (notification) => notification.userId === args.userId && notification.title === args.title,
    );
    if (duplicate) return;
  }

  await db.insert("notifications", {
    userId: args.userId,
    title: args.title,
    message: args.message,
    type: args.type,
    createdAt: Date.now(),
    readAt: null,
    tripId: args.tripId,
    routeId: args.routeId,
  });
}
