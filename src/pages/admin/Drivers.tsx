import { useQuery } from "convex/react";
import { History, Mail, Pencil, Plus, Star, Trash2 } from "lucide-react";
import * as React from "react";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { EntityTable, type Column } from "@/components/shared/entity-table";
import { PageHeader } from "@/components/shared/page-header";
import { ConfirmDialog } from "@/components/shared/record-form";
import { TableToolbar } from "@/components/shared/section";
import { DutyBadge, TripStatusBadge } from "@/components/shared/status-badge";
import { paginate, TablePagination } from "@/components/shared/table-pagination";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/form";
import { Avatar } from "@/components/ui/misc";
import { useCampusRide } from "@/data/store";
import type { Driver, DriverDuty } from "@/data/types";
import { formatClock, formatDate } from "@/lib/utils";

interface DriverDraft {
  name: string;
  phone: string;
  email: string;
  licenseNo: string;
  experienceYears: string;
  rating: string;
  routeId: string;
  vehicleId: string;
  duty: DriverDuty;
}

export default function AdminDrivers() {
  const { db, inviteMember, updateRow, deleteRow, routeById, vehicleById } = useCampusRide();

  const [query, setQuery] = React.useState("");
  const [dutyFilter, setDutyFilter] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const [deleting, setDeleting] = React.useState<Driver | null>(null);
  const [historyDriver, setHistoryDriver] = React.useState<Driver | null>(null);

  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [invite, setInvite] = React.useState({ email: "", licenseNo: "", vehicleId: "", routeId: "" });
  const [inviteError, setInviteError] = React.useState<string | null>(null);

  const [editing, setEditing] = React.useState<Driver | null>(null);
  const [draft, setDraft] = React.useState<DriverDraft | null>(null);
  const [editError, setEditError] = React.useState<string | null>(null);

  const history = useQuery(
    api.admin.driverHistory,
    historyDriver ? { driverId: historyDriver.id as Id<"users">, limit: 30 } : "skip",
  );

  React.useEffect(() => {
    setPage(1);
  }, [query, dutyFilter]);

  const drivers = db.drivers.filter((driver) => {
    const haystack = `${driver.name} ${driver.phone} ${driver.licenseNo} ${driver.email}`.toLowerCase();
    return (
      (!query || haystack.includes(query.toLowerCase())) &&
      (dutyFilter === "all" || driver.duty === dutyFilter)
    );
  });
  const paged = paginate(drivers, page);

  const openInvite = () => {
    setInvite({ email: "", licenseNo: "", vehicleId: "", routeId: "" });
    setInviteError(null);
    setInviteOpen(true);
  };

  const openEdit = (driver: Driver) => {
    setEditing(driver);
    setDraft({
      name: driver.name,
      phone: driver.phone,
      email: driver.email,
      licenseNo: driver.licenseNo,
      experienceYears: String(driver.experienceYears),
      rating: String(driver.rating),
      routeId: driver.routeId,
      vehicleId: driver.vehicleId,
      duty: driver.duty,
    });
    setEditError(null);
  };

  const submitInvite = (event: React.FormEvent) => {
    event.preventDefault();
    if (!invite.email.includes("@")) return setInviteError("Enter the driver's email address.");
    if (!invite.licenseNo.trim()) return setInviteError("Enter the driving licence number.");
    if (!invite.vehicleId) return setInviteError("Choose the bus or van the driver will operate.");
    setInviteError(null);
    inviteMember({
      email: invite.email,
      role: "driver",
      collegeId: invite.licenseNo,
      vehicleId: invite.vehicleId,
      routeId: invite.routeId || undefined,
    });
    setInviteOpen(false);
  };

  const submitEdit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing || !draft) return;
    if (!draft.name.trim()) return setEditError("Enter the driver's name.");
    if (!draft.email.includes("@")) return setEditError("Enter a valid email address.");
    if (!draft.licenseNo.trim()) return setEditError("Enter the licence number.");
    setEditError(null);
    updateRow("drivers", editing.id, {
      name: draft.name,
      phone: draft.phone,
      email: draft.email,
      licenseNo: draft.licenseNo,
      experienceYears: Number(draft.experienceYears) || 0,
      rating: Math.min(5, Math.max(1, Number(draft.rating) || 4.5)),
      routeId: draft.routeId,
      vehicleId: draft.vehicleId,
      duty: draft.duty,
    });
    setEditing(null);
    setDraft(null);
  };

  const columns: Column<Driver>[] = [
    {
      key: "driver",
      header: "Driver",
      render: (driver) => (
        <div className="flex items-center gap-3">
          <Avatar name={driver.name} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-ink">{driver.name}</p>
            <p className="truncate text-[11px] text-ink-muted">{driver.licenseNo}</p>
          </div>
        </div>
      ),
    },
    {
      key: "route",
      header: "Route",
      render: (driver) => (
        <span className="text-[12px] text-ink-soft">{routeById(driver.routeId)?.code ?? "—"}</span>
      ),
    },
    {
      key: "vehicle",
      header: "Vehicle",
      hideOnMobile: true,
      render: (driver) => (
        <span className="tabular text-[12px] text-ink-soft">
          {vehicleById(driver.vehicleId)?.registration ?? "—"}
        </span>
      ),
    },
    {
      key: "experience",
      header: "Experience",
      hideOnMobile: true,
      render: (driver) => (
        <span className="text-[12px] text-ink-soft">{driver.experienceYears} years</span>
      ),
    },
    {
      key: "rating",
      header: "Rating",
      hideOnMobile: true,
      render: (driver) => (
        <span className="inline-flex items-center gap-1 text-[12px] font-medium tabular text-ink">
          <Star className="size-3 fill-amber-400 text-amber-400" />
          {driver.rating}
        </span>
      ),
    },
    {
      key: "duty",
      header: "Duty",
      render: (driver) => <DutyBadge duty={driver.duty} />,
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (driver) => (
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            aria-label={`Trip history for ${driver.name}`}
            title="Trip history"
            onClick={(event) => {
              event.stopPropagation();
              setHistoryDriver(driver);
            }}
            className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-brand-50 hover:text-brand-700"
          >
            <History className="size-3.5" />
          </button>
          <button
            type="button"
            aria-label={`Edit ${driver.name}`}
            onClick={(event) => {
              event.stopPropagation();
              openEdit(driver);
            }}
            className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-brand-50 hover:text-brand-700"
          >
            <Pencil className="size-3.5" />
          </button>
          <button
            type="button"
            aria-label={`Remove ${driver.name}`}
            onClick={(event) => {
              event.stopPropagation();
              setDeleting(driver);
            }}
            className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-rose-50 hover:text-rose-600"
          >
            <Trash2 className="size-3.5" />
          </button>
        </div>
      ),
    },
  ];

  const availableVehicles = db.vehicles;
  const editVehicle = draft?.vehicleId ? vehicleById(draft.vehicleId) : undefined;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Manage drivers"
        description={`${db.drivers.length} drivers assigned across ${db.routes.length} routes.`}
        backTo="/admin"
        actions={
          <Button onClick={openInvite}>
            <Plus className="size-4" /> Invite driver
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "On duty", value: db.drivers.filter((d) => d.duty === "on_duty").length },
          { label: "Off duty", value: db.drivers.filter((d) => d.duty === "off_duty").length },
          { label: "On leave", value: db.drivers.filter((d) => d.duty === "on_leave").length },
          {
            label: "Average rating",
            value: db.drivers.length
              ? (db.drivers.reduce((sum, driver) => sum + driver.rating, 0) / db.drivers.length).toFixed(1)
              : "—",
          },
        ].map((stat) => (
          <div key={stat.label} className="rounded-2xl border border-hairline bg-white px-4 py-3.5 shadow-soft">
            <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">{stat.label}</p>
            <p className="mt-1 font-display text-xl font-bold tabular text-ink">{stat.value}</p>
          </div>
        ))}
      </div>

      <Card className="overflow-hidden">
        <TableToolbar query={query} onQueryChange={setQuery} placeholder="Search driver, licence or email">
          <Select
            value={dutyFilter}
            onChange={(event) => setDutyFilter(event.target.value)}
            className="h-10 w-[160px] text-[13px]"
            aria-label="Filter by duty status"
          >
            <option value="all">All duty states</option>
            <option value="on_duty">On duty</option>
            <option value="off_duty">Off duty</option>
            <option value="on_leave">On leave</option>
          </Select>
        </TableToolbar>
        <EntityTable
          columns={columns}
          rows={paged.rows}
          onRowClick={openEdit}
          emptyMessage="No drivers match this search."
        />
        <TablePagination
          page={paged.page}
          pageCount={paged.pageCount}
          total={drivers.length}
          from={paged.from}
          to={paged.to}
          onPageChange={setPage}
          label="drivers"
        />
      </Card>

      <Dialog
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite a driver"
        description="The driver registers with this email, then is linked to the selected vehicle and route."
        footer={
          <>
            <Button variant="ghost" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="invite-driver">
              Create invitation
            </Button>
          </>
        }
      >
        <form id="invite-driver" onSubmit={submitInvite} className="grid gap-4 sm:grid-cols-2">
          <Field label="Email" htmlFor="driver-invite-email" className="sm:col-span-2">
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
              <Input
                id="driver-invite-email"
                type="email"
                value={invite.email}
                onChange={(event) => setInvite({ ...invite, email: event.target.value })}
                className="pl-10"
              />
            </div>
          </Field>
          <Field label="Driving licence" htmlFor="driver-invite-licence">
            <Input
              id="driver-invite-licence"
              value={invite.licenseNo}
              onChange={(event) => setInvite({ ...invite, licenseNo: event.target.value })}
              placeholder="KA0120150004821"
            />
          </Field>
          <Field label="Vehicle" htmlFor="driver-invite-vehicle">
            <Select
              id="driver-invite-vehicle"
              value={invite.vehicleId}
              onChange={(event) => {
                const vehicle = vehicleById(event.target.value);
                setInvite({
                  ...invite,
                  vehicleId: event.target.value,
                  routeId: vehicle?.routeId ?? "",
                });
              }}
            >
              <option value="">Select…</option>
              {availableVehicles.map((vehicle) => (
                <option key={vehicle.id} value={vehicle.id}>
                  {vehicle.registration} · {vehicle.model}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Route" htmlFor="driver-invite-route" hint="Follows the selected vehicle.">
            <Input
              id="driver-invite-route"
              value={routeById(invite.routeId)?.name ?? "Assigned with the vehicle"}
              readOnly
              disabled
            />
          </Field>
          {inviteError ? (
            <p role="alert" className="sm:col-span-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12px] text-rose-700">
              {inviteError}
            </p>
          ) : null}
          <p className="sm:col-span-2 text-[11px] leading-relaxed text-ink-muted">
            A vehicle can have one driver. If it already has one, unassign it first on the Vehicles
            page. The invitation expires in 7 days and is single use.
          </p>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(editing && draft)}
        onClose={() => {
          setEditing(null);
          setDraft(null);
        }}
        title={editing ? `Edit ${editing.name}` : "Edit driver"}
        description="Profile changes and vehicle assignments are saved together."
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
            <Button type="submit" form="edit-driver">
              Save changes
            </Button>
          </>
        }
      >
        {draft ? (
          <form id="edit-driver" onSubmit={submitEdit} className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" htmlFor="driver-name">
              <Input
                id="driver-name"
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              />
            </Field>
            <Field label="Phone" htmlFor="driver-phone">
              <Input
                id="driver-phone"
                value={draft.phone}
                onChange={(event) => setDraft({ ...draft, phone: event.target.value })}
              />
            </Field>
            <Field label="Email" htmlFor="driver-email">
              <Input
                id="driver-email"
                type="email"
                value={draft.email}
                onChange={(event) => setDraft({ ...draft, email: event.target.value })}
              />
            </Field>
            <Field label="Driving licence" htmlFor="driver-licence">
              <Input
                id="driver-licence"
                value={draft.licenseNo}
                onChange={(event) => setDraft({ ...draft, licenseNo: event.target.value })}
              />
            </Field>
            <Field label="Experience (years)" htmlFor="driver-experience">
              <Input
                id="driver-experience"
                type="number"
                value={draft.experienceYears}
                onChange={(event) => setDraft({ ...draft, experienceYears: event.target.value })}
              />
            </Field>
            <Field label="Rating (1–5)" htmlFor="driver-rating">
              <Input
                id="driver-rating"
                type="number"
                step="0.1"
                min="1"
                max="5"
                value={draft.rating}
                onChange={(event) => setDraft({ ...draft, rating: event.target.value })}
              />
            </Field>
            <Field label="Assigned vehicle" htmlFor="driver-vehicle" hint="One driver per vehicle.">
              <Select
                id="driver-vehicle"
                value={draft.vehicleId}
                onChange={(event) => {
                  const vehicle = vehicleById(event.target.value);
                  setDraft({
                    ...draft,
                    vehicleId: event.target.value,
                    routeId: vehicle?.routeId ?? "",
                  });
                }}
              >
                <option value="">Unassigned</option>
                {db.vehicles.map((vehicle) => (
                  <option key={vehicle.id} value={vehicle.id}>
                    {vehicle.registration} · {routeById(vehicle.routeId)?.code ?? "no route"}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Route" htmlFor="driver-route" hint="Derived from the vehicle.">
              <Input
                id="driver-route"
                value={routeById(draft.routeId)?.name ?? "No route"}
                readOnly
                disabled
              />
            </Field>
            <Field label="Duty status" htmlFor="driver-duty">
              <Select
                id="driver-duty"
                value={draft.duty}
                onChange={(event) => setDraft({ ...draft, duty: event.target.value as DriverDuty })}
              >
                <option value="on_duty">On duty</option>
                <option value="off_duty">Off duty</option>
                <option value="on_leave">On leave</option>
              </Select>
            </Field>
            {editVehicle ? (
              <div className="sm:col-span-2 rounded-xl bg-canvas px-3.5 py-3 text-[12px] text-ink-muted">
                Assigned bus: <span className="font-semibold tabular text-ink">{editVehicle.registration}</span>{" "}
                · {editVehicle.capacity} seats · GPS {editVehicle.gpsDeviceId}
              </div>
            ) : null}
            {editError ? (
              <p role="alert" className="sm:col-span-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12px] text-rose-700">
                {editError}
              </p>
            ) : null}
          </form>
        ) : null}
      </Dialog>

      <Dialog
        open={Boolean(historyDriver)}
        onClose={() => setHistoryDriver(null)}
        title={historyDriver ? `${historyDriver.name} · trip history` : "Trip history"}
        description="Most recent departures recorded by the backend."
        size="lg"
      >
        {history === undefined ? (
          <p className="text-[13px] text-ink-muted">Loading trips…</p>
        ) : history.length === 0 ? (
          <p className="text-[13px] text-ink-muted">No trips recorded for this driver yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead>
                <tr className="border-b border-hairline text-[11px] uppercase tracking-wider text-ink-muted">
                  <th className="py-2 pr-3 font-medium">Date</th>
                  <th className="py-2 pr-3 font-medium">Route</th>
                  <th className="py-2 pr-3 font-medium">Vehicle</th>
                  <th className="py-2 pr-3 font-medium">Start</th>
                  <th className="py-2 pr-3 font-medium">End</th>
                  <th className="py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {history.map((trip) => (
                  <tr key={trip._id}>
                    <td className="py-2.5 pr-3 tabular text-ink-soft">{formatDate(trip.date)}</td>
                    <td className="py-2.5 pr-3 text-ink-soft">
                      {trip.routeCode ?? "—"}
                      <span className="ml-1 text-ink-muted capitalize">· {trip.direction}</span>
                    </td>
                    <td className="py-2.5 pr-3 tabular text-ink-soft">
                      {trip.vehicleRegistration ?? "—"}
                    </td>
                    <td className="py-2.5 pr-3 tabular text-ink-soft">
                      {trip.startTime ? formatClock(new Date(trip.startTime).toISOString()) : "—"}
                    </td>
                    <td className="py-2.5 pr-3 tabular text-ink-soft">
                      {trip.endTime ? formatClock(new Date(trip.endTime).toISOString()) : "—"}
                    </td>
                    <td className="py-2.5">
                      <TripStatusBadge status={trip.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={`Remove ${deleting?.name ?? "driver"}?`}
        description="The driver's login is revoked and their vehicle is freed for another driver."
        confirmLabel="Remove driver"
        onConfirm={() => deleting && deleteRow("drivers", deleting.id)}
      />
    </div>
  );
}
