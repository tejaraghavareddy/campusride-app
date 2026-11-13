import type { BadgeProps } from "@/components/ui/badge";
import type { DriverDuty, TripStatus, VehicleStatus } from "@/data/types";

type Tone = NonNullable<BadgeProps["tone"]>;

export const tripStatusMeta: Record<TripStatus, { label: string; tone: Tone }> = {
  scheduled: { label: "Scheduled", tone: "neutral" },
  boarding: { label: "Boarding", tone: "sky" },
  in_transit: { label: "In transit", tone: "brand" },
  completed: { label: "Completed", tone: "slate" },
  cancelled: { label: "Cancelled", tone: "rose" },
};

export const dutyMeta: Record<DriverDuty, { label: string; tone: Tone }> = {
  on_duty: { label: "On duty", tone: "brand" },
  off_duty: { label: "Off duty", tone: "neutral" },
  on_leave: { label: "On leave", tone: "amber" },
};

export const vehicleStatusMeta: Record<VehicleStatus, { label: string; tone: Tone }> = {
  active: { label: "In service", tone: "brand" },
  maintenance: { label: "Maintenance", tone: "amber" },
  inactive: { label: "Inactive", tone: "slate" },
};

export const notificationTone: Record<string, Tone> = {
  route: "brand",
  delay: "amber",
  trip: "sky",
  system: "violet",
};
