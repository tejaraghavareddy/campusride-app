import {
  Bell,
  Bus,
  ClipboardList,
  Gauge,
  History,
  LayoutDashboard,
  MapPin,
  MapPinned,
  Radio,
  Route as RouteIcon,
  User,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import type { Role } from "@/data/types";

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  end?: boolean;
  primary?: boolean;
  badgeKey?: "notifications";
}

export const roleMeta: Record<Role, { label: string; dashboard: string; description: string }> = {
  student: {
    label: "Student",
    dashboard: "/student",
    description: "Track your assigned bus and pickup point",
  },
  driver: {
    label: "Driver",
    dashboard: "/driver",
    description: "Run your trip and share vehicle status",
  },
  admin: {
    label: "Transport admin",
    dashboard: "/admin",
    description: "Manage fleet, routes and live trips",
  },
};

export const navByRole: Record<Role, NavItem[]> = {
  student: [
    { label: "Dashboard", to: "/student", icon: LayoutDashboard, end: true, primary: true },
    { label: "Live tracking", to: "/student/tracking", icon: MapPinned, primary: true },
    { label: "My route", to: "/student/route", icon: RouteIcon, primary: true },
    { label: "Pickup point", to: "/student/pickup", icon: MapPin, primary: true },
    { label: "Trip status", to: "/student/trip", icon: ClipboardList },
    { label: "Notifications", to: "/student/notifications", icon: Bell, badgeKey: "notifications" },
    { label: "Profile", to: "/student/profile", icon: User },
  ],
  driver: [
    { label: "Dashboard", to: "/driver", icon: Gauge, end: true, primary: true },
    { label: "My vehicle", to: "/driver/vehicle", icon: Bus, primary: true },
    { label: "My route", to: "/driver/route", icon: RouteIcon, primary: true },
    { label: "Trip control", to: "/driver/trip", icon: Radio, primary: true },
    { label: "Trip history", to: "/driver/history", icon: History },
  ],
  admin: [
    { label: "Dashboard", to: "/admin", icon: LayoutDashboard, end: true, primary: true },
    { label: "Active trips", to: "/admin/monitoring", icon: Radio, primary: true },
    { label: "Students", to: "/admin/students", icon: Users, primary: true },
    { label: "Drivers", to: "/admin/drivers", icon: User, primary: true },
    { label: "Vehicles", to: "/admin/vehicles", icon: Bus },
    { label: "Routes", to: "/admin/routes", icon: RouteIcon },
    { label: "Pickup stops", to: "/admin/stops", icon: MapPin },
  ],
};

export function titleForPath(role: Role, pathname: string) {
  const items = navByRole[role];
  const match = [...items]
    .sort((a, b) => b.to.length - a.to.length)
    .find((item) => pathname === item.to || pathname.startsWith(`${item.to}/`));
  return match?.label ?? roleMeta[role].label;
}
