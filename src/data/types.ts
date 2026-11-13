/**
 * Domain types for CampusRide.
 *
 * These mirror the Convex tables defined in `convex/schema.ts` one to one, so the
 * mock data layer can be swapped for Convex queries without touching the screens.
 */

export type Role = "student" | "driver" | "admin";

export type TripDirection = "morning" | "evening";

export type TripStatus = "scheduled" | "boarding" | "in_transit" | "completed" | "cancelled";

export type DriverDuty = "on_duty" | "off_duty" | "on_leave";

export type VehicleStatus = "active" | "maintenance" | "inactive";

export interface Student {
  id: string;
  name: string;
  rollNo: string;
  email: string;
  phone: string;
  department: string;
  year: number;
  routeId: string;
  stopId: string;
  vehicleId: string;
  guardianPhone: string;
  status: "active" | "inactive";
  joinedOn: string;
}

export interface Driver {
  id: string;
  name: string;
  phone: string;
  email: string;
  licenseNo: string;
  experienceYears: number;
  routeId: string;
  vehicleId: string;
  duty: DriverDuty;
  rating: number;
}

export interface Vehicle {
  id: string;
  routeId: string;
  driverId: string;
  registration: string;
  model: string;
  capacity: number;
  gpsDeviceId: string;
  lastServiceOn: string;
  insuranceValidTill: string;
  status: VehicleStatus;
}

export interface RouteStop {
  id: string;
  routeId: string;
  name: string;
  landmark: string;
  order: number;
  morningTime: string;
  eveningTime: string;
  lat: number;
  lng: number;
  studentsCount: number;
}

export interface BusRoute {
  id: string;
  code: string;
  name: string;
  description: string;
  driverId: string;
  vehicleId: string;
  distanceKm: number;
  durationMin: number;
  status: "active" | "inactive";
}

export interface Trip {
  id: string;
  routeId: string;
  driverId: string;
  vehicleId: string;
  date: string;
  direction: TripDirection;
  status: TripStatus;
  startedAt: string | null;
  endedAt: string | null;
  delayMin: number;
  studentsOnBoard: number;
  capacity: number;
  progressPct: number;
}

export type NotificationKind = "route" | "delay" | "trip" | "system";

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  kind: NotificationKind;
  at: string;
  read: boolean;
}

/** Latest GPS ping reported by the driver app for a route. */
export interface LivePosition {
  id: string;
  routeId: string;
  lat: number;
  lng: number;
  speedKmph: number;
  headingDeg: number;
  lastPingAt: string;
  nextStopId: string;
  etaMin: number;
  accuracyM: number;
}

/** Row collections that map onto Convex tables. */
export interface CampusRideDb {
  students: Student[];
  drivers: Driver[];
  vehicles: Vehicle[];
  routes: BusRoute[];
  stops: RouteStop[];
  trips: Trip[];
  notifications: AppNotification[];
  livePositions: LivePosition[];
}

export type CollectionKey = keyof CampusRideDb;

/** College metadata shown across the app. */
export const COLLEGE = {
  name: "Northline Institute of Technology",
  shortName: "NIT Bengaluru",
  city: "Bengaluru",
  transportDesk: "+91 80 4123 7788",
  transportEmail: "transport@northline.edu.in",
} as const;
