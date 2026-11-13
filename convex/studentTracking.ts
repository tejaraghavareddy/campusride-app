import { query } from "./_generated/server";
import { requireRole } from "./authz";
import { readPickupEta } from "./etaShared";
import { serviceDate } from "./lib";

/**
 * Everything the signed-in student needs to follow their bus, in one reactive
 * read.
 *
 * Security: the route, vehicle, pickup stop, driver and live position are all
 * derived from the session user's own assignment — this query takes no ids, so
 * a student cannot ask for another bus. If the stored assignment is
 * inconsistent (the bus belongs to a different route) the query refuses rather
 * than leaking that other route's position.
 */
export const overview = query({
  args: {},
  handler: async (ctx) => {
    const student = await requireRole(ctx, ["student"]);
    if (!student.assignedRouteId) {
      throw new Error("No route is assigned to your account yet. Contact the transport office.");
    }

    const route = await ctx.db.get(student.assignedRouteId);
    if (!route) throw new Error("Your assigned route no longer exists. Contact the transport office.");

    const stops = [...route.pickupStops].sort((a, b) => a.order - b.order);

    const vehicleId = student.assignedVehicleId ?? route.assignedVehicleId;
    const vehicle = vehicleId ? await ctx.db.get(vehicleId) : null;

    // A student's bus must belong to the student's own route. Never fall back to
    // another route's vehicle.
    if (vehicle && vehicle.routeId && vehicle.routeId !== route._id) {
      throw new Error(
        "Your bus assignment does not match your route. Contact the transport office.",
      );
    }

    const driver = vehicle?.driverId ? await ctx.db.get(vehicle.driverId) : null;

    const live = vehicle
      ? await ctx.db
          .query("liveLocations")
          .withIndex("by_vehicle", (q) => q.eq("vehicleId", vehicle._id))
          .unique()
      : null;

    const date = serviceDate();
    const todaysTrips = await ctx.db
      .query("trips")
      .withIndex("by_route_date", (q) => q.eq("routeId", route._id).eq("date", date))
      .collect();

    const routeTrips = todaysTrips.filter(
      (trip) => !vehicle || trip.vehicleId === vehicle._id,
    );
    const running = routeTrips.find(
      (trip) => trip.status === "in_transit" || trip.status === "boarding",
    );
    const trip =
      running ??
      [...routeTrips].sort((a, b) => (b.startTime ?? 0) - (a.startTime ?? 0))[0] ??
      null;

    const pickupStopId = student.pickupStopId ?? stops[0]?.stopId;
    const pickupStop = stops.find((stop) => stop.stopId === pickupStopId) ?? stops[0] ?? null;

    const eta = await readPickupEta(ctx, {
      vehicleId: vehicle?._id ?? null,
      stopId: pickupStop?.stopId ?? null,
      liveUpdatedAt: live?.updatedAt ?? null,
      tripStatus: trip?.status ?? null,
      now: Date.now(),
    });

    return {
      serverTime: Date.now(),
      eta,
      date,
      credentials: {
        // Only the fields the tracking screen renders are exposed.
        studentName: student.name ?? "Student",
        pickupStopId: pickupStop?.stopId ?? null,
      },
      route: {
        id: route._id,
        code: route.routeCode ?? "R",
        name: route.routeName,
        description: route.description,
        distanceKm: route.distanceKm ?? 0,
        durationMin: route.durationMin ?? 0,
        status: route.status,
        coordinates: route.coordinates,
      },
      stops: stops.map((stop) => ({
        id: stop.stopId,
        name: stop.name,
        landmark: stop.landmark,
        order: stop.order,
        morningTime: stop.morningTime,
        eveningTime: stop.eveningTime,
        latitude: stop.latitude,
        longitude: stop.longitude,
        studentsCount: stop.studentsCount,
      })),
      pickupStop: pickupStop
        ? {
            id: pickupStop.stopId,
            name: pickupStop.name,
            landmark: pickupStop.landmark,
            order: pickupStop.order,
            morningTime: pickupStop.morningTime,
            eveningTime: pickupStop.eveningTime,
            latitude: pickupStop.latitude,
            longitude: pickupStop.longitude,
          }
        : null,
      vehicle: vehicle
        ? {
            id: vehicle._id,
            busNumber: vehicle.busNumber,
            registrationNumber: vehicle.registrationNumber,
            model: vehicle.model ?? null,
            capacity: vehicle.capacity ?? null,
            status: vehicle.status,
          }
        : null,
      driver: driver
        ? {
            id: driver._id,
            name: driver.name ?? "Driver",
            phone: driver.phone ?? null,
            rating: driver.rating ?? null,
            experienceYears: driver.experienceYears ?? null,
          }
        : null,
      live: live
        ? {
            latitude: live.latitude,
            longitude: live.longitude,
            speed: live.speed,
            heading: live.heading,
            accuracyM: live.accuracyM ?? null,
            updatedAt: live.updatedAt,
            tripId: live.tripId ?? null,
          }
        : null,
      trip: trip
        ? {
            id: trip._id,
            status: trip.status,
            direction: trip.direction,
            startTime: trip.startTime,
            endTime: trip.endTime,
            delayMin: trip.delayMin ?? 0,
            progressPct: trip.progressPct ?? 0,
          }
        : null,
    };
  },
});
