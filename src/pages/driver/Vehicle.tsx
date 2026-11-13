import { BusFront, CalendarCheck, Gauge, Satellite, ShieldCheck, Wrench } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { DetailRow, SectionCard } from "@/components/shared/section";
import { VehicleStatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/misc";
import { useDriverContext } from "@/data/hooks";
import { useCampusRide } from "@/data/store";
import { resolveLocationIntervalMs } from "@/lib/tracking";
import { formatDate } from "@/lib/utils";

export default function DriverVehicle() {
  const { currentDriver } = useCampusRide();
  const { vehicle, route, stops } = useDriverContext();

  const expected = stops.reduce((sum, stop) => sum + stop.studentsCount, 0);
  const seatUse = Math.round((expected / (vehicle?.capacity ?? 1)) * 100);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Assigned vehicle"
        description="The bus you drive for this route, its documents and equipment status."
        backTo="/driver"
        actions={vehicle ? <VehicleStatusBadge status={vehicle.status} /> : null}
      />

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline bg-brand-50/50 px-5 py-5">
              <div className="flex items-center gap-4">
                <span className="flex size-14 items-center justify-center rounded-2xl bg-white text-brand-700 shadow-sm ring-1 ring-hairline">
                  <BusFront className="size-7" />
                </span>
                <div>
                  <p className="font-display text-xl font-bold tabular text-ink">
                    {vehicle?.registration}
                  </p>
                  <p className="text-[13px] text-ink-muted">{vehicle?.model}</p>
                </div>
              </div>
              <Badge tone="brand" size="lg">
                {route.code} · {route.name}
              </Badge>
            </div>

            <div className="grid gap-px bg-hairline sm:grid-cols-3">
              {[
                { label: "Seats", value: `${vehicle?.capacity}`, icon: BusFront },
                { label: "Students assigned", value: `${expected}`, icon: ShieldCheck },
                { label: "Route stops", value: `${stops.length}`, icon: Gauge },
              ].map((item) => (
                <div key={item.label} className="bg-white px-5 py-4">
                  <p className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-ink-muted">
                    <item.icon className="size-3" /> {item.label}
                  </p>
                  <p className="mt-1 font-display text-lg font-bold tabular text-ink">
                    {item.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="space-y-4 px-5 py-5">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[11px] text-ink-muted">
                  <span>Seat utilisation on this route</span>
                  <span className="font-semibold tabular text-ink-soft">{seatUse}%</span>
                </div>
                <Progress value={seatUse} tone={seatUse > 95 ? "amber" : "brand"} />
              </div>

              <div className="divide-y divide-hairline">
                <DetailRow label="GPS device" value={vehicle?.gpsDeviceId} />
                <DetailRow label="Last service" value={vehicle ? formatDate(vehicle.lastServiceOn) : "—"} />
                <DetailRow label="Insurance valid till" value={vehicle?.insuranceValidTill} />
                <DetailRow label="Assigned driver" value={currentDriver.name} />
                <DetailRow label="Licence" value={currentDriver.licenseNo} />
              </div>
            </div>
          </Card>

          <SectionCard title="Equipment checklist" description="Checked by the driver before departure">
            <ul className="grid gap-2.5 sm:grid-cols-2">
              {[
                { label: "Fire extinguisher", ok: true },
                { label: "First aid box", ok: true },
                { label: "Emergency exit", ok: true },
                { label: "GPS device online", ok: vehicle?.status === "active" },
                { label: "Seat belts (front row)", ok: true },
                { label: "CCTV camera", ok: true },
              ].map((item) => (
                <li
                  key={item.label}
                  className="flex items-center justify-between rounded-xl border border-hairline px-3.5 py-2.5 text-[12px]"
                >
                  <span className="text-ink-soft">{item.label}</span>
                  <span
                    className={
                      item.ok
                        ? "font-semibold text-brand-700"
                        : "font-semibold text-amber-700"
                    }
                  >
                    {item.ok ? "OK" : "Check"}
                  </span>
                </li>
              ))}
            </ul>
          </SectionCard>
        </div>

        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex items-center gap-2">
              <Wrench className="size-4 text-brand-700" />
              <p className="text-[13px] font-semibold text-ink">Maintenance</p>
            </div>
            <p className="mt-2 text-[12px] leading-relaxed text-ink-muted">
              Report any issue to the transport office before the next trip. Do not start a trip in
              a vehicle flagged for maintenance.
            </p>
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-[11px] leading-relaxed text-amber-900">
              This vehicle is due for its next service in 12 days. The transport desk has been
              notified.
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-2">
              <Satellite className="size-4 text-brand-700" />
              <p className="text-[13px] font-semibold text-ink">GPS device</p>
            </div>
            <div className="mt-3 space-y-2 text-[12px]">
              <div className="flex justify-between">
                <span className="text-ink-muted">Device ID</span>
                <span className="font-medium text-ink">{vehicle?.gpsDeviceId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Status</span>
                <span className="font-medium text-brand-700">
                  {vehicle?.status === "active" ? "Online" : "Offline"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Reporting interval</span>
                <span className="font-medium text-ink">
                  {Math.round(resolveLocationIntervalMs() / 1000)} seconds
                </span>
              </div>
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-2">
              <CalendarCheck className="size-4 text-brand-700" />
              <p className="text-[13px] font-semibold text-ink">Documents</p>
            </div>
            <div className="mt-3 space-y-2 text-[12px]">
              <div className="flex justify-between">
                <span className="text-ink-muted">Insurance</span>
                <span className="font-medium text-ink">{vehicle?.insuranceValidTill}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Fitness certificate</span>
                <span className="font-medium text-brand-700">Valid</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Permit</span>
                <span className="font-medium text-brand-700">Valid</span>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
