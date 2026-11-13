import { ArrowDown, ArrowUp, MapPin, Plus, Users } from "lucide-react";
import * as React from "react";
import { useSearchParams } from "react-router-dom";

import { RouteMap } from "@/components/map/route-map";
import { EntityTable, type Column } from "@/components/shared/entity-table";
import { PageHeader } from "@/components/shared/page-header";
import { ConfirmDialog, RecordFormDialog, type FormField } from "@/components/shared/record-form";
import { TableToolbar } from "@/components/shared/section";
import { paginate, TablePagination } from "@/components/shared/table-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/form";
import { useCampusRide } from "@/data/store";
import { CAMPUS_LOCATION } from "@/data/mock";
import type { RouteStop } from "@/data/types";

export default function AdminStops() {
  const { db, createRow, updateRow, deleteRow, routeById, stopsByRoute, reorderStops } =
    useCampusRide();
  const [searchParams] = useSearchParams();
  const [query, setQuery] = React.useState("");
  const [routeFilter, setRouteFilter] = React.useState(searchParams.get("route") ?? "all");
  const [page, setPage] = React.useState(1);
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<RouteStop | null>(null);
  const [deleting, setDeleting] = React.useState<RouteStop | null>(null);

  const fields: FormField[] = [
    { name: "name", label: "Stop name", required: true, placeholder: "Hoodi Circle" },
    {
      name: "landmark",
      label: "Landmark",
      required: true,
      placeholder: "Near Hoodi Metro pillar 41",
      full: true,
    },
    {
      name: "routeId",
      label: "Route",
      type: "select",
      required: true,
      options: db.routes.map((route) => ({
        label: `${route.code} · ${route.name}`,
        value: route.id,
      })),
    },
    { name: "order", label: "Stop order", type: "number", required: true },
    { name: "morningTime", label: "Morning time", type: "time", required: true },
    { name: "eveningTime", label: "Evening time", type: "time", required: true },
    { name: "studentsCount", label: "Students boarding", type: "number", required: true },
    { name: "lat", label: "Latitude", type: "number", hint: "Used by the route map." },
    { name: "lng", label: "Longitude", type: "number", hint: "Used by the route map." },
  ];

  React.useEffect(() => {
    setPage(1);
  }, [query, routeFilter]);

  const stops = db.stops
    .filter((stop) => {
      const haystack = `${stop.name} ${stop.landmark}`.toLowerCase();
      const matchesQuery = !query || haystack.includes(query.toLowerCase());
      const matchesRoute = routeFilter === "all" || stop.routeId === routeFilter;
      return matchesQuery && matchesRoute;
    })
    .sort((a, b) => a.routeId.localeCompare(b.routeId) || a.order - b.order);
  const paged = paginate(stops, page);

  const moveStop = (stop: RouteStop, direction: -1 | 1) => {
    const ordered = stopsByRoute(stop.routeId);
    const index = ordered.findIndex((item) => item.id === stop.id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= ordered.length) return;
    const ids = ordered.map((item) => item.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    reorderStops(stop.routeId, ids);
  };

  const mapRouteId = routeFilter !== "all" ? routeFilter : db.routes[0]?.id;
  const mapStops = mapRouteId ? stopsByRoute(mapRouteId) : [];

  const handleSubmit = (values: Record<string, string>) => {
    const payload = {
      name: values.name,
      landmark: values.landmark,
      routeId: values.routeId,
      order: Number(values.order) || 1,
      morningTime: values.morningTime,
      eveningTime: values.eveningTime,
      studentsCount: Number(values.studentsCount) || 0,
      lat: Number(values.lat) || CAMPUS_LOCATION.lat + (Math.random() - 0.5) * 0.03,
      lng: Number(values.lng) || CAMPUS_LOCATION.lng + (Math.random() - 0.5) * 0.03,
    };
    if (editing) updateRow("stops", editing.id, payload);
    else createRow("stops", payload);
  };

  const columns: Column<RouteStop>[] = [
    {
      key: "stop",
      header: "Stop",
      render: (stop) => (
        <div className="flex items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-[11px] font-bold text-brand-700">
            {stop.order}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-ink">{stop.name}</p>
            <p className="truncate text-[11px] text-ink-muted">{stop.landmark}</p>
          </div>
        </div>
      ),
    },
    {
      key: "route",
      header: "Route",
      render: (stop) => (
        <Badge tone="brand" size="sm">
          {routeById(stop.routeId)?.code ?? "—"}
        </Badge>
      ),
    },
    {
      key: "morning",
      header: "Morning",
      render: (stop) => <span className="tabular text-[12px] text-ink-soft">{stop.morningTime}</span>,
    },
    {
      key: "evening",
      header: "Evening",
      hideOnMobile: true,
      render: (stop) => <span className="tabular text-[12px] text-ink-soft">{stop.eveningTime}</span>,
    },
    {
      key: "students",
      header: "Students",
      render: (stop) => (
        <span className="inline-flex items-center gap-1 text-[12px] tabular text-ink-soft">
          <Users className="size-3" /> {stop.studentsCount}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (stop) => (
        <div className="flex items-center justify-end gap-1 text-[12px] font-semibold">
          <button
            type="button"
            aria-label={`Move ${stop.name} earlier`}
            disabled={stop.order <= 1}
            onClick={(event) => {
              event.stopPropagation();
              moveStop(stop, -1);
            }}
            className="rounded-md p-1 text-ink-muted hover:bg-canvas hover:text-ink disabled:opacity-30"
          >
            <ArrowUp className="size-3.5" />
          </button>
          <button
            type="button"
            aria-label={`Move ${stop.name} later`}
            disabled={stop.order >= stopsByRoute(stop.routeId).length}
            onClick={(event) => {
              event.stopPropagation();
              moveStop(stop, 1);
            }}
            className="rounded-md p-1 text-ink-muted hover:bg-canvas hover:text-ink disabled:opacity-30"
          >
            <ArrowDown className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              setEditing(stop);
              setFormOpen(true);
            }}
            className="ml-1 text-brand-700 hover:text-brand-800"
          >
            Edit
          </button>
          <button
            onClick={(event) => {
              event.stopPropagation();
              setDeleting(stop);
            }}
            className="text-rose-600 hover:text-rose-700"
          >
            Remove
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Manage pickup stops"
        description={`${db.stops.length} boarding points across ${db.routes.length} routes.`}
        backTo="/admin"
        actions={
          <Button
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <Plus className="size-4" /> Add stop
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card className="overflow-hidden">
          <TableToolbar query={query} onQueryChange={setQuery} placeholder="Search stop or landmark">
            <Select
              value={routeFilter}
              onChange={(event) => setRouteFilter(event.target.value)}
              className="h-10 w-[190px] text-[13px]"
              aria-label="Filter by route"
            >
              <option value="all">All routes</option>
              {db.routes.map((route) => (
                <option key={route.id} value={route.id}>
                  {route.code} · {route.name}
                </option>
              ))}
            </Select>
          </TableToolbar>
          <EntityTable
            columns={columns}
            rows={paged.rows}
            onRowClick={(stop) => {
              setEditing(stop);
              setFormOpen(true);
            }}
            emptyMessage="No stops match this filter."
          />
          <TablePagination
            page={paged.page}
            pageCount={paged.pageCount}
            total={stops.length}
            from={paged.from}
            to={paged.to}
            onPageChange={setPage}
            label="stops"
          />
        </Card>

        <div className="space-y-4">
          <Card className="p-3">
            <div className="mb-2 flex items-center justify-between px-1">
              <p className="text-[12px] font-semibold text-ink">
                {routeById(mapRouteId ?? "")?.code ?? "Route"} map
              </p>
              <span className="text-[11px] text-ink-muted">{mapStops.length} stops</span>
            </div>
            <RouteMap stops={mapStops} height="260px" showLegend={false} />
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-2">
              <MapPin className="size-4 text-brand-700" />
              <p className="text-[13px] font-semibold text-ink">Boarding totals</p>
            </div>
            <ul className="mt-3 space-y-2.5">
              {db.routes.map((route) => {
                const total = stopsByRoute(route.id).reduce(
                  (sum, stop) => sum + stop.studentsCount,
                  0,
                );
                return (
                  <li key={route.id} className="flex items-center justify-between text-[12px]">
                    <span className="text-ink-soft">
                      {route.code} · {route.name}
                    </span>
                    <span className="rounded-full bg-canvas px-2 py-0.5 font-semibold tabular text-ink">
                      {total}
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-[11px] leading-relaxed text-ink-muted">
              Stop order controls the sequence students see in the app and on the map.
            </p>
          </Card>
        </div>
      </div>

      <RecordFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Edit pickup stop" : "Add pickup stop"}
        description="Times are shown to students exactly as entered."
        fields={fields}
        initialValues={
          editing
            ? {
                name: editing.name,
                landmark: editing.landmark,
                routeId: editing.routeId,
                order: String(editing.order),
                morningTime: editing.morningTime,
                eveningTime: editing.eveningTime,
                studentsCount: String(editing.studentsCount),
                lat: String(editing.lat),
                lng: String(editing.lng),
              }
            : { order: "1", morningTime: "07:00", eveningTime: "17:30", studentsCount: "0" }
        }
        submitLabel={editing ? "Save changes" : "Add stop"}
        onSubmit={handleSubmit}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={`Remove ${deleting?.name ?? "stop"}?`}
        description="Students assigned to this stop will need a new boarding point."
        confirmLabel="Remove stop"
        onConfirm={() => deleting && deleteRow("stops", deleting.id)}
      />
    </div>
  );
}
