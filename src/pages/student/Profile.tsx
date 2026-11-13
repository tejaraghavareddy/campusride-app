import { GraduationCap, Mail, MapPin, Phone, Route as RouteIcon, ShieldCheck, User } from "lucide-react";
import * as React from "react";
import { Link } from "react-router-dom";

import { PageHeader } from "@/components/shared/page-header";
import { DetailRow, SectionCard } from "@/components/shared/section";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Avatar, Switch } from "@/components/ui/misc";
import { useStudentContext } from "@/data/hooks";
import { useCampusRide } from "@/data/store";
import { COLLEGE } from "@/data/types";
import { formatDate } from "@/lib/utils";

export default function Profile() {
  const { currentStudent } = useCampusRide();
  const { route, stop, driver, vehicle } = useStudentContext();
  const [arrivalAlerts, setArrivalAlerts] = React.useState(true);
  const [delayAlerts, setDelayAlerts] = React.useState(true);
  const [eveningAlerts, setEveningAlerts] = React.useState(false);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Profile"
        description="Your student record, transport assignment and notification preferences."
        backTo="/student"
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_1.35fr]">
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="h-20 bg-brand-600" />
            <div className="px-5 pb-5">
              <div className="-mt-8 flex items-end justify-between">
                <Avatar name={currentStudent.name} size="lg" className="ring-4 ring-white" />
                <Badge tone="brand" size="sm" className="mb-1">
                  Day scholar
                </Badge>
              </div>
              <h2 className="mt-3 text-lg font-bold text-ink">{currentStudent.name}</h2>
              <p className="text-[13px] text-ink-muted">
                {currentStudent.rollNo} · Year {currentStudent.year}
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Badge tone="outline" size="sm">
                  <GraduationCap className="size-3" /> {currentStudent.department}
                </Badge>
                <Badge tone="brand" size="sm">
                  {route.code}
                </Badge>
              </div>

              <div className="mt-4 space-y-2 border-t border-hairline pt-3">
                <p className="flex items-center gap-2 text-[12px] text-ink-soft">
                  <Mail className="size-3.5 text-ink-muted" /> {currentStudent.email}
                </p>
                <p className="flex items-center gap-2 text-[12px] text-ink-soft">
                  <Phone className="size-3.5 text-ink-muted" /> {currentStudent.phone}
                </p>
                <p className="flex items-center gap-2 text-[12px] text-ink-soft">
                  <MapPin className="size-3.5 text-ink-muted" /> {stop.name}
                </p>
              </div>
            </div>
          </Card>

          <Card className="p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
              Transport assignment
            </p>
            <div className="mt-2 divide-y divide-hairline">
              <DetailRow label="Route" value={`${route.code} · ${route.name}`} />
              <DetailRow label="Pickup stop" value={stop.name} />
              <DetailRow label="Boarding time" value={`${stop.morningTime} AM`} />
              <DetailRow label="Drop time" value={`${stop.eveningTime} PM`} />
              <DetailRow label="Vehicle" value={vehicle?.registration ?? "—"} />
              <DetailRow label="Driver" value={driver?.name ?? "—"} />
              <DetailRow label="Enrolled since" value={formatDate(currentStudent.joinedOn)} />
            </div>
            <Link
              to="/student/route"
              className="mt-3 inline-flex items-center gap-1.5 text-[12px] font-semibold text-brand-700 hover:text-brand-800"
            >
              <RouteIcon className="size-3.5" /> View full route
            </Link>
          </Card>
        </div>

        <div className="space-y-4">
          <SectionCard title="Notification preferences">
            <div className="space-y-4">
              <Switch
                checked={arrivalAlerts}
                onChange={setArrivalAlerts}
                label="Arrival alerts"
                description="Notify me when the bus is two stops away from my pickup point."
              />
              <div className="h-px bg-hairline" />
              <Switch
                checked={delayAlerts}
                onChange={setDelayAlerts}
                label="Delay alerts"
                description="Send a notification when the driver reports a delay."
              />
              <div className="h-px bg-hairline" />
              <Switch
                checked={eveningAlerts}
                onChange={setEveningAlerts}
                label="Evening trip reminders"
                description="Remind me before the return trip leaves campus."
              />
            </div>
            <p className="mt-4 text-[11px] text-ink-muted">
              Preferences are local to this preview device until Convex preferences are connected.
            </p>
          </SectionCard>

          <SectionCard title="Account and privacy">
            <div className="space-y-3 text-[13px]">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-700" />
                <p className="text-ink-soft">
                  Your location is never shared with other students. Only the driver's phone
                  publishes GPS while a trip is active.
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <User className="mt-0.5 size-4 shrink-0 text-brand-700" />
                <p className="text-ink-soft">
                  To update your name, department, phone number or guardian contact, visit the
                  transport desk with your ID card.
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-xl bg-canvas p-3.5">
              <div className="flex justify-between text-[12px]">
                <span className="text-ink-muted">Guardian contact</span>
                <span className="font-medium tabular text-ink">{currentStudent.guardianPhone}</span>
              </div>
              <div className="mt-2 flex justify-between text-[12px]">
                <span className="text-ink-muted">Transport desk</span>
                <span className="font-medium text-ink">{COLLEGE.transportDesk}</span>
              </div>
            </div>
          </SectionCard>

        </div>
      </div>
    </div>
  );
}
