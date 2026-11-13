import { createContext, useContext } from "react";

import type {
  BusRoute,
  CampusRideDb,
  CollectionKey,
  Driver,
  DriverDuty,
  RouteStop,
  Student,
  Trip,
  Vehicle,
} from "@/data/types";

export type DataStatus = "loading" | "ready" | "empty" | "error";

type Row<K extends CollectionKey> = CampusRideDb[K][number];

export interface ViewerSummary {
  id: string;
  name: string;
  email: string;
  role: "student" | "driver" | "admin";
}

export interface IssuedInvitation {
  code: string;
  email: string;
  role: "student" | "driver";
}

export interface CampusRideContextValue {
  db: CampusRideDb;
  /** The signed-in account, resolved server-side. */
  viewer: ViewerSummary | null;
  /** Last invitation code issued from the admin console, shown once. */
  issuedInvitation: IssuedInvitation | null;
  dismissIssuedInvitation: () => void;
  currentStudent: Student;
  currentDriver: Driver;
  /** Loading / empty-backend / error state for the screen gate. */
  status: DataStatus;
  error: Error | null;
  /** True when reads and writes go to Convex rather than the local demo store. */
  isConvex: boolean;
  /** Remounts the query subscription after a failure. */
  retry: () => void;
  /** Last failed mutation message, shown as a dismissible toast. */
  actionError: string | null;
  dismissActionError: () => void;
  inviteMember: (input: {
    email: string;
    role: "student" | "driver";
    collegeId?: string;
    routeId?: string;
    stopId?: string;
    vehicleId?: string;
  }) => void;
  createRow: <K extends CollectionKey>(key: K, values: Omit<Row<K>, "id">) => string;
  updateRow: <K extends CollectionKey>(key: K, id: string, patch: Partial<Row<K>>) => void;
  deleteRow: <K extends CollectionKey>(key: K, id: string) => void;
  setDriverDuty: (driverId: string, duty: DriverDuty) => void;
  reorderStops: (routeId: string, stopIds: string[]) => void;
  startTrip: (tripId: string) => void;
  endTrip: (tripId: string) => void;
  markNotificationRead: (notificationId: string) => void;
  markAllNotificationsRead: () => void;
  routeById: (id: string) => BusRoute | undefined;
  driverById: (id: string) => Driver | undefined;
  vehicleById: (id: string) => Vehicle | undefined;
  stopsByRoute: (routeId: string) => RouteStop[];
  studentById: (id: string) => Student | undefined;
  tripById: (id: string) => Trip | undefined;
}

export const EMPTY_DB: CampusRideDb = {
  students: [],
  drivers: [],
  vehicles: [],
  routes: [],
  stops: [],
  trips: [],
  notifications: [],
  livePositions: [],
};

/**
 * Placeholder viewer used only while the backend snapshot is loading. Screens
 * never render with it: `DataGate` blocks the role layouts until real data
 * arrives, so the type stays non-optional for every page.
 */
export const PLACEHOLDER_STUDENT: Student = {
  id: "",
  name: "Student",
  rollNo: "",
  email: "",
  phone: "",
  department: "",
  year: 1,
  routeId: "",
  stopId: "",
  vehicleId: "",
  guardianPhone: "",
  status: "active",
  joinedOn: "",
};

export const PLACEHOLDER_DRIVER: Driver = {
  id: "",
  name: "Driver",
  phone: "",
  email: "",
  licenseNo: "",
  experienceYears: 0,
  routeId: "",
  vehicleId: "",
  duty: "off_duty",
  rating: 0,
};

export const CampusRideContext = createContext<CampusRideContextValue | null>(null);

export function useCampusRide() {
  const context = useContext(CampusRideContext);
  if (!context) {
    throw new Error("useCampusRide must be used inside <CampusRideProvider>");
  }
  return context;
}
