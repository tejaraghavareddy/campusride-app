import { CalendarDays, CheckCircle2, Clock, Download, TrendingUp, Users } from "lucide-react";
import * as React from "react";

import { EntityTable, type Column } from "@/components/shared/entity-table";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { TableToolbar } from "@/components/shared/section";
import { TripStatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/form";
import { useDriverContext } from "@/data/hooks";
import { useCampusRide } from "@/data/store";
import type { Trip } from "@/data/types";
import { formatClock, formatDate } from "@/lib/utils";

export default function TripHistory() {
  const { routeById } = useCampusRide();
  const { history, route, todaysTrips } = useDriverContext();
  const [query, setQuery] = React.useState("");
  const [direction, setDirection] = React.useState("all");

  const trips = [
    ...history,
    ...todaysTrips.filter((trip) => trip.status === "completed" && !history.some((item) => item.id === trip.id)),
  ]
    .filter((trip) => {
      const matchesQuery =
        !query ||
        trip.date.includes(query) ||
        routeById(trip.routeId)?.name.toLowerCase().includes(query.toLowerCase());
      const matchesDirection = direction === "all" || trip.direction === direction;
      return matchesQuery && matchesDirection;
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  const totalStudents = trips.reduce((sum, trip) => sum + trip.studentsOnBoard, 0);
  const onTime = trips.filter((trip) => trip.delayMin === 0).length;
  const avgDelay = trips.length
    ? Math.round(trips.reduce((sum, trip) => sum + trip.delayMin, 0) / trips.length)
    : 0;

  const columns: Column<Trip>[] = [
    {
      key: "date",
      header: "Date",
      render: (trip) => (
        <div>
          <p className="font-medium text-ink">{formatDate(trip.date)}</p>
          <p className="text-[11px] text-ink-muted capitalize">{trip.direction} trip</p>
        </div>
      ),
    },
    {
      key: "route",
      header: "Route",
      render: (trip) => (
        <span className="text-[12px] text-ink-soft">{routeById(trip.routeId)?.code}</span>
      ),
    },
    {
      key: "start",
      header: "Started",
      render: (trip) => (
        <span className="tabular text-[12px]">{trip.startedAt ? formatClock(trip.startedAt) : "—"}</span>
      ),
      hideOnMobile: true,
    },
    {
      key: "end",
      header: "Ended",
      render: (trip) => (
        <span className="tabular text-[12px]">{trip.endedAt ? formatClock(trip.endedAt) : "—"}</span>
      ),
      hideOnMobile: true,
    },
    {
      key: "students",
      header: "Students",
      render: (trip) => (
        <span className="tabular text-[12px]">
          {trip.studentsOnBoard}/{trip.capacity}
        </span>
      ),
    },
    {
      key: "delay",
      header: "Delay",
      render: (trip) =>
        trip.delayMin ? (
          <Badge tone="amber" size="sm">
            +{trip.delayMin} min
          </Badge>
        ) : (
          <Badge tone="brand" size="sm">
            On time
          </Badge>
        ),
    },
    {
      key: "status",
      header: "Status",
      render: (trip) => <TripStatusBadge status={trip.status} />,
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Trip history"
        description={`Completed trips on ${route.code} · ${route.name}`}
        backTo="/driver"
        actions={
          <Button variant="outline" size="sm">
            <Download className="size-4" /> Export CSV
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Trips completed" value={trips.length} icon={CheckCircle2} hint="Last 30 days" />
        <StatCard
          label="Students carried"
          value={totalStudents}
          icon={Users}
          tone="sky"
          hint="Across all trips"
        />
        <StatCard
          label="On-time trips"
          value={`${trips.length ? Math.round((onTime / trips.length) * 100) : 0}%`}
          icon={TrendingUp}
          tone="violet"
          hint={`${onTime} of ${trips.length} trips`}
        />
        <StatCard
          label="Average delay"
          value={`${avgDelay} min`}
          icon={Clock}
          tone="amber"
          hint="Reported by driver"
        />
      </div>

      <Card className="overflow-hidden">
        <TableToolbar
          query={query}
          onQueryChange={setQuery}
          placeholder="Search by date or route"
        >
          <div className="flex items-center gap-2">
            <CalendarDays className="size-4 text-ink-muted" />
            <Select
              value={direction}
              onChange={(event) => setDirection(event.target.value)}
              className="h-10 w-[150px] text-[13px]"
              aria-label="Filter by trip direction"
            >
              <option value="all">All trips</option>
              <option value="morning">Morning</option>
              <option value="evening">Evening</option>
            </Select>
          </div>
        </TableToolbar>
        <EntityTable
          columns={columns}
          rows={trips}
          emptyMessage="No completed trips match these filters."
        />
      </Card>
    </div>
  );
}
