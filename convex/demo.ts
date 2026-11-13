import { v } from "convex/values";

import type { Id } from "./_generated/dataModel";
import { mutation } from "./_generated/server";
import { requireAdmin } from "./authz";
import { CAMPUS_COORDINATES, serviceDate } from "./lib";

/**
 * Seeds the college dataset once.
 *
 * Calling it again is a no-op unless `reset` is true, so running it from the UI
 * or a script can never duplicate users, vehicles, routes or trips. Every insert
 * uses the same natural keys the admin mutations validate against.
 */

type StopSeed = readonly [
  name: string,
  landmark: string,
  morningTime: string,
  eveningTime: string,
  latitude: number,
  longitude: number,
  studentsCount: number,
];

const CAMPUS = CAMPUS_COORDINATES;

const routeSeeds: {
  code: string;
  name: string;
  description: string;
  distanceKm: number;
  durationMin: number;
  stops: StopSeed[];
}[] = [
  {
    code: "R-01",
    name: "Whitefield Loop",
    description: "Kadugodi → Hoodi → Brookefield → Marathahalli → Campus",
    distanceKm: 18.4,
    durationMin: 52,
    stops: [
      ["Kadugodi Tree Park", "Opposite Tree Park main gate", "06:45", "17:20", 12.9966, 77.7604, 9],
      ["Seegehalli Gate", "Beside KEB substation", "06:52", "17:27", 13.0065, 77.743, 6],
      ["Hoodi Circle", "Near Hoodi Metro pillar 41", "07:02", "17:36", 12.9916, 77.715, 11],
      ["Brookefield Mall", "Mall service road, north gate", "07:12", "17:44", 12.967, 77.7183, 8],
      ["Marathahalli Bridge", "Under the flyover, bus bay 2", "07:20", "17:52", 12.956, 77.697, 13],
    ],
  },
  {
    code: "R-02",
    name: "Indiranagar Express",
    description: "Domlur → Indiranagar → CMH Road → Old Airport Road → Campus",
    distanceKm: 14.1,
    durationMin: 41,
    stops: [
      ["Domlur Flyover", "Below flyover, airport side", "06:55", "17:25", 12.9609, 77.6387, 7],
      ["Indiranagar 100ft Road", "Near Sony World signal", "07:02", "17:32", 12.9719, 77.6412, 10],
      ["CMH Road", "Opposite Metro station exit B", "07:10", "17:39", 12.981, 77.638, 5],
      ["Old Airport Road", "Near Manipal Hospital gate 3", "07:20", "17:48", 12.947, 77.664, 9],
    ],
  },
  {
    code: "R-03",
    name: "Jayanagar Circuit",
    description: "Jayanagar 4th Block → South End → BTM Layout → Silk Board → Campus",
    distanceKm: 16.8,
    durationMin: 47,
    stops: [
      ["Jayanagar 4th Block", "Near shopping complex bus stop", "06:40", "17:10", 12.9308, 77.5838, 12],
      ["South End Circle", "Beside park entrance", "06:48", "17:18", 12.9412, 77.58, 6],
      ["BTM Layout 2nd Stage", "Near 16th Main water tank", "07:00", "17:28", 12.9165, 77.61, 8],
      ["Silk Board Junction", "Below flyover, service lane", "07:10", "17:38", 12.9172, 77.6229, 7],
    ],
  },
  {
    code: "R-04",
    name: "Hebbal Connector",
    description: "Hebbal → Sahakar Nagar → Kodigehalli → Jakkur → Campus",
    distanceKm: 21.3,
    durationMin: 58,
    stops: [
      ["Hebbal Flyover", "Orion Mall side bus bay", "06:35", "17:05", 13.0358, 77.5912, 8],
      ["Sahakar Nagar", "Near post office junction", "06:45", "17:15", 13.062, 77.596, 11],
      ["Kodigehalli Gate", "Opposite BBMP office", "06:55", "17:24", 13.055, 77.585, 4],
      ["Jakkur Aerodrome", "Near Jakkur lake entrance", "07:05", "17:33", 13.07, 77.61, 5],
    ],
  },
];

const driverSeeds = [
  { name: "Ramesh Kumar", phone: "+91 98450 22114", licence: "KA0120150004821", experience: 11, rating: 4.8, duty: "on_duty" as const, vehicle: 0 },
  { name: "Suresh Naik", phone: "+91 98860 74410", licence: "KA0520170021130", experience: 8, rating: 4.6, duty: "on_duty" as const, vehicle: 1 },
  { name: "Manjunath Gowda", phone: "+91 97400 31882", licence: "KA0320120009845", experience: 14, rating: 4.9, duty: "on_duty" as const, vehicle: 2 },
  { name: "Prakash Reddy", phone: "+91 90190 66402", licence: "KA0420190031276", experience: 6, rating: 4.4, duty: "off_duty" as const, vehicle: 3 },
];

const vehicleSeeds = [
  { busNumber: "Bus 01", registration: "KA 01 MH 4821", model: "Ashok Leyland Sunshine 48", capacity: 48, gps: "GPS-4821-NL", status: "active" as const },
  { busNumber: "Bus 02", registration: "KA 05 AJ 7712", model: "Tata Starbus Ultra 42", capacity: 42, gps: "GPS-7712-NL", status: "active" as const },
  { busNumber: "Bus 03", registration: "KA 03 MB 2290", model: "Ashok Leyland Lynx 52", capacity: 52, gps: "GPS-2290-NL", status: "active" as const },
  { busNumber: "Bus 04", registration: "KA 02 HJ 9104", model: "Tata LP 909 School 36", capacity: 36, gps: "GPS-9104-NL", status: "maintenance" as const },
];

const studentSeeds: {
  name: string;
  rollNo: string;
  department: string;
  year: number;
  route: number;
  stop: number;
  phone: string;
  guardianPhone: string;
  status?: "active" | "inactive";
}[] = [
  { name: "Aarav Menon", rollNo: "22CS041", department: "Computer Science", year: 3, route: 0, stop: 2, phone: "+91 99860 41220", guardianPhone: "+91 98801 44120" },
  { name: "Diya Sharma", rollNo: "23EC118", department: "Electronics", year: 2, route: 0, stop: 0, phone: "+91 97410 88231", guardianPhone: "+91 99020 11234" },
  { name: "Rohan Iyer", rollNo: "21ME076", department: "Mechanical", year: 4, route: 1, stop: 1, phone: "+91 90080 55127", guardianPhone: "+91 98867 22190" },
  { name: "Ananya Rao", rollNo: "22AI009", department: "AI & Data Science", year: 3, route: 2, stop: 0, phone: "+91 98450 66712", guardianPhone: "+91 99640 77120" },
  { name: "Kabir Nair", rollNo: "24CS204", department: "Computer Science", year: 1, route: 3, stop: 1, phone: "+91 88670 22314", guardianPhone: "+91 99000 55871" },
  { name: "Meera Krishnan", rollNo: "22CV032", department: "Civil", year: 3, route: 0, stop: 3, phone: "+91 97400 91230", guardianPhone: "+91 98450 33221" },
  { name: "Arjun Shetty", rollNo: "23EE051", department: "Electrical", year: 2, route: 2, stop: 2, phone: "+91 95350 44871", guardianPhone: "+91 98801 99002" },
  { name: "Sara Fernandes", rollNo: "21CS163", department: "Computer Science", year: 4, route: 1, stop: 0, phone: "+91 99010 67432", guardianPhone: "+91 99860 11002" },
  { name: "Vikram Deshpande", rollNo: "24ME018", department: "Mechanical", year: 1, route: 3, stop: 3, phone: "+91 90190 22876", guardianPhone: "+91 97410 33210", status: "inactive" },
  { name: "Neha Pillai", rollNo: "22BT044", department: "Biotechnology", year: 3, route: 0, stop: 4, phone: "+91 87620 55431", guardianPhone: "+91 99001 23456" },
  { name: "Imran Khan", rollNo: "23CS097", department: "Computer Science", year: 2, route: 2, stop: 3, phone: "+91 99020 78112", guardianPhone: "+91 98460 87654" },
  { name: "Tanvi Gupta", rollNo: "21EC052", department: "Electronics", year: 4, route: 1, stop: 2, phone: "+91 96860 12345", guardianPhone: "+91 99800 44556" },
];

export const seed = mutation({
  args: { reset: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const date = serviceDate();

    const existingMember = await ctx.db
      .query("users")
      .withIndex("by_role_status", (q) => q.eq("role", "student"))
      .first();

    if (existingMember && !args.reset) {
      return { seeded: false as const, reason: "The fleet is already seeded" };
    }

    if (args.reset) {
      // Keep every account that can actually sign in; remove only demo records.
      const accounts = await ctx.db.query("authAccounts").collect();
      const signedInUsers = new Set(accounts.map((account) => account.userId));

      for (const table of ["notifications", "liveLocations", "trips", "routes", "vehicles"] as const) {
        const rows = await ctx.db.query(table).collect();
        for (const row of rows) await ctx.db.delete(row._id);
      }
      const users = await ctx.db.query("users").collect();
      for (const user of users) {
        // Admins are never deleted by a demo reset, even if their session has
        // lapsed; otherwise a reset could lock the college out for good.
        if (user.role !== "admin" && !signedInUsers.has(user._id)) {
          await ctx.db.delete(user._id);
        }
      }
    }

    const now = Date.now();
    const minutesAgo = (minutes: number) => now - minutes * 60_000;

    // 1. Drivers, one per vehicle.
    const driverIds: Record<string, Id<"users">> = {};
    for (const [index, driver] of driverSeeds.entries()) {
      const driverId = await ctx.db.insert("users", {
        name: driver.name,
        email: `${driver.name.toLowerCase().replace(/[^a-z]+/g, ".")}@northline.edu.in`,
        role: "driver",
        collegeId: driver.licence,
        phone: driver.phone,
        licenseNo: driver.licence,
        experienceYears: driver.experience,
        rating: driver.rating,
        duty: driver.duty,
        status: "active",
        joinedOn: "2021-06-01",
      });
      driverIds[driver.licence] = driverId;
    }

    // 2. Vehicles linked to their driver.
    const vehicleIds: Id<"vehicles">[] = [];
    for (const [index, vehicle] of vehicleSeeds.entries()) {
      const driverId = driverIds[driverSeeds[index].licence];
      const vehicleId = await ctx.db.insert("vehicles", {
        busNumber: vehicle.busNumber,
        registrationNumber: vehicle.registration,
        model: vehicle.model,
        capacity: vehicle.capacity,
        gpsDeviceId: vehicle.gps,
        driverId,
        status: vehicle.status,
        lastServiceOn: "2026-10-25",
        insuranceValidTill: "2027-03-31",
      });
      vehicleIds.push(vehicleId);
      await ctx.db.patch(driverId, { assignedVehicleId: vehicleId });
    }

    // 3. Routes with embedded, ordered pickup stops.
    const routeIds: Id<"routes">[] = [];
    const stopIdsByRoute: string[][] = [];
    for (const [index, route] of routeSeeds.entries()) {
      const pickupStops = route.stops.map((stop, stopIndex) => ({
        stopId: `stp_${route.code.toLowerCase().replace("-", "")}_${stopIndex + 1}`,
        name: stop[0],
        landmark: stop[1],
        order: stopIndex + 1,
        morningTime: stop[2],
        eveningTime: stop[3],
        latitude: stop[4],
        longitude: stop[5],
        studentsCount: stop[6],
      }));

      const routeId = await ctx.db.insert("routes", {
        routeName: route.name,
        routeCode: route.code,
        description: route.description,
        pickupStops,
        coordinates: [
          ...pickupStops.map((stop) => ({ latitude: stop.latitude, longitude: stop.longitude })),
          CAMPUS,
        ],
        assignedVehicleId: vehicleIds[index],
        distanceKm: route.distanceKm,
        durationMin: route.durationMin,
        status: "active",
      });

      routeIds.push(routeId);
      stopIdsByRoute.push(pickupStops.map((stop) => stop.stopId));

      await ctx.db.patch(vehicleIds[index], { routeId });
      await ctx.db.patch(driverIds[driverSeeds[index].licence], { assignedRouteId: routeId });
    }

    // 4. Students with their route and pickup stop.
    const studentIds: Id<"users">[] = [];
    for (const [index, student] of studentSeeds.entries()) {
      const studentId = await ctx.db.insert("users", {
        name: student.name,
        email: `${student.name.toLowerCase().replace(/[^a-z]+/g, ".")}@student.northline.edu.in`,
        role: "student",
        collegeId: student.rollNo,
        phone: student.phone,
        guardianPhone: student.guardianPhone,
        department: student.department,
        year: student.year,
        status: student.status ?? "active",
        joinedOn: "2024-08-01",
        assignedRouteId: routeIds[student.route],
        pickupStopId: stopIdsByRoute[student.route][student.stop],
      });
      studentIds.push(studentId);
    }

    // 5. Today's trips, both directions per route.
    const tripStatuses = ["in_transit", "in_transit", "boarding", "cancelled"] as const;
    const tripIds: Id<"trips">[] = [];
    for (const [index, routeId] of routeIds.entries()) {
      const started = tripStatuses[index] === "in_transit";
      const morningTripId = await ctx.db.insert("trips", {
        vehicleId: vehicleIds[index],
        driverId: driverIds[driverSeeds[index].licence],
        routeId,
        startTime: started ? minutesAgo(34 - index * 8) : null,
        endTime: null,
        status: tripStatuses[index],
        lastLocationUpdate: started ? minutesAgo(1) : null,
        date,
        direction: "morning",
        delayMin: index === 0 ? 4 : index === 2 ? 2 : 0,
        studentsOnBoard: started ? 38 - index * 7 : 0,
        capacity: vehicleSeeds[index].capacity,
        progressPct: started ? 64 - index * 12 : 0,
      });
      tripIds.push(morningTripId);

      await ctx.db.insert("trips", {
        vehicleId: vehicleIds[index],
        driverId: driverIds[driverSeeds[index].licence],
        routeId,
        startTime: null,
        endTime: null,
        status: "scheduled",
        lastLocationUpdate: null,
        date,
        direction: "evening",
        delayMin: 0,
        studentsOnBoard: 0,
        capacity: vehicleSeeds[index].capacity,
        progressPct: 0,
      });
    }

    // 6. Completed trips for the history screens.
    for (let day = 1; day <= 5; day += 1) {
      const historicalDate = serviceDate(now - day * 86_400_000);
      const routeIndex = day % routeIds.length;
      await ctx.db.insert("trips", {
        vehicleId: vehicleIds[routeIndex],
        driverId: driverIds[driverSeeds[routeIndex].licence],
        routeId: routeIds[routeIndex],
        startTime: now - day * 86_400_000 - 5 * 3_600_000,
        endTime: now - day * 86_400_000 - 4 * 3_600_000,
        status: "completed",
        lastLocationUpdate: null,
        date: historicalDate,
        direction: day % 2 === 0 ? "evening" : "morning",
        delayMin: day % 3,
        studentsOnBoard: 30 + day,
        capacity: vehicleSeeds[routeIndex].capacity,
        progressPct: 100,
      });
    }

    // 7. One live location document per running vehicle.
    const live = [
      { index: 0, lat: 12.9742, lng: 77.7168, speed: 32, heading: 214, eta: 8, nextStop: 3 },
      { index: 1, lat: 12.9752, lng: 77.6401, speed: 24, heading: 168, eta: 6, nextStop: 2 },
      { index: 2, lat: 12.9312, lng: 77.5833, speed: 0, heading: 90, eta: 4, nextStop: 1 },
    ];
    for (const position of live) {
      await ctx.db.insert("liveLocations", {
        vehicleId: vehicleIds[position.index],
        tripId: tripIds[position.index],
        latitude: position.lat,
        longitude: position.lng,
        speed: position.speed,
        heading: position.heading,
        accuracyM: 12 + position.index * 3,
        nextStopId: stopIdsByRoute[position.index][position.nextStop],
        etaMin: position.eta,
        updatedAt: minutesAgo(1),
      });
    }

    // 8. A few notifications for the preview student.
    const studentId = studentIds[0];
    const notifications = [
      { title: "Bus R-01 is 2 stops away", message: "Your bus crossed Brookefield Mall. Reach Hoodi Circle in about 8 minutes.", type: "route" as const, createdAt: minutesAgo(3), readAt: null },
      { title: "Running 4 minutes late", message: "Heavy traffic near Marathahalli Bridge. The driver reported a short delay.", type: "delay" as const, createdAt: minutesAgo(14), readAt: null },
      { title: "Morning trip started", message: "R-01 Whitefield Loop left Kadugodi Tree Park and is sharing its position.", type: "trip" as const, createdAt: minutesAgo(34), readAt: minutesAgo(20) },
      { title: "Evening departure at 5:20 PM", message: "The return trip leaves the campus main gate at 5:20 PM from bay 3.", type: "route" as const, createdAt: now - 5 * 3_600_000, readAt: minutesAgo(120) },
      { title: "Route R-04 suspended today", message: "Vehicle KA 02 HJ 9104 is under maintenance. Contact the transport desk for an alternate stop.", type: "system" as const, createdAt: now - 9 * 3_600_000, readAt: minutesAgo(300) },
      { title: "Pickup point changed", message: "Hoodi Circle boarding has shifted 40 m towards the metro pillar due to road work.", type: "system" as const, createdAt: now - 26 * 3_600_000, readAt: null },
    ];
    for (const notification of notifications) {
      await ctx.db.insert("notifications", {
        userId: studentId,
        title: notification.title,
        message: notification.message,
        type: notification.type,
        createdAt: notification.createdAt,
        readAt: notification.readAt,
        routeId: routeIds[0],
      });
    }

    return {
      seeded: true as const,
      users: driverSeeds.length + studentSeeds.length,
      vehicles: vehicleSeeds.length,
      routes: routeSeeds.length,
      trips: routeIds.length * 2 + 5,
    };
  },
});
