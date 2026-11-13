import { useCampusRide } from "@/data/store";
import type { BusRoute, Driver, LivePosition, RouteStop, Trip, Vehicle } from "@/data/types";
import { todayISO } from "@/lib/utils";

interface StudentContext {
  route: BusRoute;
  stops: RouteStop[];
  stop: RouteStop;
  driver?: Driver;
  vehicle?: Vehicle;
  live?: LivePosition;
  nextStop?: RouteStop;
  morningTrip?: Trip;
  eveningTrip?: Trip;
  todaysTrips: Trip[];
  activeTrip?: Trip;
}

/** Everything the signed-in student needs, derived from the assigned route. */
export function useStudentContext(): StudentContext {
  const { currentStudent, db, routeById, driverById, vehicleById, stopsByRoute } = useCampusRide();
  const date = todayISO();

  const route = routeById(currentStudent.routeId) as BusRoute;
  const stops = stopsByRoute(route.id);
  const stop = stops.find((item) => item.id === currentStudent.stopId) ?? stops[0];
  const driver = driverById(route.driverId);
  const vehicle = vehicleById(route.vehicleId);
  const live = db.livePositions.find((position) => position.routeId === route.id);
  const nextStop = stops.find((item) => item.id === live?.nextStopId);
  const todaysTrips = db.trips.filter((trip) => trip.routeId === route.id && trip.date === date);
  const morningTrip = todaysTrips.find((trip) => trip.direction === "morning");
  const eveningTrip = todaysTrips.find((trip) => trip.direction === "evening");
  const activeTrip = todaysTrips.find(
    (trip) => trip.status === "in_transit" || trip.status === "boarding",
  );

  return {
    route,
    stops,
    stop,
    driver,
    vehicle,
    live,
    nextStop,
    morningTrip,
    eveningTrip,
    todaysTrips,
    activeTrip,
  };
}

interface DriverContext {
  route: BusRoute;
  stops: RouteStop[];
  vehicle?: Vehicle;
  morningTrip?: Trip;
  eveningTrip?: Trip;
  activeTrip?: Trip;
  todaysTrips: Trip[];
  history: Trip[];
  live?: LivePosition;
}

/** Everything the signed-in driver needs for today's duty. */
export function useDriverContext(): DriverContext {
  const { currentDriver, db, routeById, vehicleById, stopsByRoute } = useCampusRide();
  const date = todayISO();

  const route = routeById(currentDriver.routeId) as BusRoute;
  const stops = stopsByRoute(route.id);
  const vehicle = vehicleById(currentDriver.vehicleId);
  const todaysTrips = db.trips.filter((trip) => trip.routeId === route.id && trip.date === date);
  const morningTrip = todaysTrips.find((trip) => trip.direction === "morning");
  const eveningTrip = todaysTrips.find((trip) => trip.direction === "evening");
  const activeTrip = todaysTrips.find(
    (trip) => trip.direction === "morning" && trip.status !== "completed",
  );
  const history = db.trips
    .filter((trip) => trip.routeId === route.id && trip.status === "completed")
    .sort((a, b) => b.date.localeCompare(a.date));
  const live = db.livePositions.find((position) => position.routeId === route.id);

  return {
    route,
    stops,
    vehicle,
    morningTrip,
    eveningTrip,
    activeTrip,
    todaysTrips,
    history,
    live,
  };
}
