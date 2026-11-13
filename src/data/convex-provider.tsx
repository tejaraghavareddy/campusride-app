import { useMutation, useQuery, useQuery_experimental } from "convex/react";
import { useMemo, useState, type ReactNode } from "react";
import type { FunctionReturnType } from "convex/server";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import {
  CampusRideContext,
  EMPTY_DB,
  PLACEHOLDER_DRIVER,
  PLACEHOLDER_STUDENT,
  type CampusRideContextValue,
  type IssuedInvitation,
} from "@/data/context";
import type {
  AppNotification,
  BusRoute,
  CampusRideDb,
  CollectionKey,
  Driver,
  DriverDuty,
  LivePosition,
  RouteStop,
  Student,
  Trip,
  Vehicle,
} from "@/data/types";
import { Check, X } from "lucide-react";

type Snapshot = FunctionReturnType<typeof api.overview.snapshot>;
type Row<K extends CollectionKey> = CampusRideDb[K][number];

/**
 * Convex-backed data layer.
 *
 * Reads go through one reactive query (`overview.snapshot`), so a driver
 * publishing a location or ending a trip repaints every open screen. Writes map
 * the view-model names used by the forms onto the Convex documents.
 */
export function ConvexCampusRideProvider({ children }: { children: ReactNode }) {
  const [retryKey, setRetryKey] = useState(0);

  return (
    <ConvexDataLayer key={retryKey} onRetry={() => setRetryKey((value) => value + 1)}>
      {children}
    </ConvexDataLayer>
  );
}

function ConvexDataLayer({
  children,
  onRetry,
}: {
  children: ReactNode;
  onRetry: () => void;
}) {
  const query = useQuery_experimental({ query: api.overview.snapshot, args: {} });
  const me = useQuery(api.users.me);
  const [actionError, setActionError] = useState<string | null>(null);
  const [issuedInvitation, setIssuedInvitation] = useState<IssuedInvitation | null>(null);

  const createInvitation = useMutation(api.invitations.create);

  const inviteMember: CampusRideContextValue["inviteMember"] = (input) => {
    track(
      createInvitation({
        email: input.email,
        role: input.role,
        collegeId: input.collegeId,
        assignedRouteId: input.routeId ? (input.routeId as Id<"routes">) : undefined,
        pickupStopId: input.stopId,
        assignedVehicleId: input.vehicleId ? (input.vehicleId as Id<"vehicles">) : undefined,
      }).then((result) =>
        setIssuedInvitation({ code: result.code, email: result.email, role: input.role }),
      ),
    );
  };
  const updateUser = useMutation(api.users.update);
  const removeUser = useMutation(api.users.remove);
  const setDutyMutation = useMutation(api.users.setDuty);
  const createVehicle = useMutation(api.vehicles.create);
  const updateVehicle = useMutation(api.vehicles.update);
  const removeVehicle = useMutation(api.vehicles.remove);
  const createRoute = useMutation(api.routes.create);
  const assignStudentMutation = useMutation(api.admin.assignStudent);
  const assignDriverMutation = useMutation(api.admin.assignDriver);
  const assignVehicleMutation = useMutation(api.admin.assignVehicle);
  const reorderStopsMutation = useMutation(api.routes.reorderStops);
  const updateRoute = useMutation(api.routes.update);
  const removeRoute = useMutation(api.routes.remove);
  const addStop = useMutation(api.routes.addStop);
  const updateStop = useMutation(api.routes.updateStop);
  const deleteStop = useMutation(api.routes.removeStop);
  const startTripMutation = useMutation(api.trips.start);
  const endTripMutation = useMutation(api.trips.end);
  const markRead = useMutation(api.notifications.markRead);
  const markAllRead = useMutation(api.notifications.markAllRead);

  const snapshot: Snapshot | null = query.status === "success" ? query.data : null;
  const db = useMemo<CampusRideDb>(
    () => (snapshot ? mapSnapshot(snapshot) : EMPTY_DB),
    [snapshot],
  );

  const track = (promise: Promise<unknown>) => {
    promise.catch((error: unknown) => {
      setActionError(error instanceof Error ? error.message : String(error));
    });
  };

  const createRow = <K extends CollectionKey>(key: K, values: Omit<Row<K>, "id">) => {
    const row = values as unknown as Record<string, unknown>;
    const text = (field: string) => {
      const value = row[field];
      return typeof value === "string" ? value : "";
    };
    const count = (field: string) => {
      const value = row[field];
      return typeof value === "number" ? value : Number(value) || 0;
    };
    const routeId = row.routeId ? (row.routeId as Id<"routes">) : undefined;
    const vehicleId = row.vehicleId ? (row.vehicleId as Id<"vehicles">) : undefined;

    switch (key) {
      case "students":
        // Members are created by redeeming an invitation, never with a role
        // chosen in the browser. The code is shown once to the admin.
        track(
          createInvitation({
            email: text("email"),
            role: "student",
            collegeId: text("rollNo") || undefined,
            assignedRouteId: routeId,
            pickupStopId: text("stopId") || undefined,
            assignedVehicleId: vehicleId,
          }).then((result) =>
            setIssuedInvitation({ code: result.code, email: result.email, role: "student" }),
          ),
        );
        break;
      case "drivers":
        track(
          createInvitation({
            email: text("email"),
            role: "driver",
            collegeId: text("licenseNo") || undefined,
            assignedVehicleId: vehicleId,
            assignedRouteId: routeId,
          }).then((result) =>
            setIssuedInvitation({ code: result.code, email: result.email, role: "driver" }),
          ),
        );
        break;
      case "vehicles":
        track(
          createVehicle({
            busNumber: text("busNumber") || text("registration"),
            registrationNumber: text("registration"),
            capacity: count("capacity"),
            model: text("model") || undefined,
            gpsDeviceId: text("gpsDeviceId") || undefined,
            lastServiceOn: text("lastServiceOn") || undefined,
            insuranceValidTill: text("insuranceValidTill") || undefined,
            status:
              row.status === "maintenance"
                ? "maintenance"
                : row.status === "inactive"
                  ? "inactive"
                  : "active",
            routeId,
            driverId: row.driverId ? (row.driverId as Id<"users">) : undefined,
          }),
        );
        break;
      case "routes":
        track(
          createRoute({
            routeName: text("name"),
            routeCode: text("code") || undefined,
            description: text("description"),
            distanceKm: count("distanceKm"),
            durationMin: count("durationMin"),
            status: row.status === "inactive" ? "inactive" : "active",
            assignedVehicleId: vehicleId,
            driverId: row.driverId ? (row.driverId as Id<"users">) : undefined,
          }),
        );
        break;
      case "stops":
        track(
          addStop({
            routeId: routeId as Id<"routes">,
            name: text("name"),
            landmark: text("landmark"),
            order: count("order"),
            morningTime: text("morningTime"),
            eveningTime: text("eveningTime"),
            latitude: count("lat"),
            longitude: count("lng"),
            studentsCount: count("studentsCount"),
          }),
        );
        break;
      default:
        break;
    }

    // Convex generates the document id; the UI reads it back from the reactive query.
    return "";
  };

  const updateRow = <K extends CollectionKey>(key: K, id: string, patch: Partial<Row<K>>) => {
    const changes = patch as unknown as Record<string, unknown>;
    const has = (field: string) => Object.prototype.hasOwnProperty.call(changes, field);
    const text = (field: string) =>
      typeof changes[field] === "string" ? (changes[field] as string) : undefined;
    const count = (field: string) =>
      typeof changes[field] === "number" ? (changes[field] as number) : undefined;
    const idValue = <T extends "routes" | "vehicles" | "users">(field: string) => {
      if (!has(field)) return undefined;
      const value = changes[field];
      return value ? (value as Id<T>) : null;
    };

    switch (key) {
      case "students": {
        const current = db.students.find((student) => student.id === id);
        type Args = Parameters<typeof updateUser>[0];
        const payload: Partial<Args> & { userId: Id<"users"> } = {
          userId: id as Id<"users">,
        };
        if (has("name")) payload.name = text("name");
        if (has("email")) payload.email = text("email");
        if (has("rollNo")) payload.collegeId = text("rollNo");
        if (has("phone")) payload.phone = text("phone");
        if (has("guardianPhone")) payload.guardianPhone = text("guardianPhone");
        if (has("department")) payload.department = text("department");
        if (has("year")) payload.year = count("year");
        track(updateUser(payload as Args));

        // Assignments go through the consistency-checked admin mutation, which
        // also keeps the bus, route and stop counts in sync.
        if (has("routeId") || has("stopId") || has("vehicleId") || has("status")) {
          const routeId = has("routeId")
            ? ((changes.routeId as Id<"routes"> | undefined) ?? null)
            : current?.routeId
              ? (current.routeId as Id<"routes">)
              : null;
          const stopId = has("stopId")
            ? (text("stopId") ?? null)
            : current?.stopId || null;
          const vehicleId = has("vehicleId")
            ? ((changes.vehicleId as Id<"vehicles"> | undefined) ?? null)
            : current?.vehicleId
              ? (current.vehicleId as Id<"vehicles">)
              : null;
          track(
            assignStudentMutation({
              userId: id as Id<"users">,
              routeId,
              stopId,
              vehicleId,
              status: has("status")
                ? changes.status === "inactive"
                  ? "inactive"
                  : "active"
                : undefined,
            }),
          );
        }
        break;
      }
      case "drivers": {
        const current = db.drivers.find((driver) => driver.id === id);
        type Args = Parameters<typeof updateUser>[0];
        const payload: Partial<Args> & { userId: Id<"users"> } = {
          userId: id as Id<"users">,
        };
        if (has("name")) payload.name = text("name");
        if (has("email")) payload.email = text("email");
        if (has("phone")) payload.phone = text("phone");
        if (has("licenseNo")) payload.licenseNo = text("licenseNo");
        if (has("experienceYears")) payload.experienceYears = count("experienceYears");
        if (has("rating")) payload.rating = count("rating");
        if (has("duty")) payload.duty = changes.duty as DriverDuty;
        track(updateUser(payload as Args));

        if (has("vehicleId") || has("routeId")) {
          const vehicleId = has("vehicleId")
            ? ((changes.vehicleId as Id<"vehicles"> | undefined) ?? null)
            : current?.vehicleId
              ? (current.vehicleId as Id<"vehicles">)
              : null;
          const routeId = has("routeId")
            ? ((changes.routeId as Id<"routes"> | undefined) ?? null)
            : current?.routeId
              ? (current.routeId as Id<"routes">)
              : null;
          track(assignDriverMutation({ userId: id as Id<"users">, vehicleId, routeId }));
        }
        break;
      }
      case "vehicles": {
        type Args = Parameters<typeof updateVehicle>[0];
        const payload: Partial<Args> & { vehicleId: Id<"vehicles"> } = {
          vehicleId: id as Id<"vehicles">,
        };
        if (has("registration")) payload.registrationNumber = text("registration");
        if (has("model")) payload.model = text("model");
        if (has("capacity")) payload.capacity = count("capacity");
        if (has("gpsDeviceId")) payload.gpsDeviceId = text("gpsDeviceId");
        if (has("lastServiceOn")) payload.lastServiceOn = text("lastServiceOn");
        if (has("insuranceValidTill")) payload.insuranceValidTill = text("insuranceValidTill");
        if (has("status")) {
          payload.status =
            changes.status === "maintenance"
              ? "maintenance"
              : changes.status === "inactive"
                ? "inactive"
                : "active";
        }
        track(updateVehicle(payload as Args));

        if (has("routeId") || has("driverId")) {
          const current = db.vehicles.find((vehicle) => vehicle.id === id);
          const routeId = has("routeId")
            ? ((changes.routeId as Id<"routes"> | undefined) ?? null)
            : current?.routeId
              ? (current.routeId as Id<"routes">)
              : null;
          const driverId = has("driverId")
            ? ((changes.driverId as Id<"users"> | undefined) ?? null)
            : current?.driverId
              ? (current.driverId as Id<"users">)
              : null;
          track(assignVehicleMutation({ vehicleId: id as Id<"vehicles">, routeId, driverId }));
        }
        break;
      }
      case "routes": {
        type Args = Parameters<typeof updateRoute>[0];
        const payload: Partial<Args> & { routeId: Id<"routes"> } = {
          routeId: id as Id<"routes">,
        };
        if (has("name")) payload.routeName = text("name");
        if (has("code")) payload.routeCode = text("code");
        if (has("description")) payload.description = text("description");
        if (has("distanceKm")) payload.distanceKm = count("distanceKm");
        if (has("durationMin")) payload.durationMin = count("durationMin");
        if (has("status")) payload.status = changes.status === "inactive" ? "inactive" : "active";
        if (has("vehicleId")) {
          payload.assignedVehicleId = idValue<"vehicles">("vehicleId") ?? null;
        }
        if (has("driverId")) {
          payload.driverId = idValue<"users">("driverId") ?? null;
        }
        track(updateRoute(payload as Args));
        break;
      }
      case "stops": {
        const stop = db.stops.find((item) => item.id === id);
        if (!stop) break;
        type Args = Parameters<typeof updateStop>[0];
        const payload: Partial<Args> & { routeId: Id<"routes">; stopId: string } = {
          routeId: stop.routeId as Id<"routes">,
          stopId: id,
        };
        if (has("name")) payload.name = text("name");
        if (has("landmark")) payload.landmark = text("landmark");
        if (has("order")) payload.order = count("order");
        if (has("morningTime")) payload.morningTime = text("morningTime");
        if (has("eveningTime")) payload.eveningTime = text("eveningTime");
        if (has("lat")) payload.latitude = count("lat");
        if (has("lng")) payload.longitude = count("lng");
        if (has("studentsCount")) payload.studentsCount = count("studentsCount");
        track(updateStop(payload as Args));
        break;
      }
      default:
        break;
    }
  };

  const deleteRow = <K extends CollectionKey>(key: K, id: string) => {
    switch (key) {
      case "students":
      case "drivers":
        track(removeUser({ userId: id as Id<"users"> }));
        break;
      case "vehicles":
        track(removeVehicle({ vehicleId: id as Id<"vehicles"> }));
        break;
      case "routes":
        track(removeRoute({ routeId: id as Id<"routes"> }));
        break;
      case "stops": {
        const stop = db.stops.find((item) => item.id === id);
        if (stop) {
          track(deleteStop({ routeId: stop.routeId as Id<"routes">, stopId: id }));
        }
        break;
      }
      default:
        break;
    }
  };

  const setDriverDuty = (driverId: string, duty: DriverDuty) => {
    track(setDutyMutation({ userId: driverId as Id<"users">, duty }));
  };

  const startTrip = (tripId: string) => {
    track(startTripMutation({ tripId: tripId as Id<"trips"> }));
  };

  const endTrip = (tripId: string) => {
    track(endTripMutation({ tripId: tripId as Id<"trips"> }));
  };

  const reorderStops = (routeId: string, stopIds: string[]) => {
    track(reorderStopsMutation({ routeId: routeId as Id<"routes">, stopIds }));
  };

  const markNotificationRead = (notificationId: string) => {
    const raw = snapshot?.notifications.find((item) => item._id === notificationId);
    if (!raw) return;
    track(markRead({ notificationId: notificationId as Id<"notifications">, userId: raw.userId }));
  };

  // The viewer comes from the server-side session, never from a previous row.
  const currentStudent: Student =
    (me?.role === "student" ? db.students.find((student) => student.id === me._id) : undefined) ??
    PLACEHOLDER_STUDENT;
  const currentDriver: Driver =
    (me?.role === "driver" ? db.drivers.find((driver) => driver.id === me._id) : undefined) ??
    PLACEHOLDER_DRIVER;

  const markAllNotificationsRead = () => {
    if (!me?._id) return;
    track(markAllRead({ userId: me._id as Id<"users"> }));
  };

  const routeById = (id: string) => db.routes.find((route) => route.id === id);
  const driverById = (id: string) => db.drivers.find((driver) => driver.id === id);
  const vehicleById = (id: string) => db.vehicles.find((vehicle) => vehicle.id === id);
  const studentById = (id: string) => db.students.find((student) => student.id === id);
  const tripById = (id: string) => db.trips.find((trip) => trip.id === id);
  const stopsByRoute = (routeId: string) =>
    db.stops.filter((stop) => stop.routeId === routeId).sort((a, b) => a.order - b.order);

  const bulkSeedNeedsAction = Boolean(snapshot && snapshot.users.length === 0);

  const viewer = me
    ? {
        id: me._id,
        name: me.name ?? me.email ?? "CampusRide member",
        email: me.email ?? "",
        role: (me.role ?? "student") as "student" | "driver" | "admin",
      }
    : null;

  const value: CampusRideContextValue = {
    db,
    viewer,
    issuedInvitation,
    dismissIssuedInvitation: () => setIssuedInvitation(null),
    currentStudent,
    currentDriver,
    status: query.status === "pending" ? "loading" : query.status === "error" ? "error" : bulkSeedNeedsAction ? "empty" : "ready",
    error: query.status === "error" ? query.error : null,
    isConvex: true,
    retry: onRetry,
    actionError,
    dismissActionError: () => setActionError(null),
    inviteMember,
    createRow,
    updateRow,
    deleteRow,
    setDriverDuty,
    reorderStops,
    startTrip,
    endTrip,
    markNotificationRead,
    markAllNotificationsRead,
    routeById,
    driverById,
    vehicleById,
    stopsByRoute,
    studentById,
    tripById,
  };

  return (
    <CampusRideContext.Provider value={value}>
      {children}
      {issuedInvitation ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-ink/30 px-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="invite-title"
            className="w-full max-w-sm rounded-2xl border border-hairline bg-white p-5 shadow-lifted"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                  Invitation created
                </p>
                <h2 id="invite-title" className="mt-1 text-[16px] font-bold text-ink">
                  Share this code once
                </h2>
              </div>
              <span className="flex size-8 items-center justify-center rounded-full bg-brand-50 text-brand-700">
                <Check className="size-4" />
              </span>
            </div>
            <p className="mt-2 text-[12px] leading-relaxed text-ink-muted">
              Send this single-use code to <span className="font-medium text-ink">{issuedInvitation.email}</span>.
              It expires in 7 days and is stored only as a hash, so it cannot be shown again.
            </p>
            <p className="mt-4 rounded-xl border border-dashed border-brand-200 bg-brand-50/60 px-4 py-3 text-center font-mono text-[18px] font-bold tracking-[0.3em] text-brand-900">
              {issuedInvitation.code}
            </p>
            <p className="mt-3 text-[11px] text-ink-muted">
              {issuedInvitation.role === "driver"
                ? "The driver signs up at /register and is linked to the selected vehicle."
                : "The student signs up at /register and is linked to the selected route and stop."}
            </p>
            <button
              type="button"
              onClick={() => setIssuedInvitation(null)}
              className="mt-4 w-full rounded-xl bg-brand-600 px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-brand-700"
            >
              I have saved the code
            </button>
          </div>
        </div>
      ) : null}
      {actionError ? (
        <div
          role="alert"
          className="fixed bottom-20 left-1/2 z-[60] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-start gap-3 rounded-xl border border-rose-200 bg-white px-4 py-3 text-[13px] text-rose-800 shadow-lifted md:bottom-6"
        >
          <span className="flex-1 leading-relaxed">{actionError}</span>
          <button
            onClick={() => setActionError(null)}
            aria-label="Dismiss error"
            className="rounded-md p-0.5 text-rose-500 transition-colors hover:bg-rose-50 hover:text-rose-700"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : null}
    </CampusRideContext.Provider>
  );
}

function mapSnapshot(snapshot: Snapshot): CampusRideDb {
  const vehiclesById = new Map(snapshot.vehicles.map((vehicle) => [vehicle._id, vehicle]));
  const routesById = new Map(snapshot.routes.map((route) => [route._id, route]));

  const students: Student[] = snapshot.users
    .filter((user) => user.role === "student")
    .map((user) => ({
      id: user._id,
      name: user.name ?? "Unnamed student",
      rollNo: user.collegeId ?? "",
      email: user.email ?? "",
      phone: user.phone ?? "",
      department: user.department ?? "—",
      year: user.year ?? 1,
      routeId: user.assignedRouteId ?? "",
      stopId: user.pickupStopId ?? "",
      vehicleId: user.assignedVehicleId ?? "",
      guardianPhone: user.guardianPhone ?? "",
      status: user.status ?? "active",
      joinedOn: user.joinedOn ?? "",
    }));

  const drivers: Driver[] = snapshot.users
    .filter((user) => user.role === "driver")
    .map((user) => {
      const vehicle = user.assignedVehicleId ? vehiclesById.get(user.assignedVehicleId) : undefined;
      return {
        id: user._id,
        name: user.name ?? "Unnamed driver",
        phone: user.phone ?? "",
        email: user.email ?? "",
        licenseNo: user.licenseNo ?? user.collegeId ?? "",
        experienceYears: user.experienceYears ?? 0,
        routeId: user.assignedRouteId ?? vehicle?.routeId ?? "",
        vehicleId: user.assignedVehicleId ?? "",
        duty: user.duty ?? "off_duty",
        rating: user.rating ?? 0,
      };
    });

  const vehicles: Vehicle[] = snapshot.vehicles.map((vehicle) => ({
    id: vehicle._id,
    routeId: vehicle.routeId ?? "",
    driverId: vehicle.driverId ?? "",
    registration: vehicle.registrationNumber,
    model: vehicle.model ?? vehicle.busNumber,
    capacity: vehicle.capacity ?? 0,
    gpsDeviceId: vehicle.gpsDeviceId ?? "—",
    lastServiceOn: vehicle.lastServiceOn ?? "",
    insuranceValidTill: vehicle.insuranceValidTill ?? "",
    status: vehicle.status,
  }));

  const routes: BusRoute[] = snapshot.routes.map((route) => {
    const vehicle = route.assignedVehicleId ? vehiclesById.get(route.assignedVehicleId) : undefined;
    return {
      id: route._id,
      code: route.routeCode ?? "R",
      name: route.routeName,
      description: route.description,
      driverId: vehicle?.driverId ?? "",
      vehicleId: route.assignedVehicleId ?? "",
      distanceKm: route.distanceKm ?? 0,
      durationMin: route.durationMin ?? 0,
      status: route.status,
    };
  });

  const stops: RouteStop[] = snapshot.routes.flatMap((route) =>
    route.pickupStops.map((stop) => ({
      id: stop.stopId,
      routeId: route._id,
      name: stop.name,
      landmark: stop.landmark,
      order: stop.order,
      morningTime: stop.morningTime,
      eveningTime: stop.eveningTime,
      lat: stop.latitude,
      lng: stop.longitude,
      studentsCount: stop.studentsCount,
    })),
  );

  const trips: Trip[] = snapshot.trips.map((trip) => {
    const vehicle = vehiclesById.get(trip.vehicleId);
    const route = trip.routeId
      ? routesById.get(trip.routeId)
      : vehicle?.routeId
        ? routesById.get(vehicle.routeId)
        : undefined;
    return {
      id: trip._id,
      routeId: route?._id ?? "",
      driverId: trip.driverId,
      vehicleId: trip.vehicleId,
      date: trip.date,
      direction: trip.direction,
      status: trip.status,
      startedAt: trip.startTime ? new Date(trip.startTime).toISOString() : null,
      endedAt: trip.endTime ? new Date(trip.endTime).toISOString() : null,
      delayMin: trip.delayMin ?? 0,
      studentsOnBoard: trip.studentsOnBoard ?? 0,
      capacity: trip.capacity ?? vehicle?.capacity ?? 0,
      progressPct: trip.progressPct ?? 0,
    };
  });

  const livePositions: LivePosition[] = snapshot.liveLocations.map((location) => {
    const vehicle = vehiclesById.get(location.vehicleId);
    return {
      id: location._id,
      routeId: vehicle?.routeId ?? "",
      lat: location.latitude,
      lng: location.longitude,
      speedKmph: location.speed,
      headingDeg: location.heading,
      lastPingAt: new Date(location.updatedAt).toISOString(),
      nextStopId: location.nextStopId ?? "",
      etaMin: location.etaMin ?? 0,
      accuracyM: location.accuracyM ?? 0,
    };
  });

  const notifications: AppNotification[] = snapshot.notifications.map((notification) => ({
    id: notification._id,
    title: notification.title,
    body: notification.message,
    kind: notification.type,
    at: new Date(notification.createdAt).toISOString(),
    read: notification.readAt !== null,
  }));

  return { students, drivers, vehicles, routes, stops, trips, notifications, livePositions };
}
