import { Clock, Footprints, MapPin, Navigation, Phone, Users } from "lucide-react";
import * as React from "react";

import { RouteMap } from "@/components/map/route-map";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/misc";
import { useStudentContext } from "@/data/hooks";
import { COLLEGE } from "@/data/types";

export default function PickupPoint() {
  const { route, stops, stop, driver } = useStudentContext();
  const [twoStopAlert, setTwoStopAlert] = React.useState(true);
  const [delayAlert, setDelayAlert] = React.useState(true);
  const [eveningReminder, setEveningReminder] = React.useState(false);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pickup point"
        description="Where you board the bus each morning and the details that matter at the stop."
        backTo="/student"
      />

      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-4">
          <Card className="p-3 sm:p-4">
            <RouteMap stops={stops} height="300px" />
          </Card>

          <SectionCard title="Stop details" description={`${route.code} ${route.name}`}>
            <div className="flex items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white">
                <MapPin className="size-5" />
              </span>
              <div className="min-w-0">
                <h3 className="text-[15px] font-semibold text-ink">{stop.name}</h3>
                <p className="mt-0.5 text-[13px] text-ink-muted">{stop.landmark}</p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <Badge tone="brand" size="sm">
                    Stop {stop.order} of {stops.length}
                  </Badge>
                  <Badge tone="outline" size="sm">
                    <Users className="size-3" /> {stop.studentsCount} day scholars
                  </Badge>
                  <Badge tone="outline" size="sm">
                    <Footprints className="size-3" /> 4 min walk from gate
                  </Badge>
                </div>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {[
                { label: "Morning boarding", value: `${stop.morningTime} AM`, icon: Clock },
                { label: "Evening drop", value: `${stop.eveningTime} PM`, icon: Clock },
                { label: "Assigned bus", value: route.code, icon: Navigation },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-hairline bg-canvas/60 p-3.5">
                  <p className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-ink-muted">
                    <item.icon className="size-3" /> {item.label}
                  </p>
                  <p className="mt-1 text-sm font-semibold tabular text-ink">{item.value}</p>
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard title="Boarding instructions">
            <ul className="space-y-2.5 text-[13px] leading-relaxed text-ink-soft">
              {[
                "Reach the stop 5 minutes before the scheduled time — the bus waits a maximum of 2 minutes.",
                "Board from the footpath side and keep your ID card visible to the driver.",
                "Stay behind the yellow line until the bus comes to a complete stop.",
                "If you miss the bus, call the transport desk instead of chasing the vehicle.",
              ].map((tip) => (
                <li key={tip} className="flex gap-2.5">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand-500" />
                  {tip}
                </li>
              ))}
            </ul>
          </SectionCard>
        </div>

        <div className="space-y-4">
          <SectionCard title="Alerts for this stop">
            <div className="space-y-4">
              <Switch
                checked={twoStopAlert}
                onChange={setTwoStopAlert}
                label="Two stops away"
                description="Notify me when the bus is two stops from my pickup."
              />
              <div className="h-px bg-hairline" />
              <Switch
                checked={delayAlert}
                onChange={setDelayAlert}
                label="Delay alerts"
                description="Tell me as soon as the driver reports a delay."
              />
              <div className="h-px bg-hairline" />
              <Switch
                checked={eveningReminder}
                onChange={setEveningReminder}
                label="Evening reminder"
                description="Remind me 15 minutes before the return trip."
              />
            </div>
            <p className="mt-4 text-[11px] leading-relaxed text-ink-muted">
              Preferences are stored on this device only until student preferences are saved through
              Convex.
            </p>
          </SectionCard>

          <Card className="p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
              Need help at the stop?
            </p>
            <p className="mt-2 text-[13px] leading-relaxed text-ink-soft">
              The transport desk can confirm a boarding change or an alternate stop on the same
              route.
            </p>
            <div className="mt-3 space-y-2 text-[13px]">
              <a href={`tel:${COLLEGE.transportDesk.replace(/\s/g, "")}`} className="flex items-center gap-2 font-medium text-brand-700 hover:text-brand-800">
                <Phone className="size-3.5" /> {COLLEGE.transportDesk}
              </a>
              <a href={`tel:${driver?.phone.replace(/\s/g, "")}`} className="flex items-center gap-2 font-medium text-brand-700 hover:text-brand-800">
                <Phone className="size-3.5" /> Driver · {driver?.name}
              </a>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
