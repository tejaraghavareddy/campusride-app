import { ArrowRight, MapPin, Plus } from "lucide-react";
import * as React from "react";
import { Link } from "react-router-dom";

import { EntityTable, type Column } from "@/components/shared/entity-table";
import { PageHeader } from "@/components/shared/page-header";
import { ConfirmDialog, RecordFormDialog, type FormField } from "@/components/shared/record-form";
import { TableToolbar } from "@/components/shared/section";
import { paginate, TablePagination } from "@/components/shared/table-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/misc";
import { useCampusRide } from "@/data/store";
import type { BusRoute } from "@/data/types";
import { formatDuration } from "@/lib/utils";

export default function AdminRoutes() {
  const { db, createRow, updateRow, deleteRow, stopsByRoute, vehicleById, driverById } = useCampusRide();
  const [query, setQuery] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<BusRoute | null>(null);
  const [deleting, setDeleting] = React.useState<BusRoute | null>(null);

  const fields: FormField[] = [
    { name: "code", label: "Route code", required: true, placeholder: "R-05" },
    { name: "name", label: "Route name", required: true, placeholder: "Electronic City Line" },
    {
      name: "description",
      label: "Stop summary",
      type: "textarea",
      full: true,
      placeholder: "Origin → stops → campus",
    },
    { name: "distanceKm", label: "Distance (km)", type: "number", required: true },
    { name: "durationMin", label: "Duration (minutes)", type: "number", required: true },
    {
      name: "driverId",
      label: "Driver",
      type: "select",
      required: true,
      options: db.drivers.map((driver) => ({ label: driver.name, value: driver.id })),
    },
    {
      name: "vehicleId",
      label: "Vehicle",
      type: "select",
      required: true,
      options: db.vehicles.map((vehicle) => ({
        label: `${vehicle.registration} · ${vehicle.capacity} seats`,
        value: vehicle.id,
      })),
    },
    {
      name: "status",
      label: "Status",
      type: "select",
      required: true,
      options: [
        { label: "Active", value: "active" },
        { label: "Inactive", value: "inactive" },
      ],
    },
  ];

  React.useEffect(() => {
    setPage(1);
  }, [query]);

  const routes = db.routes.filter((route) => {
    const haystack = `${route.code} ${route.name} ${route.description}`.toLowerCase();
    return !query || haystack.includes(query.toLowerCase());
  });
  const paged = paginate(routes, page);

  const handleSubmit = (values: Record<string, string>) => {
    const payload = {
      code: values.code.toUpperCase(),
      name: values.name,
      description: values.description,
      driverId: values.driverId,
      vehicleId: values.vehicleId,
      distanceKm: Number(values.distanceKm) || 0,
      durationMin: Number(values.durationMin) || 0,
      status: (values.status === "inactive" ? "inactive" : "active") as BusRoute["status"],
    };
    if (editing) updateRow("routes", editing.id, payload);
    else createRow("routes", payload);
  };

  const columns: Column<BusRoute>[] = [
    {
      key: "route",
      header: "Route",
      render: (route) => (
        <div className="flex items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-[11px] font-bold text-brand-700">
            {route.code.replace("R-", "")}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-ink">{route.name}</p>
            <p className="truncate text-[11px] text-ink-muted">{route.code}</p>
          </div>
        </div>
      ),
    },
    {
      key: "stops",
      header: "Stops",
      render: (route) => (
        <span className="text-[12px] tabular text-ink-soft">{stopsByRoute(route.id).length}</span>
      ),
    },
    {
      key: "driver",
      header: "Driver",
      hideOnMobile: true,
      render: (route) => (
        <span className="text-[12px] text-ink-soft">{driverById(route.driverId)?.name ?? "—"}</span>
      ),
    },
    {
      key: "vehicle",
      header: "Vehicle",
      hideOnMobile: true,
      render: (route) => (
        <span className="tabular text-[12px] text-ink-soft">
          {vehicleById(route.vehicleId)?.registration ?? "—"}
        </span>
      ),
    },
    {
      key: "length",
      header: "Distance",
      hideOnMobile: true,
      render: (route) => (
        <span className="text-[12px] tabular text-ink-soft">
          {route.distanceKm} km · {formatDuration(route.durationMin)}
        </span>
      ),
    },
    {
      key: "load",
      header: "Seat use",
      render: (route) => {
        const assigned = stopsByRoute(route.id).reduce((sum, stop) => sum + stop.studentsCount, 0);
        const capacity = vehicleById(route.vehicleId)?.capacity ?? 1;
        const load = Math.round((assigned / capacity) * 100);
        return (
          <div className="w-24">
            <div className="mb-1 text-[11px] tabular text-ink-muted">{load}%</div>
            <Progress value={load} tone={load > 92 ? "amber" : "brand"} />
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      render: (route) => (
        <Badge tone={route.status === "active" ? "brand" : "neutral"} size="sm" className="capitalize">
          {route.status}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (route) => (
        <div className="flex items-center justify-end gap-2 text-[12px] font-semibold">
          <button
            onClick={(event) => {
              event.stopPropagation();
              setEditing(route);
              setFormOpen(true);
            }}
            className="text-brand-700 hover:text-brand-800"
          >
            Edit
          </button>
          <button
            onClick={(event) => {
              event.stopPropagation();
              setDeleting(route);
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
        title="Manage routes"
        description="Each route binds one driver, one vehicle and an ordered set of pickup stops."
        backTo="/admin"
        actions={
          <>
            <Link
              to="/admin/stops"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-hairline bg-white px-4 text-[13px] font-semibold text-ink-soft transition-colors hover:border-brand-200 hover:text-brand-700"
            >
              <MapPin className="size-4" /> Pickup stops
            </Link>
            <Button
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              <Plus className="size-4" /> Add route
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {db.routes.map((route) => {
          const stops = stopsByRoute(route.id);
          return (
            <Card key={route.id} className="p-4">
              <div className="flex items-center justify-between">
                <Badge tone="brand" size="sm">
                  {route.code}
                </Badge>
                <span className="text-[11px] text-ink-muted">{stops.length} stops</span>
              </div>
              <p className="mt-2 truncate text-[13px] font-semibold text-ink">{route.name}</p>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                {route.distanceKm} km · {formatDuration(route.durationMin)}
              </p>
              <Link
                to={`/admin/stops?route=${route.id}`}
                className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 hover:text-brand-800"
              >
                View stops <ArrowRight className="size-3" />
              </Link>
            </Card>
          );
        })}
      </div>

      <Card className="overflow-hidden">
        <TableToolbar query={query} onQueryChange={setQuery} placeholder="Search route code or name" />
        <EntityTable
          columns={columns}
          rows={paged.rows}
          onRowClick={(route) => {
            setEditing(route);
            setFormOpen(true);
          }}
          emptyMessage="No routes match this search."
        />
        <TablePagination
          page={paged.page}
          pageCount={paged.pageCount}
          total={routes.length}
          from={paged.from}
          to={paged.to}
          onPageChange={setPage}
          label="routes"
        />
      </Card>

      <RecordFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Edit route" : "Add route"}
        description="Pickup stops are managed separately and linked by route."
        fields={fields}
        initialValues={
          editing
            ? {
                code: editing.code,
                name: editing.name,
                description: editing.description,
                distanceKm: String(editing.distanceKm),
                durationMin: String(editing.durationMin),
                driverId: editing.driverId,
                vehicleId: editing.vehicleId,
                status: editing.status,
              }
            : { status: "active" }
        }
        submitLabel={editing ? "Save changes" : "Add route"}
        onSubmit={handleSubmit}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={`Remove ${deleting?.name ?? "route"}?`}
        description="Students assigned to this route will lose their bus until they are reassigned."
        confirmLabel="Remove route"
        onConfirm={() => deleting && deleteRow("routes", deleting.id)}
      />
    </div>
  );
}
