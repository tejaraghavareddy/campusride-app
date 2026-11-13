import { authTables } from "@convex-dev/auth/server";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

import {
  coordinateValidator,
  dutyValidator,
  inviteRoleValidator,
  memberStatusValidator,
  notificationTypeValidator,
  pickupStopValidator,
  roleValidator,
  routeStatusValidator,
  tripDirectionValidator,
  tripStatusValidator,
  vehicleStatusValidator,
} from "./validators";

/**
 * CampusRide schema.
 *
 * `users` merges the Convex Auth user fields with the campus profile. A user
 * with no `role` has signed up but not redeemed an invitation yet; every
 * sensitive function refuses to act for such an account.
 *
 * Relations use Convex document ids. `pickupStopId` refers to
 * `routes.pickupStops[].stopId`. Timestamps are server milliseconds.
 */
export default defineSchema({
  ...authTables,

  users: defineTable({
    // Convex Auth fields.
    name: v.optional(v.string()),
    image: v.optional(v.string()),
    email: v.optional(v.string()),
    emailVerificationTime: v.optional(v.number()),
    phone: v.optional(v.string()),
    phoneVerificationTime: v.optional(v.number()),
    isAnonymous: v.optional(v.boolean()),

    // Campus profile, set only by server-side onboarding or an admin.
    role: v.optional(roleValidator),
    collegeId: v.optional(v.string()),
    assignedVehicleId: v.optional(v.id("vehicles")),
    assignedRouteId: v.optional(v.id("routes")),
    pickupStopId: v.optional(v.string()),
    guardianPhone: v.optional(v.string()),
    department: v.optional(v.string()),
    year: v.optional(v.number()),
    status: v.optional(memberStatusValidator),
    joinedOn: v.optional(v.string()),
    licenseNo: v.optional(v.string()),
    experienceYears: v.optional(v.number()),
    rating: v.optional(v.number()),
    duty: v.optional(dutyValidator),
  })
    .index("email", ["email"])
    .index("phone", ["phone"])
    .index("by_role", ["role"])
    .index("by_role_status", ["role", "status"])
    .index("by_route", ["assignedRouteId"])
    .index("by_vehicle", ["assignedVehicleId"])
    .index("by_college_id", ["collegeId"]),

  vehicles: defineTable({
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
  })
    .index("by_registration", ["registrationNumber"])
    .index("by_bus_number", ["busNumber"])
    .index("by_driver", ["driverId"])
    .index("by_route", ["routeId"])
    .index("by_status", ["status"]),

  routes: defineTable({
    routeName: v.string(),
    routeCode: v.optional(v.string()),
    description: v.string(),
    pickupStops: v.array(pickupStopValidator),
    coordinates: v.array(coordinateValidator),
    assignedVehicleId: v.optional(v.id("vehicles")),
    distanceKm: v.optional(v.number()),
    durationMin: v.optional(v.number()),
    status: routeStatusValidator,
  })
    .index("by_status", ["status"])
    .index("by_route_code", ["routeCode"])
    .index("by_vehicle", ["assignedVehicleId"]),

  trips: defineTable({
    vehicleId: v.id("vehicles"),
    driverId: v.id("users"),
    routeId: v.optional(v.id("routes")),
    startTime: v.union(v.number(), v.null()),
    endTime: v.union(v.number(), v.null()),
    status: tripStatusValidator,
    lastLocationUpdate: v.union(v.number(), v.null()),
    date: v.string(),
    direction: tripDirectionValidator,
    delayMin: v.optional(v.number()),
    studentsOnBoard: v.optional(v.number()),
    capacity: v.optional(v.number()),
    progressPct: v.optional(v.number()),
  })
    .index("by_date", ["date"])
    .index("by_vehicle_date", ["vehicleId", "date"])
    .index("by_driver_date", ["driverId", "date"])
    .index("by_route_date", ["routeId", "date"])
    .index("by_status", ["status"])
    .index("by_start_time", ["startTime"]),

  liveLocations: defineTable({
    vehicleId: v.id("vehicles"),
    tripId: v.optional(v.id("trips")),
    latitude: v.number(),
    longitude: v.number(),
    speed: v.number(),
    heading: v.number(),
    updatedAt: v.number(),
    accuracyM: v.optional(v.number()),
    nextStopId: v.optional(v.string()),
    etaMin: v.optional(v.number()),
  })
    .index("by_vehicle", ["vehicleId"])
    .index("by_trip", ["tripId"])
    .index("by_updated_at", ["updatedAt"]),

  notifications: defineTable({
    userId: v.id("users"),
    title: v.string(),
    message: v.string(),
    type: notificationTypeValidator,
    createdAt: v.number(),
    readAt: v.union(v.number(), v.null()),
    tripId: v.optional(v.id("trips")),
    routeId: v.optional(v.id("routes")),
    /** Stable event key, e.g. `approach:<tripId>:<stopId>`, to prevent duplicates. */
    dedupeKey: v.optional(v.string()),
    /** Honest push delivery outcome; absent means no push was attempted. */
    pushState: v.optional(
      v.union(
        v.literal("sent"),
        v.literal("failed"),
        v.literal("no_subscription"),
        v.literal("not_configured"),
      ),
    ),
    pushAttemptedAt: v.optional(v.number()),
    pushError: v.optional(v.string()),
  })
    .index("by_user_created", ["userId", "createdAt"])
    .index("by_user_read", ["userId", "readAt"])
    .index("by_trip", ["tripId"])
    .index("by_dedupe", ["dedupeKey"]),

  /**
   * Traffic-aware ETA snapshots from the Google Routes API. One row per
   * vehicle/stop, refreshed only when the bus has moved meaningfully or the
   * previous estimate expired.
   */
  etaEstimates: defineTable({
    vehicleId: v.id("vehicles"),
    routeId: v.optional(v.id("routes")),
    tripId: v.optional(v.id("trips")),
    stopId: v.string(),
    originLatitude: v.number(),
    originLongitude: v.number(),
    destinationLatitude: v.number(),
    destinationLongitude: v.number(),
    distanceMeters: v.number(),
    durationSeconds: v.number(),
    computedAt: v.number(),
    expiresAt: v.number(),
  })
    .index("by_vehicle_stop", ["vehicleId", "stopId"])
    .index("by_vehicle", ["vehicleId"])
    .index("by_expires", ["expiresAt"]),

  /** Per-user notification categories and Web Push opt-in. */
  notificationPreferences: defineTable({
    userId: v.id("users"),
    busApproaching: v.boolean(),
    tripStarted: v.boolean(),
    tripCancelled: v.boolean(),
    pushEnabled: v.boolean(),
    updatedAt: v.number(),
  }).index("by_user", ["userId"]),

  /** Browser push registrations. Endpoint is unique per browser subscription. */
  pushSubscriptions: defineTable({
    userId: v.id("users"),
    endpoint: v.string(),
    p256dh: v.string(),
    auth: v.string(),
    userAgent: v.optional(v.string()),
    createdAt: v.number(),
    lastSeenAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_endpoint", ["endpoint"]),

  /**
   * Invitation-based onboarding. Only the SHA-256 hash of the code is stored;
   * the plaintext is shown once to the admin who created it.
   */
  invitations: defineTable({
    email: v.string(),
    role: inviteRoleValidator,
    codeHash: v.string(),
    createdBy: v.id("users"),
    createdAt: v.number(),
    expiresAt: v.number(),
    usedAt: v.union(v.number(), v.null()),
    usedBy: v.optional(v.id("users")),
    collegeId: v.optional(v.string()),
    assignedRouteId: v.optional(v.id("routes")),
    pickupStopId: v.optional(v.string()),
    assignedVehicleId: v.optional(v.id("vehicles")),
  })
    .index("by_email", ["email"])
    .index("by_code_hash", ["codeHash"])
    .index("by_created", ["createdAt"]),
});
