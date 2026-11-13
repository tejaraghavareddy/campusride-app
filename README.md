# CampusRide

Mobile-first college bus tracking for day scholars at a single college. React + TypeScript +
Tailwind + Convex, with shadcn-style UI primitives and optional Google Maps imagery.

## Run

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # typecheck + production build
```

## Backend (Convex)

The backend lives in `convex/` and is the source of truth for the app.

| Table           | Purpose                                                                   |
| --------------- | ------------------------------------------------------------------------- |
| `users`         | Students, drivers and admins, plus the Convex Auth user fields             |
| `invitations`   | Single-use, email-bound onboarding codes (only the SHA-256 hash is stored)  |
| `vehicles`      | Fleet, each with one driver and at most one route                          |
| `routes`        | A route with ordered, embedded pickup stops and map coordinates            |
| `trips`         | One departure (morning/evening) with server start/end timestamps           |
| `liveLocations` | Latest GPS ping — exactly one document per vehicle                         |
| `notifications` | Per-user notices with dedupe keys and push delivery state                   |
| `notificationPreferences` | Per-user arrival/start/cancellation and push opt-in              |
| `pushSubscriptions` | Browser Web Push endpoints and keys, scoped to one user                   |
| `etaEstimates`  | Cached traffic-aware Routes API durations per vehicle and pickup stop      |
| `auth*`         | Sessions, accounts, refresh tokens and verification codes (Convex Auth)    |

Functions are grouped by table:

- `admin.assignStudent / assignDriver / assignVehicle / driverHistory / fleetHealth`
- `auth` — password sign-in / sign-up / reset / sign-out (Convex Auth)
- `bootstrap.makeAdmin` — internal-only admin promotion (run from the CLI)
- `users.me / list / get / update / setDuty / remove`
- `invitations.create / list / revoke / redeem / myStatus`
- `vehicles.list / get / create / update / remove`
- `routes.list / get / create / update / remove / addStop / updateStop / removeStop / reorderStops`
- `trips.today / active / history / get / create / start / end / reportProgress / cancel`
- `liveLocations.latestForVehicle / listLatest / publish / clear`
- `notifications.listForUser / unreadCount / markRead / markAllRead / create`
- `overview.snapshot` — one reactive read that boots the UI
- `demo.seed` — admin-only college dataset (`reset: true` rebuilds the fleet but keeps admins and
  any account that has signed in)

Indexes cover the frequent reads: `users.email`, `users.by_role`, `users.by_route`,
`vehicles.by_registration`, `vehicles.by_driver`, `trips.by_vehicle_date`, `trips.by_route_date`,
`liveLocations.by_vehicle` (unique per vehicle), `notifications.by_user_created`,
`invitations.by_code_hash`.

### Deploy

```bash
npx convex dev        # local development: pushes functions, writes VITE_CONVEX_URL
npx convex deploy     # production; needs CONVEX_DEPLOY_KEY in the environment
```

`convex/_generated/` is checked in so the project typechecks before the first deployment; running
codegen overwrites it with the identical generated shape.

### Frontend data boundary

`src/lib/convex.ts` creates the client from `VITE_CONVEX_URL`. Every screen then reads the reactive
`overview.snapshot` query through `src/data/convex-provider.tsx`, and writes go through the
mutations above. There is no offline or mock fallback: without a deployment the app explains what
is missing, because the snapshot is scoped to an authenticated session. `DataGate` owns loading,
query-error, empty-database and missing-assignment states, and failed mutations surface as a
dismissible toast.

## Roles and routes

| Role      | Screens                                                                              |
| --------- | ------------------------------------------------------------------------------------ |
| Public    | `/`, `/login`, `/register`, `/onboarding`, `/forgot-password`                          |
| Student   | `/student`, `tracking`, `route`, `pickup`, `trip`, `notifications`, `profile`          |
| Driver    | `/driver`, `vehicle`, `route`, `trip`, `history`                                      |
| Transport | `/admin`, `monitoring`, `students`, `drivers`, `vehicles`, `routes`, `stops`            |

## Authentication and authorization

Authentication uses **Convex Auth** (`@convex-dev/auth`) with the email + password provider. Passwords
are scrypt-hashed by the provider; CampusRide never sees or stores a plaintext password. Sessions are
JWTs with refresh tokens, persisted by the client, so a reload or restart keeps the user signed in.
Sign-out revokes the session server-side and returns to `/login`.

### Roles and how they are granted

| Role    | How it is granted                                                                 |
| ------- | --------------------------------------------------------------------------------- |
| Student | Redeeming an invitation issued by an admin (registration is invitation-only)        |
| Driver  | Same flow; the invitation also carries the assigned vehicle and route               |
| Admin   | Internal bootstrap only — there is no public path to an admin account               |

A new sign-up produces a user with **no role**. Until an invitation is redeemed, `requireViewer`
refuses every campus read or write and the app routes to `/onboarding`.

### Server-side rules

Role and assignment checks live in `convex/authz.ts` and are applied inside every sensitive
function — never in the browser:

- `requireViewer` resolves the caller with `getAuthUserId(ctx)` and reads the role from the `users`
document; missing session, missing role and inactive accounts all fail.
- `requireAdmin` gates user management, fleet, routes/stops, trip scheduling and demo seeding.
- `overview.snapshot` is role-scoped, so a student receives only their route, bus, that route's
trips and their own notices; a driver only their vehicle, trips and notices. The individual queries
enforce the same boundary, so calling them directly does not widen access.
- Trip start/end/progress and location publishing require the caller to be the trip's or vehicle's
assigned driver. `liveLocations.publish` also requires a running trip and validates coordinates,
speed and heading.
- Notifications are readable only by their owner (admins may read any).
- Every mutation validates its arguments with Convex validators and rejects inconsistent input
  (unknown stop, duplicate registration, negative counts, invalid coordinates, and so on).

### Environment variables

Browser (`.env.local`, Vite):

| Variable          | Purpose                                                    |
| ----------------- | ---------------------------------------------------------- |
| `VITE_CONVEX_URL` | Deployment URL; the app refuses to serve data without it    |

Convex deployment (set via `npx convex env set` or the dashboard's environment variables):

| Variable          | Purpose                                                                 |
| ----------------- | ----------------------------------------------------------------------- |
| `SITE_URL`        | Public app origin, e.g. `http://localhost:3000` or the production domain |
| `JWT_PRIVATE_KEY` | JWT signing key generated by the Convex Auth setup command              |
| `JWKS`            | Public JWKS matching that key                                           |
| `AUTH_RESEND_KEY` | Resend API key used to email password-reset codes (production requirement) |
| `AUTH_EMAIL_FROM` | Optional sender, defaults to `CampusRide <onboarding@resend.dev>`       |
| `AUTH_RESET_DEBUG` | Development only: `true` logs reset codes when Resend is unset; never in production |
| `GOOGLE_ROUTES_API_KEY` | Server-only Routes API key for traffic-aware ETAs (restrict to Routes API) |
| `VAPID_PUBLIC_KEY` | Web Push public key (safe to expose through the auth-gated query)        |
| `VAPID_PRIVATE_KEY` | Web Push private key; keep secret                                     |
| `VAPID_SUBJECT`   | `mailto:` contact required by the push services                          |

`convex/auth.config.ts` validates tokens against `CONVEX_SITE_URL`, which the Convex platform
provides automatically.

### Provider dashboard configuration

1. Run `npx convex dev` once to create the deployment (or use the existing one).
2. Run `npx @convex-dev/auth` in the project root. It generates the JWT key pair and writes
   `JWT_PRIVATE_KEY` and `JWKS` to the selected deployment; choose the deployment when prompted.
3. Set `SITE_URL` to the origin users open the app from. Convex Auth uses it for redirects and
   reset links.
4. Password-reset email: create a Resend account, verify the sending domain, create an API key,
   then `npx convex env set AUTH_RESEND_KEY re_...` and
   `npx convex env set AUTH_EMAIL_FROM "CampusRide <no-reply@yourdomain>"`. Without these, reset
   attempts fail closed. For solo local development only, set `AUTH_RESET_DEBUG=true` to log codes
   instead; never enable it on production.

### Production deployment checklist

1. **Backend:** add `CONVEX_DEPLOY_KEY` to the CI/host secret store, then run
   `npx convex deploy --yes`. Do not run interactive `npx convex login`/`npx convex dev` in CI.
2. **Convex environment:** set `SITE_URL` to the production HTTPS origin, `JWT_PRIVATE_KEY`/`JWKS`
   (via the Convex Auth setup), and optionally `AUTH_RESEND_KEY`/`AUTH_EMAIL_FROM`, plus
   `GOOGLE_ROUTES_API_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`.
3. **Frontend build:** provide `VITE_CONVEX_URL` (the production deployment URL) and
   `VITE_GOOGLE_MAPS_API_KEY` at build time — Vite inlines them. `VITE_LOCATION_UPDATE_INTERVAL_MS`
   is optional.
4. **Hosting:** deploy `dist/` to any static HTTPS host with an SPA rewrite to `index.html`. The
   service worker `sw.js` must be served from the site root, and push requires HTTPS.
5. **Google keys:** restrict the Maps JavaScript key by HTTP referrer (production origin +
   `http://localhost:3000/*` for development). Restrict the Routes key to the Routes API; it is only
   read inside Convex.
6. **Verify after deploy:** open `/login`, sign in as each role, start a trip with GPS, confirm the
   student map updates and the server records ETA rows; use **Notifications → Send test
   notification** and check `pushState`.
7. **Smoke checks:** `npm run build`, `/sw.js` returns 200, an unauthenticated API call fails, a
   student cannot read another route, and ending/cancelling a trip deletes `liveLocations`.

### First admin and demo data

```bash
# 1. Sign up the transport office account once (invitation code not required to create the account).
# 2. Grant the admin role with deployment credentials:
npx convex run bootstrap:makeAdmin '{"email":"transport@northline.edu.in"}'
# 3. Optional demo fleet, now that an admin exists:
npx convex run demo:seed '{"reset": false}'
```

`bootstrap.makeAdmin` is an `internalMutation`: it is not callable by any client and refuses to run
if another admin already exists. From then on, admins issue invitations from **Students** or
**Drivers** in the admin console; the code is displayed once, and only its hash is stored.

### Testing

```bash
npm test   # vitest + convex-test, 23 authorization and data-integrity tests
```

The suite uses `convex-test` identities for an admin, a driver and students and covers: anonymous
and role-less denial, invitation create/redeem/single-use/email-binding, admin-only resources,
role-scoped snapshots, cross-driver location and trip denial, student read boundaries, notification
ownership, argument validation and demo-reset behaviour.

## Admin module

The transport office works from a single console. Every screen is admin-only on the server, not just
hidden in the UI.

| Screen           | What it does                                                                              |
| ---------------- | ----------------------------------------------------------------------------------------- |
| Dashboard        | Fleet, seating, route and live-trip statistics, delays, stale GPS and insurance alerts       |
| Students         | Invite by email, edit profiles, assign route/stop/bus, activate or deactivate accounts      |
| Drivers          | Invite by email, edit details, assign a vehicle, open per-driver trip history               |
| Vehicles         | Register buses/vans, edit registration/service/insurance, set availability, assign route + driver |
| Routes           | Create routes, assign vehicle and driver, open the stop editor                              |
| Pickup stops     | Add/edit stops with GPS coordinates, reorder boarding sequence, see the route map          |
| Monitoring       | Active trips, live map, trip status and vehicles with stale location updates                 |

Tables share search, filters and pagination, and destructive actions ask for confirmation. Adding a
student or driver issues a one-time invitation code; the account is created on the student's or
driver's own sign-up, so no login is ever created with a password chosen by an administrator.

### Assignment consistency

`convex/admin.ts` owns every relationship write and rejects conflicting state:

- a student's pickup stop must belong to their route, and active students cannot exceed the bus's
  seating capacity;
- moving a student between stops adjusts both stops' boarding counts;
- a bus has at most one driver and a route at most one bus; a driver has at most one vehicle;
- changing a driver's bus clears the previous vehicle, and moving a bus onto a route releases the
  previous route and keeps the driver's route in sync;
- removing a student, driver or vehicle revokes credentials, notifications, positions and links.

## GPS tracking

The driver's trip screen publishes real device coordinates; there are no simulated positions.

- `src/lib/tracking/` is a provider layer. `browser-provider.ts` uses
  `navigator.geolocation.watchPosition`; `types.ts` defines the `LocationProvider` contract, and
  `index.ts` prefers `window.CampusRideLocation` when a native bridge registers one. A
  Capacitor/Android plugin can therefore replace the browser GPS without touching the screens, the
  hook or the Convex functions.
- `use-driver-tracking.ts` watches only while a trip is running, the driver enabled sharing and the
  tab is visible. It stops the watcher on trip end, on unmount and when the tab is hidden, publishes
  at most once per interval, skips writes when the bus has not moved and the last ping is fresh,
  derives speed/heading when the device omits them, retries after reconnect, and surfaces permission,
  GPS, offline and stale states.
- Permission is requested from a button that explains the purpose; nothing is sent before the driver
  starts the trip and allows access.
- Convex stores exactly one `liveLocations` document per vehicle, patches it on every accepted ping,
  rejects pings for completed trips, and ignores pings arriving less than 2 seconds apart.
- Everything is validated server-side: authenticated driver, assigned vehicle, trip owned by that
  driver, running trip. Students and other drivers are rejected, and ending a trip deletes the shared
  position.

`VITE_LOCATION_UPDATE_INTERVAL_MS` configures the interval (5000–60000 ms, default 15000).

> **Platform limitation:** this is foreground browser tracking. Locking the phone, switching apps,
> suspending the tab or closing the browser stops GPS updates; reliable continuous tracking needs the
> native provider.

## ETAs (Google Routes API)

The student tracking and dashboard ETA comes from Google's **Routes API**, never from a
frontend-computed guess.

- `liveLocations.publish` stores the new ping, runs the geofence, and asks `convex/eta.ts` whether an
  ETA refresh is worthwhile. A refresh is scheduled only when there is no cached estimate, the
  cached estimate is older than two minutes, or the bus moved at least 200 m from the estimate's
  origin.
- `eta.refreshForVehicle` is an **internalAction** (not callable from a browser). It calls
  `directions/v2:computeRoutes` with `travelMode: DRIVING` and
  `routingPreference: TRAFFIC_AWARE`, once per pickup stop that still has students waiting, and
  caches the duration and road distance in `etaEstimates` (one row per vehicle + stop).
- `eta.forMyPickup` and `studentTracking.overview` read that cache for the signed-in student's own
  stop. They return `ok`, `stale`, `stale_gps`, `not_running`, `no_location`, `no_pickup` or
  `unavailable` alongside the minutes. When the GPS ping is older than 45 seconds the ETA is marked
  stale; when there is no estimate or no fresh location the UI shows **ETA unavailable** rather
  than a number.
- Cards, the tracking sidebar and the mobile overlay show `~N min` only from that server response.
  Previously invented/seed-derived ETA text was removed from the student, admin, driver and landing
  screens.

Configuration (server secret — never a `VITE_` variable):

```bash
npx convex env set GOOGLE_ROUTES_API_KEY <your-key>
```

In Google Cloud enable **Routes API** for the project, create an API key, and restrict it to the
Routes API (and add budget alerts). The key is read only inside the Convex action, so it never
reaches the browser. Without it, publishing still works and students see ETA unavailable — no
fabricated minutes.

## Arrival and trip notifications

Notifications are created server-side and stored in Convex.

- **Geofence:** every accepted GPS ping runs `checkApproachNotifications` in the publish mutation.
  It walks the trip's route, matches students by their assigned route, and raises one alert when the
  bus is within 600 m of a student's pickup stop. The distance is computed from the stored ping.
- **Trip events:** `trips.start` / `trips.startMine` raise a trip-start notice; `trips.cancel` raises
  a cancellation notice; ending a trip raises a completion notice.
- **No duplicates:** approach alerts use the key `approach:<tripId>:<stopId>:<userId>`, and trip
  events use similar keys, enforced by the `notifications.by_dedupe` index and `raiseNotification`.
- **Preferences:** `notifications.preferences` / `updatePreferences` store per-user toggles for
  arrival, trip-start and cancellation alerts plus the push opt-in. `raiseNotification` skips a
  category the user disabled before writing anything.
- **Authorization:** geofence recipients come from the server-side route assignment; no client
  supplies a student, trip or stop id.

## Web Push

- `public/sw.js` is the service worker: it renders the push and opens
  `/student/notifications` on click.
- `convex/push.ts` stores browser subscriptions (`pushSubscriptions`) keyed to the signed-in user,
  exposes the public VAPID key, and records `sent` / `failed` / `no_subscription` /
  `not_configured` on each notification. `convex/pushNode.ts` is a `"use node"` action that calls
  `web-push`; it removes endpoints the push service reports as gone (404/410).
- The Notifications page enables push only after explaining the purpose, requests browser
  permission from that action, and shows the server's subscription state. In-app records are always
  written even when push is off.
- The UI never claims a push was delivered: delivery to the device is outside the server's control,
  and the recorded push state is what actually happened.

Configuration (Convex environment variables; generate the pair once and keep the private key
secret):

```bash
npx web-push generate-vapid-keys --json
npx convex env set VAPID_PUBLIC_KEY <public-key>
npx convex env set VAPID_PRIVATE_KEY <private-key>
npx convex env set VAPID_SUBJECT mailto:transport@northline.edu.in
```

Web Push needs a secure origin: `http://localhost` works for development, production must be HTTPS.
Without VAPID keys the app says push is not configured and continues storing in-app notifications.
A native Android build can add an FCM sender beside `pushNode.ts` and reuse the same notification
records and preferences.

## Student live tracking

`/student/tracking` is a mobile-first live map for the student's bus.

- The page subscribes to `studentTracking.overview` in `convex/studentTracking.ts`, a reactive
  Convex query with **no id arguments**. It resolves the route, bus, pickup stop, driver, today's
  trip and latest `liveLocations` document from the session user's own assignment, so a student
  cannot request another bus. Inconsistent assignments (a bus belonging to a different route) are
  rejected instead of leaking that route's position.
- New driver pings repaint the query result. `LiveBusMap` animates the bus marker between fixes with
  cubic easing, rotates it to the reported heading, draws the route polyline, stop markers and a
  highlighted pickup marker, and offers a recenter control.
- On mobile the map fills the screen with a compact bus/driver card over it; desktop shows the map
  beside trip, bus, driver, pickup and stop panels.
- Turning stale data into an honest state: after 45 seconds without a ping (three default reporting
  intervals), when the trip has ended, or when no location exists, the UI shows **Location
  unavailable** / **Last updated 14:03:22 (3 min ago)** and mutes the marker. It never labels an old
  fix as live. Staleness uses the query's `serverTime`, so a wrong device clock cannot fake a live
  bus.
- Loading and error states are explicit; an account without a route or with a mismatched bus
  assignment gets the server's message.

The mobile map is full-screen, but the underlying driver feed is foreground-only: see the GPS
tracking limitation above.

## Testing ETA and notifications

1. **ETA without credentials** — start a trip and publish a location; the student dashboard and
   tracking screen should say **ETA unavailable**, and no `etaEstimates` row should appear. This is
   the expected fallback, not a bug.
2. **ETA with credentials** — set `GOOGLE_ROUTES_API_KEY`, publish from the driver app, then check
   the Convex dashboard for `etaEstimates` rows. The student screen shows `~N min` and marks the
   value stale after the bus stops reporting for 45 seconds. You can force a refresh with
   `npx convex run eta:refreshForVehicle '{"vehicleId":"<id>"}'`.
3. **Geofence** — publish a position within 600 m of a student's pickup stop. Exactly one
   `Bus approaching <stop>` notification should appear for that student, with
   `dedupeKey = approach:<tripId>:<stopId>:<userId>`. Publishing again near the stop must not create
   another.
4. **Preferences** — turn off "Bus approaching my stop", start a fresh trip for a different day or
   use another student, and confirm no approach record is written. Trip-start and cancellation
   toggles behave the same way.
5. **Web Push** — set the VAPID variables, open **Notifications → Browser push on this device**,
   allow the browser prompt, then press **Send test notification**. The record appears in the list.
   Check the `pushState` field on that notification to see what the server actually achieved. If no
   push arrives, the state will be `failed`, `no_subscription` or `not_configured` — the UI does not
   pretend otherwise.

## Google Maps

Set `VITE_GOOGLE_MAPS_API_KEY` to render Google Maps on the tracking, pickup and dashboard screens.
`src/lib/google-maps.ts` loads the JavaScript API once per session; every map falls back to a
schematic preview built from real stop coordinates when the key is missing or the script fails.

Setup:

1. In Google Cloud, enable **Maps JavaScript API** for the project and make sure billing is on.
2. Create an API key under **APIs & Services → Credentials → Create credentials → API key**.
3. Restrict the key to **HTTP referrers** for the origins you actually use, for example
   `http://localhost:3000/*` and your production domain. Restrict the API scope to Maps JavaScript
   API.
4. Put the key in `.env` as `VITE_GOOGLE_MAPS_API_KEY=...` (never commit `.env`) and restart
   `npm run dev`. Vite inlines `VITE_*` values at build time, so rebuild after changing it.

The key is a browser key and is necessarily visible to clients; the HTTP-referrer restriction is
what protects it. No server-side Maps key is used.

Set `VITE_GOOGLE_MAPS_API_KEY` (Maps JavaScript API enabled) for real street imagery.
`src/lib/google-maps.ts` loads the API once and `src/components/map/route-map.tsx` falls back to a
schematic route preview when the key is missing or the script fails.
