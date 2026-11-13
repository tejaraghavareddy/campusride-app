import { BusFront, Plus } from "lucide-react";
import * as React from "react";

import { EntityTable, type Column } from "@/components/shared/entity-table";
import { PageHeader } from "@/components/shared/page-header";
import { ConfirmDialog } from "@/components/shared/record-form";
import { TableToolbar } from "@/components/shared/section";
import { VehicleStatusBadge } from "@/components/shared/status-badge";
import { paginate, TablePagination } from "@/components/shared/table-pagination";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/form";
import { useCampusRide } from "@/data/store";
import type { Vehicle, VehicleStatus } from "@/data/types";
import { formatDate } from "@/lib/utils";

interface VehicleDraft {
  registration: string;
  busNumber: string;
  model: string;
  capacity: string;
  gpsDeviceId: string;
  lastServiceOn: string;
  insuranceValidTill: string;
  status: VehicleStatus;
  routeId: string;
  driverId: string;
}

const emptyDraft: VehicleDraft = {
  registration: "",
  busNumber: "",
  model: "",
  capacity: "",
  gpsDeviceId: "",
  lastServiceOn: "",
  insuranceValidTill: "",
  status: "active",
  routeId: "",
  driverId: "",
};

function draftFrom(vehicle: Vehicle): VehicleDraft {
  return {
    registration: vehicle.registration,
    busNumber: vehicle.registration,
    model: vehicle.model,
    capacity: String(vehicle.capacity),
    gpsDeviceId: vehicle.gpsDeviceId,
    lastServiceOn: vehicle.lastServiceOn,
    insuranceValidTill: vehicle.insuranceValidTill,
    status: vehicle.status,
    routeId: vehicle.routeId,
    driverId: vehicle.driverId,
  };
}

export default function AdminVehicles() {
  const { db, createRow, updateRow, deleteRow, driverById, routeById, vehicleById } = useCampusRide();

  const [query, setQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const [deleting, setDeleting] = React.useState<Vehicle | null>(null);
  const [editing, setEditing] = React.useState<Vehicle | null>(null);
  const [draft, setDraft] = React.useState<VehicleDraft | null>(null);
  const [formError, setFormError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setPage(1);
  }, [query, statusFilter]);

  const vehicles = db.vehicles.filter((vehicle) => {
    const haystack = `${vehicle.registration} ${vehicle.model} ${vehicle.gpsDeviceId}`.toLowerCase();
    return (
      (!query || haystack.includes(query.toLowerCase())) &&
      (statusFilter === "all" || vehicle.status === statusFilter)
    );
  });
  const paged = paginate(vehicles, page);

  const openCreate = () => {
    setEditing(null);
    setDraft({ ...emptyDraft });
    setFormError(null);
  };

  const openEdit = (vehicle: Vehicle) => {
    setEditing(vehicle);
    setDraft(draftFrom(vehicle));
    setFormError(null);
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    if (!draft.registration.trim()) return setFormError("Enter the registration number.");
    if (!draft.model.trim()) return setFormError("Enter the make and model.");
    if (!Number(draft.capacity)) return setFormError("Enter the seating capacity.");
    if (!draft.gpsDeviceId.trim()) return setFormError("Enter the GPS device id.");

    const payload = {
      registration: draft.registration.toUpperCase().trim(),
      busNumber: draft.busNumber.trim() || draft.registration.toUpperCase().trim(),
      model: draft.model.trim(),
      capacity: Number(draft.capacity),
      gpsDeviceId: draft.gpsDeviceId.trim(),
      lastServiceOn: draft.lastServiceOn || new Date().toISOString().slice(0, 10),
      insuranceValidTill: draft.insuranceValidTill || "2027-03-31",
      status: draft.status,
      routeId: draft.routeId,
      driverId: draft.driverId,
    };

    if (editing) updateRow("vehicles", editing.id, payload);
    else createRow("vehicles", payload);

    setEditing(null);
    setDraft(null);
  };

  const columns: Column<Vehicle>[] = [
    {
      key: "vehicle",
      header: "Vehicle",
      render: (vehicle) => (
        <div className="flex items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
            <BusFront className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold tabular text-ink">
              {vehicle.registration}
            </p>
            <p className="truncate text-[11px] text-ink-muted">{vehicle.model}</p>
          </div>
        </div>
      ),
    },
    {
      key: "capacity",
      header: "Capacity",
      render: (vehicle) => (
        <span className="text-[12px] tabular text-ink-soft">{vehicle.capacity} seats</span>
      ),
    },
    {
      key: "route",
      header: "Route",
      render: (vehicle) => (
        <span className="text-[12px] text-ink-soft">{routeById(vehicle.routeId)?.code ?? "—"}</span>
      ),
    },
    {
      key: "driver",
      header: "Driver",
      hideOnMobile: true,
      render: (vehicle) => (
        <span className="text-[12px] text-ink-soft">
          {driverById(vehicle.driverId)?.name ?? "Unassigned"}
        </span>
      ),
    },
    {
      key: "gps",
      header: "GPS device",
      hideOnMobile: true,
      render: (vehicle) => (
        <span className="text-[12px] tabular text-ink-muted">{vehicle.gpsDeviceId}</span>
      ),
    },
    {
      key: "service",
      header: "Service / insurance",
      hideOnMobile: true,
      render: (vehicle) => (
        <div>
          <p className="text-[12px] text-ink-soft">{formatDate(vehicle.lastServiceOn)}</p>
          <p className="text-[11px] text-ink-muted">Ins. {formatDate(vehicle.insuranceValidTill)}</p>
        </div>
      ),
    },
    {
      key: "availability",
      header: "Availability",
      render: (vehicle) => (
        <div className="space-y-1">
          <VehicleStatusBadge status={vehicle.status} />
          <Select
            aria-label={`Availability for ${vehicle.registration}`}
            value={vehicle.status}
            onClick={(event) => event.stopPropagation()}
            onChange={(event) => {
              event.stopPropagation();
              updateRow("vehicles", vehicle.id, {
                status: event.target.value as VehicleStatus,
              });
            }}
            className="h-7 w-[118px] px-2 pr-7 text-[11px]"
          >
            <option value="active">In service</option>
            <option value="maintenance">Maintenance</option>
            <option value="inactive">Inactive</option>
          </Select>
        </div>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (vehicle) => (
        <div className="flex items-center justify-end gap-2 text-[12px] font-semibold">
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              openEdit(vehicle);
            }}
            className="text-brand-700 hover:text-brand-800"
          >
            Edit
          </button>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              setDeleting(vehicle);
            }}
            className="text-rose-600 hover:text-rose-700"
          >
            Remove
          </button>
        </div>
      ),
    },
  ];

  // A driver already on this vehicle stays selectable; others without a bus are free.
  const driversFree = db.drivers.filter(
    (driver) => !driver.vehicleId || driver.vehicleId === editing?.id,
  );
  const editConflictDriver = draft?.driverId ? driverById(draft.driverId) : undefined;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Manage vehicles"
        description={`${db.vehicles.length} buses and vans in the campus fleet with GPS devices and service records.`}
        backTo="/admin"
        actions={
          <Button onClick={openCreate}>
            <Plus className="size-4" /> Register vehicle
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "In service", value: db.vehicles.filter((v) => v.status === "active").length },
          { label: "In maintenance", value: db.vehicles.filter((v) => v.status === "maintenance").length },
          { label: "Without driver", value: db.vehicles.filter((v) => !v.driverId).length },
          { label: "Total seats", value: db.vehicles.reduce((sum, vehicle) => sum + vehicle.capacity, 0) },
        ].map((stat) => (
          <div key={stat.label} className="rounded-2xl border border-hairline bg-white px-4 py-3.5 shadow-soft">
            <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">{stat.label}</p>
            <p className="mt-1 font-display text-xl font-bold tabular text-ink">{stat.value}</p>
          </div>
        ))}
      </div>

      <Card className="overflow-hidden">
        <TableToolbar query={query} onQueryChange={setQuery} placeholder="Search registration or model">
          <Select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="h-10 w-[170px] text-[13px]"
            aria-label="Filter by vehicle status"
          >
            <option value="all">All statuses</option>
            <option value="active">In service</option>
            <option value="maintenance">Maintenance</option>
            <option value="inactive">Inactive</option>
          </Select>
        </TableToolbar>
        <EntityTable
          columns={columns}
          rows={paged.rows}
          onRowClick={openEdit}
          emptyMessage="No vehicles match this search."
        />
        <TablePagination
          page={paged.page}
          pageCount={paged.pageCount}
          total={vehicles.length}
          from={paged.from}
          to={paged.to}
          onPageChange={setPage}
          label="vehicles"
        />
      </Card>

      <Dialog
        open={Boolean(draft)}
        onClose={() => {
          setEditing(null);
          setDraft(null);
        }}
        title={editing ? `Edit ${editing.registration}` : "Register a vehicle"}
        description="Route and driver assignments are checked on the server for conflicts."
        size="lg"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setEditing(null);
                setDraft(null);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" form="vehicle-form">
              {editing ? "Save changes" : "Register vehicle"}
            </Button>
          </>
        }
      >
        {draft ? (
          <form id="vehicle-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
            <Field label="Registration number" htmlFor="vehicle-registration">
              <Input
                id="vehicle-registration"
                value={draft.registration}
                onChange={(event) => setDraft({ ...draft, registration: event.target.value })}
                placeholder="KA 01 MH 4821"
              />
            </Field>
            <Field label="Fleet label" htmlFor="vehicle-bus-number" hint="Shown on the driver app.">
              <Input
                id="vehicle-bus-number"
                value={draft.busNumber}
                onChange={(event) => setDraft({ ...draft, busNumber: event.target.value })}
                placeholder="Bus 12"
              />
            </Field>
            <Field label="Make and model" htmlFor="vehicle-model">
              <Input
                id="vehicle-model"
                value={draft.model}
                onChange={(event) => setDraft({ ...draft, model: event.target.value })}
                placeholder="Ashok Leyland Sunshine 48"
              />
            </Field>
            <Field label="Seating capacity" htmlFor="vehicle-capacity">
              <Input
                id="vehicle-capacity"
                type="number"
                min="1"
                value={draft.capacity}
                onChange={(event) => setDraft({ ...draft, capacity: event.target.value })}
              />
            </Field>
            <Field label="GPS device ID" htmlFor="vehicle-gps">
              <Input
                id="vehicle-gps"
                value={draft.gpsDeviceId}
                onChange={(event) => setDraft({ ...draft, gpsDeviceId: event.target.value })}
                placeholder="GPS-4821-NL"
              />
            </Field>
            <Field label="Availability" htmlFor="vehicle-status">
              <Select
                id="vehicle-status"
                value={draft.status}
                onChange={(event) => setDraft({ ...draft, status: event.target.value as VehicleStatus })}
              >
                <option value="active">In service</option>
                <option value="maintenance">Maintenance</option>
                <option value="inactive">Inactive</option>
              </Select>
            </Field>
            <Field label="Last service" htmlFor="vehicle-service">
              <Input
                id="vehicle-service"
                type="date"
                value={draft.lastServiceOn}
                onChange={(event) => setDraft({ ...draft, lastServiceOn: event.target.value })}
              />
            </Field>
            <Field label="Insurance valid till" htmlFor="vehicle-insurance">
              <Input
                id="vehicle-insurance"
                type="date"
                value={draft.insuranceValidTill}
                onChange={(event) => setDraft({ ...draft, insuranceValidTill: event.target.value })}
              />
            </Field>
            <Field label="Route" htmlFor="vehicle-route">
              <Select
                id="vehicle-route"
                value={draft.routeId}
                onChange={(event) => setDraft({ ...draft, routeId: event.target.value })}
              >
                <option value="">Unassigned</option>
                {db.routes.map((route) => (
                  <option key={route.id} value={route.id}>
                    {route.code} · {route.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Driver" htmlFor="vehicle-driver" hint="Only drivers without another vehicle are listed.">
              <Select
                id="vehicle-driver"
                value={draft.driverId}
                onChange={(event) => setDraft({ ...draft, driverId: event.target.value })}
              >
                <option value="">Unassigned</option>
                {editConflictDriver && !driversFree.some((d) => d.id === editConflictDriver.id) ? (
                  <option value={editConflictDriver.id}>{editConflictDriver.name} (current)</option>
                ) : null}
                {driversFree.map((driver) => (
                  <option key={driver.id} value={driver.id}>
                    {driver.name} · {driver.licenseNo}
                  </option>
                ))}
              </Select>
            </Field>
            {draft.routeId ? (
              <div className="sm:col-span-2 rounded-xl bg-canvas px-3.5 py-3 text-[12px] text-ink-muted">
                Route bus:{" "}
                <span className="font-semibold tabular text-ink">
                  {vehicleById(routeById(draft.routeId)?.vehicleId ?? "")?.registration ?? "none assigned"}
                </span>
                . Assigning this vehicle moves it onto the route if the route is free.
              </div>
            ) : null}
            {formError ? (
              <p role="alert" className="sm:col-span-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12px] text-rose-700">
                {formError}
              </p>
            ) : null}
          </form>
        ) : null}
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={`Remove ${deleting?.registration ?? "vehicle"}?`}
        description="Its route and driver are released and live positions are deleted. Running trips must be ended first."
        confirmLabel="Remove vehicle"
        onConfirm={() => deleting && deleteRow("vehicles", deleting.id)}
      />
    </div>
  );
}
