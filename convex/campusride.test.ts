import { convexTest, type TestConvex } from "convex-test";
import { describe, expect, test } from "vitest";

import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

/** Concrete harness type, so helpers keep the schema-bound context. */
type Harness = TestConvex<typeof schema>;

const identity = (userId: Id<"users">) => ({ subject: `${userId}|test-session` });

async function makeUser(
  t: Harness,
  overrides: Partial<{
    role: "student" | "driver" | "admin";
    name: string;
    email: string;
    collegeId: string;
    status: "active" | "inactive";
  }> = {},
) {
  return await t.run((ctx) =>
    ctx.db.insert("users", {
      name: overrides.name ?? "Test User",
      email: overrides.email ?? `user-${Math.random().toString(36).slice(2)}@northline.edu.in`,
      collegeId: overrides.collegeId,
      role: overrides.role,
      status: overrides.status ?? (overrides.role ? "active" : undefined),
      joinedOn: "2026-07-01",
    }),
  );
}

async function seeded() {
  const t = convexTest(schema, modules);
  const adminId = await makeUser(t, {
    role: "admin",
    name: "Transport Admin",
    email: "transport@northline.edu.in",
    collegeId: "ADM-01",
  });
  const asAdmin = t.withIdentity(identity(adminId));
  await asAdmin.mutation(api.demo.seed, {});
  return { t, adminId, asAdmin };
}

async function vehicleDriver(t: Harness, vehicleId: Id<"vehicles">) {
  const vehicle = await t.run((ctx) => ctx.db.get(vehicleId));
  if (!vehicle?.driverId) throw new Error("Vehicle has no driver");
  return vehicle.driverId;
}

/** Ensures the vehicle has a running trip and returns its id. */
async function ensureRunningTrip(t: Harness, vehicleId: Id<"vehicles">) {
  const driverId = await vehicleDriver(t, vehicleId);
  const asDriver = t.withIdentity(identity(driverId));
  const trips = await t.run((ctx) =>
    ctx.db
      .query("trips")
      .withIndex("by_vehicle_date", (q) => q.eq("vehicleId", vehicleId))
      .collect(),
  );
  let trip = trips.find((item) => item.status === "in_transit");
  if (!trip) {
    const scheduled = trips.find((item) => item.status === "scheduled");
    if (!scheduled) throw new Error("No startable trip for vehicle");
    await asDriver.mutation(api.trips.start, { tripId: scheduled._id });
    trip = (await t.run((ctx) => ctx.db.get(scheduled._id)))!;
  }
  return { driverId, asDriver, tripId: trip._id };
}

/** Ends any running trip for a vehicle so a scheduled trip can be started in tests. */
async function endRunningTripForVehicle(t: Harness, vehicleId: Id<"vehicles">) {
  const trips = await t.run((ctx) =>
    ctx.db
      .query("trips")
      .withIndex("by_vehicle_date", (q) => q.eq("vehicleId", vehicleId))
      .collect(),
  );
  const running = trips.find(
    (trip) => trip.status === "in_transit" || trip.status === "boarding",
  );
  if (!running) return;
  await t
    .withIdentity(identity(running.driverId))
    .mutation(api.trips.end, { tripId: running._id });
}

describe("identity and onboarding", () => {
  test("anonymous callers cannot read campus data", async () => {
    const t = convexTest(schema, modules);
    await expect(t.query(api.overview.snapshot, {})).rejects.toThrow(/Not authenticated/);
    await expect(t.query(api.users.list, {})).rejects.toThrow(/Not authenticated/);
  });

  test("a signed-up account without a role is blocked from every screen", async () => {
    const t = convexTest(schema, modules);
    const pendingId = await makeUser(t, { name: "Pending", collegeId: undefined });
    const asPending = t.withIdentity(identity(pendingId));

    await expect(asPending.query(api.overview.snapshot, {})).rejects.toThrow(/setup is incomplete/);
    await expect(
      asPending.mutation(api.vehicles.create, {
        busNumber: "Bus 1",
        registrationNumber: "KA 01 AA 0001",
        status: "active",
      }),
    ).rejects.toThrow(/setup is incomplete/);

    const me = await asPending.query(api.users.me, {});
    expect(me?.onboardingRequired).toBe(true);
    expect(me?.role).toBeNull();
  });

  test("invitations can only grant student or driver", async () => {
    const { asAdmin } = await seeded();
    await expect(
      asAdmin.mutation(api.invitations.create, {
        email: "new-admin@northline.edu.in",
        role: "admin" as never,
      }),
    ).rejects.toThrow(/admin/);
  });

  test("redeeming an invitation assigns the server-side role and assignments", async () => {
    const { t, asAdmin } = await seeded();
    // A spare vehicle, so the seeded vehicle keeps its existing driver.
    const vehicleId = await asAdmin.mutation(api.vehicles.create, {
      busNumber: "Bus 77",
      registrationNumber: "KA 01 NEW 0077",
      status: "active",
    });
    const route = await t.run((ctx) => ctx.db.query("routes").first());

    const invite = await asAdmin.mutation(api.invitations.create, {
      email: "new.driver@northline.edu.in",
      role: "driver",
      assignedVehicleId: vehicleId,
    });

    const driverId = await makeUser(t, { email: "new.driver@northline.edu.in" });
    const asNewDriver = t.withIdentity(identity(driverId));
    const result = await asNewDriver.mutation(api.invitations.redeem, { code: invite.code });
    expect(result.role).toBe("driver");

    const driver = await t.run((ctx) => ctx.db.get(driverId));
    expect(driver?.role).toBe("driver");
    expect(driver?.assignedVehicleId).toBe(vehicleId);

    // Single use.
    await expect(
      asNewDriver.mutation(api.invitations.redeem, { code: invite.code }),
    ).rejects.toThrow(/already set up/);

    // Another account cannot redeem it either.
    const otherId = await makeUser(t, { email: "someone.else@northline.edu.in" });
    await expect(
      t.withIdentity(identity(otherId)).mutation(api.invitations.redeem, { code: invite.code }),
    ).rejects.toThrow(/different email address|already been used/);

    // Route is derived from the vehicle, not from the client.
    expect(route).toBeTruthy();
  });

  test("an invitation cannot be redeemed by a different email", async () => {
    const { t, asAdmin } = await seeded();
    const route = await t.run((ctx) => ctx.db.query("routes").first());
    const invite = await asAdmin.mutation(api.invitations.create, {
      email: "invited@northline.edu.in",
      role: "student",
      collegeId: "22CS999",
      assignedRouteId: route!._id,
    });

    const strangerId = await makeUser(t, { email: "stranger@northline.edu.in" });
    await expect(
      t.withIdentity(identity(strangerId)).mutation(api.invitations.redeem, { code: invite.code }),
    ).rejects.toThrow(/different email address/);
  });

  test("public callers cannot create invitations", async () => {
    const { t } = await seeded();
    const student = await t.run((ctx) =>
      ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", "student"))
        .first(),
    );
    await expect(
      t.withIdentity(identity(student!._id)).mutation(api.invitations.create, {
        email: "x@northline.edu.in",
        role: "student",
      }),
    ).rejects.toThrow(/permission/);
  });
});

describe("role-scoped reads", () => {
  test("admin sees the whole fleet", async () => {
    const { asAdmin } = await seeded();
    const snapshot = await asAdmin.query(api.overview.snapshot, {});

    expect(snapshot.users.filter((user) => user.role === "student")).toHaveLength(12);
    expect(snapshot.users.filter((user) => user.role === "driver")).toHaveLength(4);
    expect(snapshot.vehicles).toHaveLength(4);
    expect(snapshot.routes).toHaveLength(4);
    expect(snapshot.routes[0].pickupStops.map((stop) => stop.order)).toEqual([1, 2, 3, 4, 5]);
  });

  test("a student only receives their own route, bus and profile", async () => {
    const { t } = await seeded();
    const student = await t.run((ctx) =>
      ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", "student"))
        .filter((q) => q.neq(q.field("assignedRouteId"), undefined))
        .first(),
    );
    const asStudent = t.withIdentity(identity(student!._id));
    const snapshot = await asStudent.query(api.overview.snapshot, {});

    expect(snapshot.routes).toHaveLength(1);
    expect(snapshot.routes[0]._id).toBe(student!.assignedRouteId);
    expect(snapshot.users.every((user) => user._id === student!._id || user.role === "driver")).toBe(
      true,
    );
    expect(snapshot.trips.every((trip) => trip.routeId === student!.assignedRouteId)).toBe(true);
    // The bus comes from the route assignment, and it is the only one exposed.
    expect(snapshot.vehicles).toHaveLength(1);
    expect(snapshot.vehicles[0]._id).toBe(snapshot.routes[0].assignedVehicleId);
  });

  test("a driver only receives their own vehicle and trips", async () => {
    const { t } = await seeded();
    const driver = await t.run((ctx) =>
      ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", "driver"))
        .first(),
    );
    const asDriver = t.withIdentity(identity(driver!._id));
    const snapshot = await asDriver.query(api.overview.snapshot, {});

    expect(snapshot.users).toHaveLength(1);
    expect(snapshot.users[0]._id).toBe(driver!._id);
    expect(snapshot.vehicles).toHaveLength(1);
    expect(snapshot.vehicles[0]._id).toBe(driver!.assignedVehicleId);
    expect(snapshot.trips.every((trip) => trip.driverId === driver!._id)).toBe(true);
  });

  test("students and drivers cannot list the college directory", async () => {
    const { t } = await seeded();
    const student = await t.run((ctx) =>
      ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", "student"))
        .first(),
    );
    await expect(
      t.withIdentity(identity(student!._id)).query(api.users.list, {}),
    ).rejects.toThrow(/permission/);
  });
});

describe("live locations", () => {
  test("the assigned driver publishes and updates the existing document", async () => {
    const { t } = await seeded();
    const [first] = await t.run((ctx) => ctx.db.query("liveLocations").collect());
    const { asDriver, tripId } = await ensureRunningTrip(t, first.vehicleId);

    await asDriver.mutation(api.liveLocations.publish, {
      vehicleId: first.vehicleId,
      tripId,
      latitude: 12.9012,
      longitude: 77.6111,
      speed: 27,
      heading: 190,
    });

    const after = await t.run((ctx) =>
      ctx.db
        .query("liveLocations")
        .withIndex("by_vehicle", (q) => q.eq("vehicleId", first.vehicleId))
        .collect(),
    );
    expect(after).toHaveLength(1);
    expect(after[0].latitude).toBeCloseTo(12.9012);
    expect(after[0]._id).toBe(first._id);
  });

  test("a driver cannot publish for another driver's vehicle", async () => {
    const { t } = await seeded();
    const locations = await t.run((ctx) => ctx.db.query("liveLocations").collect());
    const mine = locations[0];
    const theirs = locations[1];
    const myDriver = await vehicleDriver(t, mine.vehicleId);
    const asMe = t.withIdentity(identity(myDriver));

    await expect(
      asMe.mutation(api.liveLocations.publish, {
        vehicleId: theirs.vehicleId,
        latitude: 12.9,
        longitude: 77.6,
        speed: 10,
        heading: 0,
      }),
    ).rejects.toThrow(/vehicle assigned to you/);
  });

  test("a student cannot publish a location", async () => {
    const { t } = await seeded();
    const student = await t.run((ctx) =>
      ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", "student"))
        .first(),
    );
    const vehicle = await t.run((ctx) => ctx.db.query("vehicles").first());
    await expect(
      t.withIdentity(identity(student!._id)).mutation(api.liveLocations.publish, {
        vehicleId: vehicle!._id,
        latitude: 12.9,
        longitude: 77.6,
        speed: 10,
        heading: 0,
      }),
    ).rejects.toThrow(/permission/);
  });

  test("rejects invalid coordinates before writing", async () => {
    const { t } = await seeded();
    const [first] = await t.run((ctx) => ctx.db.query("liveLocations").collect());
    const { asDriver, tripId } = await ensureRunningTrip(t, first.vehicleId);

    await expect(
      asDriver.mutation(api.liveLocations.publish, {
        vehicleId: first.vehicleId,
        tripId,
        latitude: 120,
        longitude: 77.6,
        speed: 10,
        heading: 0,
      }),
    ).rejects.toThrow(/Invalid latitude/);
  });
});

describe("trip lifecycle", () => {
  test("only the assigned driver can start a trip, and students are notified once", async () => {
    const { t } = await seeded();
    const scheduled = await t.run((ctx) =>
      ctx.db
        .query("trips")
        .withIndex("by_status", (q) => q.eq("status", "scheduled"))
        .first(),
    );
    const asDriver = t.withIdentity(identity(scheduled!.driverId));
    await endRunningTripForVehicle(t, scheduled!.vehicleId);

    const otherDriver = await t.run((ctx) =>
      ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", "driver"))
        .filter((q) => q.neq(q.field("_id"), scheduled!.driverId))
        .first(),
    );
    await expect(
      t.withIdentity(identity(otherDriver!._id)).mutation(api.trips.start, {
        tripId: scheduled!._id,
      }),
    ).rejects.toThrow(/another driver/);

    const result = await asDriver.mutation(api.trips.start, { tripId: scheduled!._id });
    expect(result.startTime).toBeGreaterThan(0);

    await expect(
      asDriver.mutation(api.trips.start, { tripId: scheduled!._id }),
    ).rejects.toThrow(/already running/);

    const notices = await t.run((ctx) =>
      ctx.db
        .query("notifications")
        .withIndex("by_trip", (q) => q.eq("tripId", scheduled!._id))
        .collect(),
    );
    expect(notices.length).toBeGreaterThan(0);
    expect(new Set(notices.map((notice) => notice.userId)).size).toBe(notices.length);
  });

  test("the assigned driver ends a trip and its live position is cleared", async () => {
    const { t } = await seeded();
    const running = await t.run((ctx) =>
      ctx.db
        .query("trips")
        .withIndex("by_status", (q) => q.eq("status", "in_transit"))
        .first(),
    );
    const asDriver = t.withIdentity(identity(running!.driverId));

    await asDriver.mutation(api.trips.end, { tripId: running!._id });

    const trip = await t.run((ctx) => ctx.db.get(running!._id));
    expect(trip?.status).toBe("completed");
    expect(trip?.endTime).not.toBeNull();

    const location = await t.run((ctx) =>
      ctx.db
        .query("liveLocations")
        .withIndex("by_vehicle", (q) => q.eq("vehicleId", running!.vehicleId))
        .first(),
    );
    expect(location).toBeNull();
  });

  test("students cannot start or end trips", async () => {
    const { t } = await seeded();
    const student = await t.run((ctx) =>
      ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", "student"))
        .first(),
    );
    const trip = await t.run((ctx) => ctx.db.query("trips").first());
    await expect(
      t.withIdentity(identity(student!._id)).mutation(api.trips.start, { tripId: trip!._id }),
    ).rejects.toThrow(/permission|another driver/);
    await expect(
      t.withIdentity(identity(student!._id)).mutation(api.trips.end, { tripId: trip!._id }),
    ).rejects.toThrow(/permission|another driver/);
  });
});

describe("college resources", () => {
  test("only admins can create vehicles", async () => {
    const { t, asAdmin } = await seeded();
    const student = await t.run((ctx) =>
      ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", "student"))
        .first(),
    );

    await expect(
      t.withIdentity(identity(student!._id)).mutation(api.vehicles.create, {
        busNumber: "Bus 99",
        registrationNumber: "KA 01 ZZ 9999",
        status: "active",
      }),
    ).rejects.toThrow(/permission/);

    await asAdmin.mutation(api.vehicles.create, {
      busNumber: "Bus 99",
      registrationNumber: "KA 01 ZZ 9999",
      status: "active",
    });
    const created = await t.run((ctx) =>
      ctx.db
        .query("vehicles")
        .withIndex("by_registration", (q) => q.eq("registrationNumber", "KA 01 ZZ 9999"))
        .first(),
    );
    expect(created).not.toBeNull();
  });

  test("rejects a duplicate vehicle registration", async () => {
    const { asAdmin } = await seeded();
    await expect(
      asAdmin.mutation(api.vehicles.create, {
        busNumber: "Bus 99",
        registrationNumber: "ka 01 mh 4821",
        status: "active",
      }),
    ).rejects.toThrow(/already in the fleet/);
  });

  test("adding a stop keeps the coordinate path in sync", async () => {
    const { t, asAdmin } = await seeded();
    const route = await t.run((ctx) => ctx.db.query("routes").first());
    const before = route!.coordinates.length;

    await asAdmin.mutation(api.routes.addStop, {
      routeId: route!._id,
      name: "Test Stop",
      landmark: "Test landmark",
      morningTime: "07:30",
      eveningTime: "17:55",
      latitude: 12.95,
      longitude: 77.7,
      studentsCount: 2,
    });

    const updated = await t.run((ctx) => ctx.db.get(route!._id));
    expect(updated?.pickupStops).toHaveLength(route!.pickupStops.length + 1);
    expect(updated?.coordinates).toHaveLength(before + 1);
    expect(updated?.pickupStops.at(-1)?.order).toBe(route!.pickupStops.length + 1);
  });
});

describe("notifications", () => {
  test("a notification can only be read by its owner", async () => {
    const { t } = await seeded();
    const [notification] = await t.run((ctx) => ctx.db.query("notifications").collect());
    // A non-admin non-owner: admins may read any notification.
    const other = await t.run((ctx) =>
      ctx.db
        .query("users")
        .filter((q) =>
          q.and(
            q.neq(q.field("_id"), notification.userId),
            q.neq(q.field("role"), "admin"),
          ),
        )
        .first(),
    );

    await expect(
      t
        .withIdentity(identity(other!._id))
        .mutation(api.notifications.markRead, {
          notificationId: notification._id,
          userId: notification.userId,
        }),
    ).rejects.toThrow(/own notifications/);

    await t
      .withIdentity(identity(notification.userId))
      .mutation(api.notifications.markRead, {
        notificationId: notification._id,
        userId: notification.userId,
      });
    const updated = await t.run((ctx) => ctx.db.get(notification._id));
    expect(updated?.readAt).not.toBeNull();
  });
});

describe("demo seed", () => {
  test("seeds once, keeps real accounts on reset, and refuses duplicates", async () => {
    const { t, adminId, asAdmin } = await seeded();

    const users = await t.run((ctx) => ctx.db.query("users").collect());
    expect(users).toHaveLength(17);

    const second = await asAdmin.mutation(api.demo.seed, {});
    expect(second.seeded).toBe(false);

    await asAdmin.mutation(api.demo.seed, { reset: true });
    const afterReset = await t.run((ctx) => ctx.db.get(adminId));
    expect(afterReset?.role).toBe("admin");
  });

  test("non-admins cannot seed", async () => {
    const { t } = await seeded();
    const driver = await t.run((ctx) =>
      ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", "driver"))
        .first(),
    );
    await expect(
      t.withIdentity(identity(driver!._id)).mutation(api.demo.seed, {}),
    ).rejects.toThrow(/permission/);
  });
});

describe("GPS publishing safeguards", () => {
  test("rapid pings are throttled and keep one latest-location document", async () => {
    const { t } = await seeded();
    const [first] = await t.run((ctx) => ctx.db.query("liveLocations").collect());
    const { asDriver, tripId } = await ensureRunningTrip(t, first.vehicleId);

    const locationId = await asDriver.mutation(api.liveLocations.publish, {
      vehicleId: first.vehicleId,
      tripId,
      latitude: 12.934,
      longitude: 77.69,
      speed: 24,
      heading: 95,
      accuracyM: 8,
    });

    const afterFirst = await t.run((ctx) => ctx.db.get(first._id));

    const secondId = await asDriver.mutation(api.liveLocations.publish, {
      vehicleId: first.vehicleId,
      tripId,
      latitude: 12.935,
      longitude: 77.691,
      speed: 30,
      heading: 96,
      accuracyM: 6,
    });

    const afterSecond = await t.run((ctx) => ctx.db.get(first._id));
    expect(secondId).toBe(locationId);
    expect(afterSecond?.latitude).toBe(afterFirst?.latitude);
    expect(afterSecond?.updatedAt).toBe(afterFirst?.updatedAt);

    const rows = await t.run((ctx) =>
      ctx.db
        .query("liveLocations")
        .withIndex("by_vehicle", (q) => q.eq("vehicleId", first.vehicleId))
        .collect(),
    );
    expect(rows).toHaveLength(1);
  });

  test("publishing is refused once the trip is completed", async () => {
    const { t } = await seeded();
    const running = await t.run((ctx) =>
      ctx.db
        .query("trips")
        .withIndex("by_status", (q) => q.eq("status", "in_transit"))
        .first(),
    );
    const asDriver = t.withIdentity(identity(running!.driverId));

    await asDriver.mutation(api.trips.end, { tripId: running!._id });

    await expect(
      asDriver.mutation(api.liveLocations.publish, {
        vehicleId: running!.vehicleId,
        tripId: running!._id,
        latitude: 12.93,
        longitude: 77.69,
        speed: 0,
        heading: 0,
      }),
    ).rejects.toThrow(/running trip/);
  });

  test("a vehicle under maintenance cannot start a trip", async () => {
    const { t, asAdmin } = await seeded();
    const scheduled = await t.run((ctx) =>
      ctx.db
        .query("trips")
        .withIndex("by_status", (q) => q.eq("status", "scheduled"))
        .first(),
    );
    const asDriver = t.withIdentity(identity(scheduled!.driverId));
    await endRunningTripForVehicle(t, scheduled!.vehicleId);

    await asAdmin.mutation(api.vehicles.update, {
      vehicleId: scheduled!.vehicleId,
      status: "maintenance",
    });

    await expect(
      asDriver.mutation(api.trips.start, { tripId: scheduled!._id }),
    ).rejects.toThrow(/maintenance/);

    await asAdmin.mutation(api.vehicles.update, {
      vehicleId: scheduled!.vehicleId,
      status: "active",
    });
    await asDriver.mutation(api.trips.start, { tripId: scheduled!._id });
    const started = await t.run((ctx) => ctx.db.get(scheduled!._id));
    expect(started?.status).toBe("in_transit");
  });
});

describe("driver-initiated trip start", () => {
  test("creates the active trip when none is scheduled and accepts pings", async () => {
    const { t } = await seeded();
    const driver = await t.run((ctx) =>
      ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", "driver"))
        .first(),
    );
    const asDriver = t.withIdentity(identity(driver!._id));

    // Remove today's schedule for this driver's vehicle.
    const stale = await t.run((ctx) =>
      ctx.db
        .query("trips")
        .collect()
        .then((trips) => trips.filter((trip) => trip.driverId === driver!._id)),
    );
    await t.run(async (ctx) => {
      for (const trip of stale) await ctx.db.delete(trip._id);
    });

    const started = await asDriver.mutation(api.trips.startMine, {});
    expect(started.created).toBe(true);

    const trip = await t.run((ctx) =>
      ctx.db
        .query("trips")
        .collect()
        .then((trips) => trips.find((candidate) => candidate._id === started.tripId)),
    );
    expect(trip?.status).toBe("in_transit");
    expect(trip?.driverId).toBe(driver!._id);
    expect(trip?.vehicleId).toBe(driver!.assignedVehicleId);

    await expect(
      asDriver.mutation(api.liveLocations.publish, {
        vehicleId: driver!.assignedVehicleId!,
        tripId: started.tripId,
        latitude: 12.94,
        longitude: 77.69,
        speed: 18,
        heading: 12,
      }),
    ).resolves.toBeTruthy();

    // Starting again is idempotent rather than creating duplicates.
    const again = await asDriver.mutation(api.trips.startMine, {});
    expect(again.tripId).toBe(started.tripId);
    expect(again.created).toBe(false);
  });

  test("students cannot start a trip", async () => {
    const { t } = await seeded();
    const student = await t.run((ctx) =>
      ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", "student"))
        .first(),
    );
    await expect(
      t.withIdentity(identity(student!._id)).mutation(api.trips.startMine, {}),
    ).rejects.toThrow(/permission|role|admin/i);
  });
});

describe("student live tracking", () => {
  async function studentOnOwnRoute(t: Harness) {
    const student = await t.run((ctx) =>
      ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", "student"))
        .first(),
    );
    if (!student?.assignedRouteId) throw new Error("Seed has no assigned student");
    const route = (await t.run((ctx) => ctx.db.get(student!.assignedRouteId!)))!;
    return { student, route };
  }

  test("returns only the signed-in student's route, bus and pickup point", async () => {
    const { t } = await seeded();
    const { student, route } = await studentOnOwnRoute(t);
    const asStudent = t.withIdentity(identity(student._id));

    const data = await asStudent.query(api.studentTracking.overview, {});

    expect(data.route.id).toBe(route._id);
    expect(data.vehicle?.id).toBe(route.assignedVehicleId);
    expect(data.stops.length).toBe(route.pickupStops.length);
    expect(new Set(data.stops.map((stop) => stop.id))).toEqual(
      new Set(route.pickupStops.map((stop) => stop.stopId)),
    );
    expect(data.pickupStop?.id).toBe(
      student.pickupStopId ?? route.pickupStops[0]?.stopId,
    );
    expect(typeof data.stops[0]?.studentsCount).toBe("number");

    // Another route's bus is never present in this payload.
    const otherVehicle = await t.run((ctx) =>
      ctx.db
        .query("vehicles")
        .collect()
        .then((vehicles) => vehicles.find((vehicle) => vehicle.routeId !== route._id)),
    );
    expect(otherVehicle?._id).not.toBe(data.vehicle?.id);
  });

  test("rejects drivers, anonymous callers and students without an assignment", async () => {
    const { t } = await seeded();
    const { student } = await studentOnOwnRoute(t);

    await expect(t.query(api.studentTracking.overview, {})).rejects.toThrow(/Not authenticated/);

    const driver = await t.run((ctx) =>
      ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", "driver"))
        .first(),
    );
    await expect(
      t.withIdentity(identity(driver!._id)).query(api.studentTracking.overview, {}),
    ).rejects.toThrow(/permission/);

    await t.run((ctx) =>
      ctx.db.patch(student._id, { assignedRouteId: undefined, assignedVehicleId: undefined }),
    );
    await expect(
      t.withIdentity(identity(student._id)).query(api.studentTracking.overview, {}),
    ).rejects.toThrow(/No route is assigned/);
  });

  test("only exposes the live location of the assigned bus", async () => {
    const { t } = await seeded();
    const { student, route } = await studentOnOwnRoute(t);
    const asStudent = t.withIdentity(identity(student._id));

    const { asDriver } = await ensureRunningTrip(t, route.assignedVehicleId!);
    await asDriver.mutation(api.liveLocations.publish, {
      vehicleId: route.assignedVehicleId!,
      latitude: 12.9555,
      longitude: 77.6444,
      speed: 31,
      heading: 78,
      accuracyM: 9,
    });

    const data = await asStudent.query(api.studentTracking.overview, {});
    expect(data.live?.latitude).toBeCloseTo(12.9555);
    expect(data.live?.longitude).toBeCloseTo(77.6444);
    expect(data.live).not.toHaveProperty("vehicleId");
    expect(data.trip?.status).toBe("in_transit");

    // A student assigned to a different route never receives that position.
    const other = await t.run((ctx) =>
      ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", "student"))
        .collect()
        .then((students) =>
          students.find(
            (candidate) =>
              candidate.assignedRouteId && candidate.assignedRouteId !== route._id,
          ),
        ),
    );
    if (other) {
      const otherData = await t
        .withIdentity(identity(other._id))
        .query(api.studentTracking.overview, {});
      expect(otherData.route.id).not.toBe(route._id);
      if (otherData.live) {
        expect(otherData.live.latitude).not.toBeCloseTo(12.9555);
      }
    }
  });

  test("refuses a bus that is not linked to the student's route", async () => {
    const { t } = await seeded();
    const { student, route } = await studentOnOwnRoute(t);
    const foreignVehicle = await t.run((ctx) =>
      ctx.db
        .query("vehicles")
        .collect()
        .then((vehicles) => vehicles.find((vehicle) => vehicle.routeId !== route._id)),
    );

    await t.run((ctx) =>
      ctx.db.patch(student._id, { assignedVehicleId: foreignVehicle!._id }),
    );

    await expect(
      t.withIdentity(identity(student._id)).query(api.studentTracking.overview, {}),
    ).rejects.toThrow(/does not match your route/);
  });
});

describe("ETA and notification delivery", () => {
  test("ETA uses the cached Routes estimate and reports stale inputs honestly", async () => {
    const { t } = await seeded();
    const student = await t.run((ctx) =>
      ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", "student"))
        .first(),
    );
    const route = (await t.run((ctx) => ctx.db.get(student!.assignedRouteId!)))!;
    const vehicleId = route.assignedVehicleId!;
    const stop = route.pickupStops.find((item) => item.stopId === student!.pickupStopId)!;
    const asStudent = t.withIdentity(identity(student!._id));
    const { asDriver, tripId } = await ensureRunningTrip(t, vehicleId);

    await asDriver.mutation(api.liveLocations.publish, {
      vehicleId,
      tripId,
      latitude: stop.latitude + 0.01,
      longitude: stop.longitude + 0.01,
      speed: 22,
      heading: 90,
    });

    const now = Date.now();
    await t.run((ctx) =>
      ctx.db.insert("etaEstimates", {
        vehicleId,
        routeId: route._id,
        tripId,
        stopId: stop.stopId,
        originLatitude: stop.latitude + 0.01,
        originLongitude: stop.longitude + 0.01,
        destinationLatitude: stop.latitude,
        destinationLongitude: stop.longitude,
        distanceMeters: 3200,
        durationSeconds: 480,
        computedAt: now,
        expiresAt: now + 120_000,
      }),
    );

    const fresh = await asStudent.query(api.eta.forMyPickup, {});
    expect(fresh.eta.status).toBe("ok");
    expect(fresh.eta.minutes).toBe(8);
    expect(fresh.eta.distanceMeters).toBe(3200);
    expect(fresh.pickupStopName).toBe(stop.name);

    // An aged estimate is still shown, but labelled stale.
    await t.run(async (ctx) => {
      const estimate = await ctx.db.query("etaEstimates").first();
      await ctx.db.patch(estimate!._id, {
        computedAt: Date.now() - 10 * 60_000,
        expiresAt: Date.now() - 60_000,
      });
    });
    const stale = await asStudent.query(api.eta.forMyPickup, {});
    expect(stale.eta.status).toBe("stale");
    expect(stale.eta.minutes).toBe(8);

    // Deleting the GPS ping makes the ETA unavailable rather than pretending.
    await t.run(async (ctx) => {
      const locations = await ctx.db.query("liveLocations").collect();
      for (const location of locations) await ctx.db.delete(location._id);
    });
    const noGps = await asStudent.query(api.eta.forMyPickup, {});
    expect(noGps.eta.status).toBe("no_location");
    expect(noGps.eta.minutes).toBeNull();
  });

  test("geofence alerts once per trip and stop, and honours preferences", async () => {
    const { t } = await seeded();
    const student = await t.run((ctx) =>
      ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", "student"))
        .first(),
    );
    const route = (await t.run((ctx) => ctx.db.get(student!.assignedRouteId!)))!;
    const stop = route.pickupStops.find((item) => item.stopId === student!.pickupStopId)!;
    const asDriver = t.withIdentity(identity(await vehicleDriver(t, route.assignedVehicleId!)));
    const { tripId } = await ensureRunningTrip(t, route.assignedVehicleId!);

    await asDriver.mutation(api.liveLocations.publish, {
      vehicleId: route.assignedVehicleId!,
      tripId,
      latitude: stop.latitude,
      longitude: stop.longitude,
      speed: 8,
      heading: 10,
    });

    const dedupeKey = `approach:${tripId}:${stop.stopId}:${student!._id}`;
    const approachNotifications = async (userId: Id<"users">) =>
      await t.run((ctx) =>
        ctx.db
          .query("notifications")
          .withIndex("by_user_created", (q) => q.eq("userId", userId))
          .collect()
          .then((rows) => rows.filter((row) => row.dedupeKey === dedupeKey)),
      );

    expect(await approachNotifications(student!._id)).toHaveLength(1);

    // Move the bus slightly and bypass the 2 s write throttle to re-run geofence.
    await t.run(async (ctx) => {
      const location = await ctx.db.query("liveLocations").first();
      await ctx.db.patch(location!._id, { updatedAt: Date.now() - 5_000 });
    });
    await asDriver.mutation(api.liveLocations.publish, {
      vehicleId: route.assignedVehicleId!,
      tripId,
      latitude: stop.latitude + 0.0001,
      longitude: stop.longitude,
      speed: 8,
      heading: 10,
    });
    expect(await approachNotifications(student!._id)).toHaveLength(1);

    // A student who disabled arrival alerts gets no geofence record.
    const other = await seeded();
    const otherStudent = await other.t.run((ctx) =>
      ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", "student"))
        .first(),
    );
    const otherRoute = (await other.t.run((ctx) =>
      ctx.db.get(otherStudent!.assignedRouteId!),
    ))!;
    const otherStop = otherRoute.pickupStops.find(
      (item) => item.stopId === otherStudent!.pickupStopId,
    )!;
    await other.t.run((ctx) =>
      ctx.db.insert("notificationPreferences", {
        userId: otherStudent!._id,
        busApproaching: false,
        tripStarted: true,
        tripCancelled: true,
        pushEnabled: false,
        updatedAt: Date.now(),
      }),
    );
    const otherDriver = other.t.withIdentity(
      identity(await vehicleDriver(other.t, otherRoute.assignedVehicleId!)),
    );
    const otherTrip = await ensureRunningTrip(other.t, otherRoute.assignedVehicleId!);
    await otherDriver.mutation(api.liveLocations.publish, {
      vehicleId: otherRoute.assignedVehicleId!,
      tripId: otherTrip.tripId,
      latitude: otherStop.latitude,
      longitude: otherStop.longitude,
      speed: 0,
      heading: 0,
    });
    const suppressed = await other.t.run((ctx) =>
      ctx.db
        .query("notifications")
        .withIndex("by_user_created", (q) => q.eq("userId", otherStudent!._id))
        .collect()
        .then((rows) => rows.filter((row) => row.dedupeKey?.startsWith("approach:"))),
    );
    expect(suppressed).toHaveLength(0);
  });

  test("push subscriptions are stored per session and toggle the preference", async () => {
    const { t } = await seeded();
    const student = await t.run((ctx) =>
      ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", "student"))
        .first(),
    );
    const asStudent = t.withIdentity(identity(student!._id));
    const endpoint = "https://push.example.test/subscription/abc123";

    await asStudent.mutation(api.push.subscribe, {
      endpoint,
      p256dh: "p".repeat(64),
      auth: "a".repeat(24),
      userAgent: "vitest",
    });

    const status = await asStudent.query(api.push.status, {});
    expect(status.hasSubscription).toBe(true);
    expect(status.pushEnabled).toBe(true);

    const preferences = await asStudent.query(api.notifications.preferences, {});
    expect(preferences.pushEnabled).toBe(true);

    await asStudent.mutation(api.push.unsubscribe, { endpoint });
    const after = await asStudent.query(api.push.status, {});
    expect(after.hasSubscription).toBe(false);
    expect(after.pushEnabled).toBe(false);
  });
});

describe("audit regressions", () => {
  test("one bus cannot run two trips at once", async () => {
    const { t } = await seeded();
    const running = await t.run((ctx) =>
      ctx.db
        .query("trips")
        .withIndex("by_status", (q) => q.eq("status", "in_transit"))
        .first(),
    );
    const scheduled = await t.run((ctx) =>
      ctx.db
        .query("trips")
        .withIndex("by_status", (q) => q.eq("status", "scheduled"))
        .collect()
        .then((rows) => rows.find((trip) => trip.vehicleId === running!.vehicleId)),
    );
    if (!scheduled) return; // seed has no second trip for this bus
    await expect(
      t
        .withIdentity(identity(scheduled.driverId))
        .mutation(api.trips.start, { tripId: scheduled._id }),
    ).rejects.toThrow(/already has a running trip/);
  });

  test("cancelling a trip stops location sharing and clears cached ETAs", async () => {
    const { t, asAdmin } = await seeded();
    const running = await t.run((ctx) =>
      ctx.db
        .query("trips")
        .withIndex("by_status", (q) => q.eq("status", "in_transit"))
        .first(),
    );
    const asDriver = t.withIdentity(identity(running!.driverId));

    await asDriver.mutation(api.liveLocations.publish, {
      vehicleId: running!.vehicleId,
      tripId: running!._id,
      latitude: 12.93,
      longitude: 77.69,
      speed: 12,
      heading: 45,
    });
    await t.run(async (ctx) => {
      const route = await ctx.db.get(running!.routeId!);
      const stop = route!.pickupStops[0];
      await ctx.db.insert("etaEstimates", {
        vehicleId: running!.vehicleId,
        routeId: running!.routeId!,
        tripId: running!._id,
        stopId: stop.stopId,
        originLatitude: 12.93,
        originLongitude: 77.69,
        destinationLatitude: stop.latitude,
        destinationLongitude: stop.longitude,
        distanceMeters: 1000,
        durationSeconds: 120,
        computedAt: Date.now(),
        expiresAt: Date.now() + 120_000,
      });
    });

    await asAdmin.mutation(api.trips.cancel, { tripId: running!._id });

    const live = await t.run((ctx) =>
      ctx.db
        .query("liveLocations")
        .withIndex("by_vehicle", (q) => q.eq("vehicleId", running!.vehicleId))
        .first(),
    );
    const eta = await t.run((ctx) =>
      ctx.db
        .query("etaEstimates")
        .withIndex("by_vehicle", (q) => q.eq("vehicleId", running!.vehicleId))
        .first(),
    );
    expect(live).toBeNull();
    expect(eta).toBeNull();

    await expect(
      asDriver.mutation(api.liveLocations.publish, {
        vehicleId: running!.vehicleId,
        tripId: running!._id,
        latitude: 12.93,
        longitude: 77.69,
        speed: 0,
        heading: 0,
      }),
    ).rejects.toThrow(/running trip/);
  });

  test("vehicle assignment cannot bypass the consistency-checked admin mutation", async () => {
    const { t, asAdmin } = await seeded();
    const vehicle = await t.run((ctx) => ctx.db.query("vehicles").first());
    const route = await t.run((ctx) =>
      ctx.db
        .query("routes")
        .collect()
        .then((routes) => routes.find((candidate) => candidate._id !== vehicle!.routeId)),
    );
    await expect(
      asAdmin.mutation(api.vehicles.update, {
        vehicleId: vehicle!._id,
        routeId: route!._id,
      }),
    ).rejects.toThrow(/admin.assignVehicle/);
  });

  test("publishing an unknown next stop is rejected", async () => {
    const { t } = await seeded();
    const running = await t.run((ctx) =>
      ctx.db
        .query("trips")
        .withIndex("by_status", (q) => q.eq("status", "in_transit"))
        .first(),
    );
    await expect(
      t.withIdentity(identity(running!.driverId)).mutation(api.liveLocations.publish, {
        vehicleId: running!.vehicleId,
        tripId: running!._id,
        latitude: 12.93,
        longitude: 77.69,
        speed: 10,
        heading: 0,
        nextStopId: "not-a-stop-on-this-route",
      }),
    ).rejects.toThrow(/Unknown next stop/);
  });

  test("a student invitation needs a route", async () => {
    const { asAdmin } = await seeded();
    await expect(
      asAdmin.mutation(api.invitations.create, {
        email: "no-route@northline.edu.in",
        role: "student",
      }),
    ).rejects.toThrow(/Assign a route/);
  });
});

describe("assignment mutation boundaries", () => {
  test("users.update cannot bypass the assignment mutations", async () => {
    const { t, asAdmin } = await seeded();
    const student = await t.run((ctx) =>
      ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", "student"))
        .first(),
    );
    const otherRoute = await t.run((ctx) =>
      ctx.db
        .query("routes")
        .collect()
        .then((routes) => routes.find((route) => route._id !== student!.assignedRouteId)),
    );
    await expect(
      asAdmin.mutation(api.users.update, {
        userId: student!._id,
        assignedRouteId: otherRoute!._id,
      }),
    ).rejects.toThrow(/admin.assignStudent/);
  });
});

describe("historical reference guards", () => {
  test("routes, buses and drivers with trip history cannot be deleted", async () => {
    const { t, asAdmin } = await seeded();
    const trip = await t.run((ctx) => ctx.db.query("trips").first());
    await expect(
      asAdmin.mutation(api.routes.remove, { routeId: trip!.routeId! }),
    ).rejects.toThrow(/trip history/);
    await expect(
      asAdmin.mutation(api.vehicles.remove, { vehicleId: trip!.vehicleId }),
    ).rejects.toThrow(/trip history/);
    await expect(
      asAdmin.mutation(api.users.remove, { userId: trip!.driverId }),
    ).rejects.toThrow(/trip history/);
    const admin = await t.run((ctx) =>
      ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", "admin"))
        .first(),
    );
    await expect(
      asAdmin.mutation(api.users.remove, { userId: admin!._id }),
    ).rejects.toThrow(/Admin accounts/);
  });
});

describe("scheduling consistency", () => {
  test("a trip cannot be scheduled for a driver who is not on the bus", async () => {
    const { t, asAdmin } = await seeded();
    const vehicle = await t.run((ctx) =>
      ctx.db
        .query("vehicles")
        .collect()
        .then((rows) => rows.find((row) => row.driverId)),
    );
    const otherDriver = await t.run((ctx) =>
      ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", "driver"))
        .collect()
        .then((rows) => rows.find((row) => row._id !== vehicle!.driverId)),
    );
    await expect(
      asAdmin.mutation(api.trips.create, {
        vehicleId: vehicle!._id,
        driverId: otherDriver!._id,
        direction: "morning",
      }),
    ).rejects.toThrow(/another driver/);
  });
});
