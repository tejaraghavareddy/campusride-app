import { v } from "convex/values";


/** Shared validators so the schema and every function agree on the unions. */
export const roleValidator = v.union(
  v.literal("student"),
  v.literal("driver"),
  v.literal("admin"),
);

/** Roles a public invitation may grant. Admin is intentionally excluded. */
export const inviteRoleValidator = v.union(v.literal("student"), v.literal("driver"));

export const vehicleStatusValidator = v.union(
  v.literal("active"),
  v.literal("maintenance"),
  v.literal("inactive"),
);

export const routeStatusValidator = v.union(v.literal("active"), v.literal("inactive"));

export const tripStatusValidator = v.union(
  v.literal("scheduled"),
  v.literal("boarding"),
  v.literal("in_transit"),
  v.literal("completed"),
  v.literal("cancelled"),
);

export const tripDirectionValidator = v.union(v.literal("morning"), v.literal("evening"));

export const dutyValidator = v.union(
  v.literal("on_duty"),
  v.literal("off_duty"),
  v.literal("on_leave"),
);

export const notificationTypeValidator = v.union(
  v.literal("route"),
  v.literal("delay"),
  v.literal("trip"),
  v.literal("system"),
);

export const memberStatusValidator = v.union(v.literal("active"), v.literal("inactive"));

/** A pickup stop embedded in a route, in boarding order. */
export const pickupStopValidator = v.object({
  stopId: v.string(),
  name: v.string(),
  landmark: v.string(),
  order: v.number(),
  morningTime: v.string(),
  eveningTime: v.string(),
  latitude: v.number(),
  longitude: v.number(),
  studentsCount: v.number(),
});

/** A single path point used to draw the route on the map. */
export const coordinateValidator = v.object({
  latitude: v.number(),
  longitude: v.number(),
});
