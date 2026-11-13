import { convexTest, type TestConvex } from "convex-test";
import { describe, expect, test } from "vitest";

import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
type Harness = TestConvex<typeof schema>;

const identity = (userId: Id<"users">) => ({ subject: `${userId}|test-session` });

async function seeded() {
  const t = convexTest(schema, modules);
  const adminId = await t.run((ctx) =>
    ctx.db.insert("users", {
      name: "Transport Admin",
      email: "transport@northline.edu.in",
      role: "admin",
      status: "active",
      collegeId: "ADM-01",
    }),
  );
  const asAdmin = t.withIdentity(identity(adminId));
  await asAdmin.mutation(api.demo.seed, {});
  return { t, adminId, asAdmin };
}

async function createVehicle(asAdmin: ReturnType<typeof convexTest>["withIdentity"] extends never ? never : any, registration: string, capacity: number) {
  return (await asAdmin.mutation(api.vehicles.create, {
    busNumber: registration,
    registrationNumber: registration,
    capacity,
    status: "active",
  })) as Id<"vehicles">;
}

async function createRoute(asAdmin: any, code: string, vehicleId?: Id<"vehicles">) {
  return (await asAdmin.mutation(api.routes.create, {
    routeName: `${code} line`,
    routeCode: code,
    description: "Test route",
    assignedVehicleId: vehicleId,
    distanceKm: 10,
    durationMin: 30,
  })) as Id<"routes">;
}

async function firstStudent(t: Harness) {
  return (await t.run((ctx) =>
    ctx.db
      .query("users")
      .withIndex("by_role", (q) => q.eq("role", "student"))
      .first(),
  ))!;
}

async function firstDriver(t: Harness) {
  return (await t.run((ctx) =>
    ctx.db
      .query("users")
      .withIndex("by_role", (q) => q.eq("role", "driver"))
      .first(),
  ))!;
}

describe("student assignment", () => {
  test("moves the student between routes and keeps stop counts in sync", async () => {
    const { t, asAdmin } = await seeded();
    const student = await firstStudent(t);
    const route = (await t.run((ctx) => ctx.db.get(student.assignedRouteId!)))!;
    const startStop = route.pickupStops[0];
    const nextStop = route.pickupStops[1];

    // Anchor the student on the first stop so the move has a count to release.
    await asAdmin.mutation(api.admin.assignStudent, {
      userId: student._id,
      routeId: route._id,
      stopId: startStop.stopId,
      vehicleId: null,
    });
    const anchored = (await t.run((ctx) => ctx.db.get(route._id)))!;

    await asAdmin.mutation(api.admin.assignStudent, {
      userId: student._id,
      routeId: route._id,
      stopId: nextStop.stopId,
      vehicleId: null,
    });

    const updated = await t.run((ctx) => ctx.db.get(student._id));
    expect(updated?.pickupStopId).toBe(nextStop.stopId);

    const updatedRoute = await t.run((ctx) => ctx.db.get(route._id));
    const before = anchored.pickupStops.find((stop) => stop.stopId === startStop.stopId)!;
    const after = updatedRoute!.pickupStops.find((stop) => stop.stopId === startStop.stopId)!;
    expect(after.studentsCount).toBe(Math.max(0, before.studentsCount - 1));

    const beforeNext = anchored.pickupStops.find((stop) => stop.stopId === nextStop.stopId)!;
    const afterNext = updatedRoute!.pickupStops.find((stop) => stop.stopId === nextStop.stopId)!;
    expect(afterNext.studentsCount).toBe(beforeNext.studentsCount + 1);
  });

  test("rejects a stop that is not on the route", async () => {
    const { t, asAdmin } = await seeded();
    const student = await firstStudent(t);
    const otherRoute = (await t.run((ctx) =>
      ctx.db
        .query("routes")
        .filter((q) => q.neq(q.field("_id"), student.assignedRouteId!))
        .first(),
    ))!;

    await expect(
      asAdmin.mutation(api.admin.assignStudent, {
        userId: student._id,
        routeId: student.assignedRouteId!,
        stopId: otherRoute.pickupStops[0].stopId,
        vehicleId: null,
      }),
    ).rejects.toThrow(/does not belong/);
  });

  test("enforces bus capacity for active students", async () => {
    const { t, asAdmin } = await seeded();
    const vehicleId = await createVehicle(asAdmin, "KA 09 TEST 0001", 1);
    const routeId = await createRoute(asAdmin, "R-91", vehicleId);

    const first = await firstStudent(t);
    await asAdmin.mutation(api.admin.assignStudent, {
      userId: first._id,
      routeId,
      stopId: null,
      vehicleId,
    });

    const second = (await t.run((ctx) =>
      ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", "student"))
        .filter((q) => q.neq(q.field("_id"), first._id))
        .first(),
    ))!;

    await expect(
      asAdmin.mutation(api.admin.assignStudent, {
        userId: second._id,
        routeId,
        stopId: null,
        vehicleId,
      }),
    ).rejects.toThrow(/Route is full/);
  });

  test("students cannot assign themselves", async () => {
    const { t } = await seeded();
    const student = await firstStudent(t);
    await expect(
      t.withIdentity(identity(student._id)).mutation(api.admin.assignStudent, {
        userId: student._id,
        routeId: student.assignedRouteId!,
        stopId: null,
        vehicleId: null,
      }),
    ).rejects.toThrow(/permission/);
  });
});

describe("driver and vehicle assignment", () => {
  test("moving a driver clears the previous vehicle", async () => {
    const { t, asAdmin } = await seeded();
    const driver = await firstDriver(t);
    const previousVehicle = (await t.run((ctx) => ctx.db.get(driver.assignedVehicleId!)))!;
    const newVehicle = await createVehicle(asAdmin, "KA 09 TEST 0002", 40);

    await asAdmin.mutation(api.admin.assignDriver, {
      userId: driver._id,
      vehicleId: newVehicle,
      routeId: null,
    });

    const movedDriver = await t.run((ctx) => ctx.db.get(driver._id));
    expect(movedDriver?.assignedVehicleId).toBe(newVehicle);

    const old = await t.run((ctx) => ctx.db.get(previousVehicle._id));
    expect(old?.driverId).toBeUndefined();

    const next = await t.run((ctx) => ctx.db.get(newVehicle));
    expect(next?.driverId).toBe(driver._id);
  });

  test("a vehicle cannot have two drivers", async () => {
    const { t, asAdmin } = await seeded();
    const [driverA, driverB] = await t.run((ctx) =>
      ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", "driver"))
        .take(2),
    );
    const vehicle = (await t.run((ctx) => ctx.db.get(driverA.assignedVehicleId!)))!;

    await expect(
      asAdmin.mutation(api.admin.assignDriver, {
        userId: driverB._id,
        vehicleId: vehicle._id,
        routeId: null,
      }),
    ).rejects.toThrow(/already has a driver/);
  });

  test("assignVehicle refuses a route that already has a bus", async () => {
    const { asAdmin } = await seeded();
    const routeId = await createRoute(asAdmin, "R-92");
    const first = await createVehicle(asAdmin, "KA 09 TEST 0003", 40);
    const second = await createVehicle(asAdmin, "KA 09 TEST 0004", 40);

    await asAdmin.mutation(api.admin.assignVehicle, {
      vehicleId: first,
      routeId,
      driverId: null,
    });

    await expect(
      asAdmin.mutation(api.admin.assignVehicle, {
        vehicleId: second,
        routeId,
        driverId: null,
      }),
    ).rejects.toThrow(/already has a different vehicle|already assigned/);
  });

  test("assigning a bus to a route syncs the driver's route", async () => {
    const { t, asAdmin } = await seeded();
    const routeId = await createRoute(asAdmin, "R-93");
    const vehicleId = await createVehicle(asAdmin, "KA 09 TEST 0005", 40);
    const driverId = await t.run((ctx) =>
      ctx.db.insert("users", {
        name: "Spare Driver",
        email: "spare.driver@northline.edu.in",
        role: "driver",
        status: "active",
        duty: "off_duty",
      }),
    );

    await asAdmin.mutation(api.admin.assignVehicle, {
      vehicleId,
      routeId,
      driverId,
    });

    const driver = await t.run((ctx) => ctx.db.get(driverId));
    expect(driver?.assignedVehicleId).toBe(vehicleId);
    expect(driver?.assignedRouteId).toBe(routeId);

    const route = await t.run((ctx) => ctx.db.get(routeId));
    expect(route?.assignedVehicleId).toBe(vehicleId);

    const vehicle = await t.run((ctx) => ctx.db.get(vehicleId));
    expect(vehicle?.driverId).toBe(driverId);
    expect(vehicle?.routeId).toBe(routeId);
  });

  test("a driver already on another bus cannot be assigned twice", async () => {
    const { t, asAdmin } = await seeded();
    const driver = await firstDriver(t);
    const routeId = await createRoute(asAdmin, "R-94");
    const vehicleId = await createVehicle(asAdmin, "KA 09 TEST 0006", 40);

    await expect(
      asAdmin.mutation(api.admin.assignVehicle, {
        vehicleId,
        routeId,
        driverId: driver._id,
      }),
    ).rejects.toThrow(/already drives/);
  });

  test("vehicles are admin-only", async () => {
    const { t } = await seeded();
    const student = await firstStudent(t);
    const vehicle = (await t.run((ctx) => ctx.db.query("vehicles").first()))!;
    await expect(
      t.withIdentity(identity(student._id)).query(api.vehicles.get, {
        vehicleId: vehicle._id,
      }),
    ).rejects.toThrow(/permission/);
  });
});

describe("admin monitoring queries", () => {
  test("driver history lists the driver's own trips and is admin-only", async () => {
    const { t, asAdmin } = await seeded();
    const driver = await firstDriver(t);

    const history = await asAdmin.query(api.admin.driverHistory, {
      driverId: driver._id,
      limit: 10,
    });
    expect(history.length).toBeGreaterThan(0);
    expect(history.every((trip) => trip.driverId === driver._id)).toBe(true);
    expect(history[0].vehicleRegistration).toBeTruthy();

    await expect(
      t.withIdentity(identity(driver._id)).query(api.admin.driverHistory, {
        driverId: driver._id,
      }),
    ).rejects.toThrow(/permission/);
  });

  test("fleet health reports stale GPS and unassigned resources", async () => {
    const { t, asAdmin } = await seeded();
    const health = await asAdmin.query(api.admin.fleetHealth, { staleAfterMs: 0 });

    expect(health.vehicles).toBeGreaterThan(0);
    // Every ping is older than the artificial threshold.
    expect(health.stale.length).toBe(health.vehicles);

    const student = await firstStudent(t);
    await expect(
      t.withIdentity(identity(student._id)).query(api.admin.fleetHealth, {}),
    ).rejects.toThrow(/permission/);
  });
});
