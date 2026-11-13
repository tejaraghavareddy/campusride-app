/**
 * Static geographic anchor for the campus gate.
 *
 * All operational data (students, drivers, vehicles, routes, trips, stops) comes
 * from Convex; only this coordinate is a constant shared by the map and the
 * route editor.
 */
export const CAMPUS_LOCATION = {
  lat: 12.9352,
  lng: 77.6961,
  name: "Northline Institute of Technology",
  address: "Hosur Road, Bengaluru 560103",
} as const;
