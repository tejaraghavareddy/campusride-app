import { Badge } from "@/components/ui/badge";
import type { DriverDuty, TripStatus, VehicleStatus } from "@/data/types";
import { dutyMeta, tripStatusMeta, vehicleStatusMeta } from "@/lib/status";
import { cn } from "@/lib/utils";

export function TripStatusBadge({ status, className }: { status: TripStatus; className?: string }) {
  const meta = tripStatusMeta[status];
  const live = status === "in_transit" || status === "boarding";
  return (
    <Badge tone={meta.tone} className={cn("capitalize", className)} dot={live}>
      {meta.label}
    </Badge>
  );
}

export function DutyBadge({ duty }: { duty: DriverDuty }) {
  const meta = dutyMeta[duty];
  return (
    <Badge tone={meta.tone} dot>
      {meta.label}
    </Badge>
  );
}

export function VehicleStatusBadge({ status }: { status: VehicleStatus }) {
  const meta = vehicleStatusMeta[status];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

export function ActiveDot({ label }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-xs font-semibold text-brand-700">
      <span className="relative flex size-2">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand-500 opacity-70" />
        <span className="relative inline-flex size-2 rounded-full bg-brand-600" />
      </span>
      {label}
    </span>
  );
}
