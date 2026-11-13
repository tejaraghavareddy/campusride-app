import {
  ArrowRight,
  BellRing,
  BusFront,
  CheckCircle2,
  Clock,
  MapPin,
  Navigation,
  Route as RouteIcon,
  ShieldCheck,
  Smartphone,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";

import { Logo } from "@/components/layout/logo";
import { RouteMap } from "@/components/map/route-map";
import { Avatar, Progress } from "@/components/ui/misc";
import { useCampusRide } from "@/data/store";
import { COLLEGE, type BusRoute } from "@/data/types";
import { formatDuration } from "@/lib/utils";

const features = [
  {
    icon: Navigation,
    title: "Live bus position",
    body: "The driver's phone shares GPS while a trip is running, so students see the bus move instead of guessing.",
  },
  {
    icon: RouteIcon,
    title: "Assigned route and stop",
    body: "Every day scholar sees only their bus, their route and the exact stop they board from.",
  },
  {
    icon: MapPin,
    title: "Clear pickup details",
    body: "Landmarks, boarding time and how many students board at your stop — no more standing at the wrong gate.",
  },
  {
    icon: Clock,
    title: "Morning and evening trips",
    body: "Both directions of the day with boarding, in-transit, delay and completion states.",
  },
  {
    icon: BellRing,
    title: "Timely notifications",
    body: "Bus two stops away, a reported delay or a pickup point change lands in the student's notification list.",
  },
  {
    icon: ShieldCheck,
    title: "Transport office control",
    body: "Admins manage students, drivers, vehicles, routes and stops, and watch every active trip in one place.",
  },
];

const steps = [
  {
    number: "01",
    title: "The driver starts the trip",
    body: "From the driver dashboard the bus is assigned a route and vehicle. Starting the trip opens the location session.",
  },
  {
    number: "02",
    title: "CampusRide records the position",
    body: "Each GPS ping from the driver app is stored against the route, which is what makes an ETA and progress possible.",
  },
  {
    number: "03",
    title: "Students board on time",
    body: "The student dashboard shows the next stop, live progress and the minutes left before the bus reaches their pickup point.",
  },
];

export default function Landing() {
  const { db, stopsByRoute } = useCampusRide();
  const featuredRoute =
    db.routes[0] ??
    ({
      id: "",
      code: "R-01",
      name: "Campus route",
      description: "",
      driverId: "",
      vehicleId: "",
      distanceKm: 0,
      durationMin: 0,
      status: "active" as const,
    } satisfies BusRoute);
  const featuredStops = stopsByRoute(featuredRoute.id);
  const featuredTrip = db.trips.find(
    (trip) => trip.routeId === featuredRoute.id && trip.direction === "morning",
  );
  const busPosition = db.livePositions.find((position) => position.routeId === featuredRoute.id);
  const featuredDriver = db.drivers.find((driver) => driver.id === featuredRoute.driverId);
  const featuredVehicle = db.vehicles.find((vehicle) => vehicle.id === featuredRoute.vehicleId);
  const nextStop = featuredStops.find((stop) => stop.id === busPosition?.nextStopId);

  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-40 border-b border-hairline/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />
          <nav className="hidden items-center gap-7 text-[13px] font-medium text-ink-soft md:flex">
            <a href="#features" className="transition-colors hover:text-brand-700">
              Features
            </a>
            <a href="#how-it-works" className="transition-colors hover:text-brand-700">
              How it works
            </a>
            <a href="#roles" className="transition-colors hover:text-brand-700">
              For your role
            </a>
            <a href="#routes" className="transition-colors hover:text-brand-700">
              Routes
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <Link
              to="/login"
              className="hidden rounded-xl px-3.5 py-2 text-[13px] font-semibold text-ink-soft transition-colors hover:bg-canvas sm:block"
            >
              Sign in
            </Link>
            <Link
              to="/student"
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-[13px] font-semibold text-white shadow-sm transition-all hover:bg-brand-700 hover:shadow-md active:scale-[0.98]"
            >
              Open app <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-hairline bg-[#fbfdfb]">
          <div
            className="pointer-events-none absolute inset-0 opacity-70 [mask-image:radial-gradient(70%_60%_at_60%_0%,black,transparent)]"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgb(11 31 24 / 0.04) 1px, transparent 1px), linear-gradient(to bottom, rgb(11 31 24 / 0.04) 1px, transparent 1px)",
              backgroundSize: "32px 32px",
            }}
          />
          <div className="relative mx-auto grid max-w-6xl gap-12 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-16">
            <div className="animate-fade-up">
              <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-brand-800 shadow-sm">
                <span className="size-1.5 rounded-full bg-brand-500" />
                For day scholars at {COLLEGE.name}
              </span>
              <h1 className="mt-5 text-[34px] font-extrabold leading-[1.08] tracking-tight text-ink sm:text-[46px]">
                Never miss your
                <br />
                college bus again.
              </h1>
              <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-ink-soft sm:text-base">
                CampusRide shows every student exactly where their assigned bus is, which stop is
                next, and when to walk out to the pickup point — using GPS shared from the driver's
                phone during a trip.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link
                  to="/student"
                  className="inline-flex h-12 items-center gap-2 rounded-xl bg-brand-600 px-6 text-sm font-semibold text-white shadow-sm transition-all hover:bg-brand-700 hover:shadow-lg active:scale-[0.99]"
                >
                  <Smartphone className="size-4" /> Explore the student app
                </Link>
                <Link
                  to="/login"
                  className="inline-flex h-12 items-center gap-2 rounded-xl border border-hairline bg-white px-5 text-sm font-semibold text-ink transition-all hover:border-brand-200 hover:bg-brand-50/50"
                >
                  Sign in to your account
                </Link>
              </div>

              <dl className="mt-10 grid max-w-lg grid-cols-2 gap-6 border-t border-hairline pt-6 sm:grid-cols-4">
                {[
                  { label: "Routes", value: db.routes.length },
                  { label: "Pickup stops", value: db.stops.length },
                  { label: "Buses", value: db.vehicles.length },
                  { label: "Day scholars", value: db.students.length },
                ].map((stat) => (
                  <div key={stat.label}>
                    <dd className="font-display text-2xl font-bold tabular text-ink">
                      {stat.value}
                    </dd>
                    <dt className="mt-0.5 text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                      {stat.label}
                    </dt>
                  </div>
                ))}
              </dl>
            </div>

            {/* Device preview */}
            <div className="relative mx-auto w-full max-w-[360px] animate-fade-up lg:mx-0 lg:ml-auto">
              <div className="absolute -inset-6 -z-10 rounded-[36px] bg-brand-50/70 blur-2xl" />
              <div className="overflow-hidden rounded-[30px] border border-hairline bg-white shadow-lifted">
                <div className="flex items-center justify-between border-b border-hairline px-5 py-4">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                      Tracking now
                    </p>
                    <p className="mt-0.5 text-[15px] font-semibold text-ink">
                      {featuredRoute.code} · {featuredRoute.name}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-semibold text-brand-700">
                    <span className="size-1.5 animate-pulse rounded-full bg-brand-500" />
                    Live
                  </span>
                </div>

                <div className="p-3">
                  <RouteMap
                    stops={featuredStops}
                    bus={
                      busPosition
                        ? {
                            lat: busPosition.lat,
                            lng: busPosition.lng,
                            label: featuredRoute.name,
                          }
                        : undefined
                    }
                    height="190px"
                    showLegend={false}
                  />
                </div>

                <div className="space-y-3 px-5 pb-5">
                  <div className="flex items-center justify-between rounded-xl border border-hairline bg-canvas px-3.5 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="flex size-8 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                        <MapPin className="size-4" />
                      </span>
                      <div>
                        <p className="text-[10px] font-medium uppercase tracking-wider text-ink-muted">
                          Next stop
                        </p>
                        <p className="text-[13px] font-semibold text-ink">
                          {nextStop?.name ?? "Campus main gate"}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-display text-lg font-bold tabular text-brand-700">
                        {busPosition ? "Live GPS" : "Awaiting GPS"}
                      </p>
                      <p className="text-[10px] text-ink-muted">
                        {busPosition ? "driver-reported position" : "no position yet"}
                      </p>
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[11px] text-ink-muted">
                      <span>{featuredStops.length} stops · {formatDuration(featuredRoute.durationMin)}</span>
                      <span className="font-semibold text-ink-soft">
                        {featuredTrip?.progressPct ?? 0}% of trip
                      </span>
                    </div>
                    <Progress value={featuredTrip?.progressPct ?? 0} />
                  </div>

                  <div className="flex items-center gap-2.5 border-t border-hairline pt-3">
                    <Avatar name={featuredDriver?.name ?? "Driver"} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-ink">
                        {featuredDriver?.name}
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        {featuredVehicle?.registration} · {featuredVehicle?.model}
                      </p>
                    </div>
                    <span className="rounded-lg bg-brand-50 px-2 py-1 text-[11px] font-semibold text-brand-700">
                      ★ {featuredDriver?.rating}
                    </span>
                  </div>
                </div>
              </div>

              <div className="absolute -bottom-5 -left-4 hidden items-center gap-2 rounded-xl border border-hairline bg-white px-3 py-2 shadow-lifted sm:flex">
                <span className="flex size-7 items-center justify-center rounded-lg bg-brand-600 text-white">
                  <BusFront className="size-3.5" />
                </span>
                <div>
                  <p className="text-[10px] text-ink-muted">Approaching your stop</p>
                  <p className="text-[12px] font-semibold text-ink">Hoodi Circle · 8 min</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="border-b border-hairline py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-700">
                Everything a day scholar needs
              </p>
              <h2 className="mt-3 text-[26px] font-bold leading-tight text-ink sm:text-[34px]">
                Built around one question: where is my bus?
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-ink-soft sm:text-base">
                One shared source of truth for students, drivers and the transport office — instead
                of phone calls between friends and a WhatsApp group.
              </p>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {features.map((feature) => (
                <div
                  key={feature.title}
                  className="group rounded-2xl border border-hairline bg-white p-5 shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lifted"
                >
                  <span className="flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700 transition-colors group-hover:bg-brand-600 group-hover:text-white">
                    <feature.icon className="size-[18px]" />
                  </span>
                  <h3 className="mt-4 text-[15px] font-semibold text-ink">{feature.title}</h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-ink-muted">{feature.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="border-b border-hairline bg-[#fbfdfb] py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-700">
                  How it works
                </p>
                <h2 className="mt-3 text-[26px] font-bold leading-tight text-ink sm:text-[34px]">
                  A driver starts the trip. Everyone else sees it.
                </h2>
                <p className="mt-3 max-w-md text-sm leading-relaxed text-ink-soft">
                  Tracking only runs while a trip is live, so the app never invents a position for a
                  parked bus.
                </p>
                <div className="mt-6 inline-flex items-center gap-2 rounded-xl border border-hairline bg-white px-3.5 py-2.5 text-[12px] text-ink-soft">
                  <ShieldCheck className="size-4 text-brand-700" />
                  Trip state, GPS and routes match the Convex schema in this build.
                </div>
              </div>

              <div className="space-y-3">
                {steps.map((step) => (
                  <div
                    key={step.number}
                    className="flex gap-4 rounded-2xl border border-hairline bg-white p-5 shadow-soft"
                  >
                    <span className="font-display text-sm font-bold text-brand-700">{step.number}</span>
                    <div>
                      <h3 className="text-[15px] font-semibold text-ink">{step.title}</h3>
                      <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">{step.body}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Roles */}
        <section id="roles" className="border-b border-hairline py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-700">
                  Three roles, one system
                </p>
                <h2 className="mt-3 text-[26px] font-bold leading-tight text-ink sm:text-[34px]">
                  Sign in as who you are
                </h2>
              </div>
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand-700 hover:text-brand-800"
              >
                Go to sign in <ArrowRight className="size-4" />
              </Link>
            </div>

            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {[
                {
                  title: "Students",
                  to: "/student",
                  icon: Users,
                  points: [
                    "Live map of your assigned bus",
                    "Pickup point, landmark and time",
                    "Trip status for both directions",
                    "Delay and arrival notifications",
                  ],
                },
                {
                  title: "Drivers",
                  to: "/driver",
                  icon: Navigation,
                  points: [
                    "Today's assigned vehicle and route",
                    "Start and end the trip",
                    "GPS sharing status",
                    "Complete trip history",
                  ],
                },
                {
                  title: "Transport admin",
                  to: "/admin",
                  icon: ShieldCheck,
                  points: [
                    "Students, drivers and fleet records",
                    "Routes and pickup stops",
                    "Live monitoring of active trips",
                    "Occupancy and delay overview",
                  ],
                },
              ].map((role) => (
                <div
                  key={role.title}
                  className="flex flex-col rounded-2xl border border-hairline bg-white p-5 shadow-soft transition-all duration-300 hover:border-brand-200 hover:shadow-lifted"
                >
                  <span className="flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                    <role.icon className="size-[18px]" />
                  </span>
                  <h3 className="mt-4 font-display text-lg font-bold text-ink">{role.title}</h3>
                  <ul className="mt-3 flex-1 space-y-2">
                    {role.points.map((point) => (
                      <li key={point} className="flex items-start gap-2 text-[13px] text-ink-soft">
                        <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-brand-600" />
                        {point}
                      </li>
                    ))}
                  </ul>
                  <Link
                    to={role.to}
                    className="mt-5 inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand-700 hover:text-brand-800"
                  >
                    Open {role.title.split(" ")[0].toLowerCase()} view <ArrowRight className="size-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Routes */}
        <section id="routes" className="border-b border-hairline bg-[#fbfdfb] py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-700">
                Current coverage
              </p>
              <h2 className="mt-3 text-[26px] font-bold leading-tight text-ink sm:text-[34px]">
                {db.routes.length} routes across {COLLEGE.city}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-ink-soft">
                Each route is bound to one driver, one vehicle and an ordered list of pickup stops
                with morning and evening timings.
              </p>
            </div>

            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              {db.routes.map((route) => {
                const routeStops = stopsByRoute(route.id);
                const driver = db.drivers.find((item) => item.id === route.driverId);
                return (
                  <div
                    key={route.id}
                    className="flex items-center gap-4 rounded-2xl border border-hairline bg-white p-4 shadow-soft"
                  >
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 font-display text-[13px] font-bold text-brand-700">
                      {route.code.replace("R-", "")}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">{route.name}</p>
                      <p className="mt-0.5 truncate text-xs text-ink-muted">
                        {routeStops.length} stops · {route.distanceKm} km · {driver?.name}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-[13px] font-semibold tabular text-ink">
                        {routeStops[0]?.morningTime}
                      </p>
                      <p className="text-[10px] uppercase tracking-wider text-ink-muted">first stop</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="relative overflow-hidden rounded-3xl bg-brand-700 px-6 py-10 sm:px-12 sm:py-14">
              <div
                className="pointer-events-none absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    "radial-gradient(circle at 80% 20%, white 0, transparent 45%), radial-gradient(circle at 10% 90%, white 0, transparent 40%)",
                }}
              />
              <div className="relative flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
                <div className="max-w-xl">
                  <h2 className="text-[24px] font-bold leading-tight text-white sm:text-[30px]">
                    Your bus is already on its way.
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-brand-50/90">
                    Open the app with your college account to see your assigned route, pickup point
                    and today's trip.
                  </p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Link
                    to="/login"
                    className="inline-flex h-11 items-center gap-2 rounded-xl bg-white px-5 text-sm font-semibold text-brand-800 shadow-sm transition-transform hover:scale-[1.02]"
                  >
                    Sign in <ArrowRight className="size-4" />
                  </Link>
                  <Link
                    to="/admin"
                    className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/30 px-5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
                  >
                    Admin console
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-hairline bg-white py-10">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <Logo />
            <p className="mt-3 max-w-xs text-xs leading-relaxed text-ink-muted">
              College transportation tracking for {COLLEGE.name}, {COLLEGE.city}. Operated by the
              campus transport office.
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink">Product</p>
            <ul className="mt-3 space-y-2 text-[13px] text-ink-muted">
              <li>
                <Link to="/student" className="hover:text-brand-700">
                  Student app
                </Link>
              </li>
              <li>
                <Link to="/driver" className="hover:text-brand-700">
                  Driver app
                </Link>
              </li>
              <li>
                <Link to="/admin" className="hover:text-brand-700">
                  Admin console
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink">Transport desk</p>
            <ul className="mt-3 space-y-2 text-[13px] text-ink-muted">
              <li>{COLLEGE.transportDesk}</li>
              <li>{COLLEGE.transportEmail}</li>
              <li>Mon–Sat · 7 AM – 7 PM</li>
            </ul>
          </div>
        </div>
        <div className="mx-auto mt-8 flex max-w-6xl flex-col gap-2 border-t border-hairline px-4 pt-6 text-[11px] text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© {new Date().getFullYear()} {COLLEGE.name}. All rights reserved.</p>
          <p>Preview build · demo data · no live GPS connected</p>
        </div>
      </footer>
    </div>
  );
}
