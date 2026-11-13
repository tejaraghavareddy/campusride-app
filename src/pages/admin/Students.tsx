import { Mail, Pencil, Plus, Power, Trash2 } from "lucide-react";
import * as React from "react";

import { EntityTable, type Column } from "@/components/shared/entity-table";
import { PageHeader } from "@/components/shared/page-header";
import { ConfirmDialog } from "@/components/shared/record-form";
import { TableToolbar } from "@/components/shared/section";
import { paginate, TablePagination } from "@/components/shared/table-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/form";
import { Avatar } from "@/components/ui/misc";
import { useCampusRide } from "@/data/store";
import type { Student } from "@/data/types";

const departments = [
  "Computer Science",
  "AI & Data Science",
  "Electronics",
  "Electrical",
  "Mechanical",
  "Civil",
  "Biotechnology",
];

interface StudentDraft {
  name: string;
  rollNo: string;
  email: string;
  phone: string;
  guardianPhone: string;
  department: string;
  year: string;
  routeId: string;
  stopId: string;
  vehicleId: string;
  status: "active" | "inactive";
}

const emptyEdit = (student: Student): StudentDraft => ({
  name: student.name,
  rollNo: student.rollNo,
  email: student.email,
  phone: student.phone,
  guardianPhone: student.guardianPhone,
  department: student.department,
  year: String(student.year),
  routeId: student.routeId,
  stopId: student.stopId,
  vehicleId: student.vehicleId,
  status: student.status,
});

export default function AdminStudents() {
  const { db, inviteMember, updateRow, deleteRow, routeById, stopsByRoute, vehicleById } =
    useCampusRide();

  const [query, setQuery] = React.useState("");
  const [routeFilter, setRouteFilter] = React.useState("all");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const [deleting, setDeleting] = React.useState<Student | null>(null);

  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [invite, setInvite] = React.useState({ email: "", rollNo: "", routeId: "", stopId: "", vehicleId: "" });
  const [inviteError, setInviteError] = React.useState<string | null>(null);

  const [editing, setEditing] = React.useState<Student | null>(null);
  const [draft, setDraft] = React.useState<StudentDraft | null>(null);
  const [editError, setEditError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setPage(1);
  }, [query, routeFilter, statusFilter]);

  const students = db.students.filter((student) => {
    const haystack =
      `${student.name} ${student.rollNo} ${student.email} ${student.department}`.toLowerCase();
    return (
      (!query || haystack.includes(query.toLowerCase())) &&
      (routeFilter === "all" || student.routeId === routeFilter) &&
      (statusFilter === "all" || student.status === statusFilter)
    );
  });
  const paged = paginate(students, page);

  const inviteStops = invite.routeId ? stopsByRoute(invite.routeId) : [];
  const editStops = draft?.routeId ? stopsByRoute(draft.routeId) : [];
  const busesFor = (routeId: string) =>
    db.vehicles.filter((vehicle) => !vehicle.routeId || vehicle.routeId === routeId);

  const openInvite = () => {
    setInvite({ email: "", rollNo: "", routeId: "", stopId: "", vehicleId: "" });
    setInviteError(null);
    setInviteOpen(true);
  };

  const openEdit = (student: Student) => {
    setEditing(student);
    setDraft(emptyEdit(student));
    setEditError(null);
  };

  const submitInvite = (event: React.FormEvent) => {
    event.preventDefault();
    if (!invite.email.includes("@")) return setInviteError("Enter the student's college email.");
    if (!invite.rollNo.trim()) return setInviteError("Enter the roll number.");
    if (!invite.routeId) return setInviteError("Choose the route the student will use.");
    if (!invite.stopId) return setInviteError("Choose a pickup stop on that route.");
    setInviteError(null);
    inviteMember({
      email: invite.email,
      role: "student",
      collegeId: invite.rollNo,
      routeId: invite.routeId,
      stopId: invite.stopId,
      vehicleId: invite.vehicleId || undefined,
    });
    setInviteOpen(false);
  };

  const submitEdit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing || !draft) return;
    if (!draft.name.trim()) return setEditError("Enter the student's name.");
    if (!draft.rollNo.trim()) return setEditError("Enter the roll number.");
    if (!draft.email.includes("@")) return setEditError("Enter a valid college email.");
    if (!draft.routeId) return setEditError("Assign a route.");
    if (!draft.stopId) return setEditError("Choose a pickup stop.");
    setEditError(null);
    updateRow("students", editing.id, {
      name: draft.name,
      rollNo: draft.rollNo,
      email: draft.email,
      phone: draft.phone,
      guardianPhone: draft.guardianPhone,
      department: draft.department,
      year: Number(draft.year) || 1,
      routeId: draft.routeId,
      stopId: draft.stopId,
      vehicleId: draft.vehicleId,
      status: draft.status,
    });
    setEditing(null);
    setDraft(null);
  };

  const columns: Column<Student>[] = [
    {
      key: "student",
      header: "Student",
      render: (student) => (
        <div className="flex items-center gap-3">
          <Avatar name={student.name} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-ink">{student.name}</p>
            <p className="truncate text-[11px] text-ink-muted">{student.rollNo}</p>
          </div>
        </div>
      ),
    },
    {
      key: "department",
      header: "Department",
      hideOnMobile: true,
      render: (student) => (
        <div>
          <p className="text-[12px] text-ink-soft">{student.department}</p>
          <p className="text-[11px] text-ink-muted">Year {student.year}</p>
        </div>
      ),
    },
    {
      key: "route",
      header: "Route",
      render: (student) => (
        <Badge tone="brand" size="sm">
          {routeById(student.routeId)?.code ?? "—"}
        </Badge>
      ),
    },
    {
      key: "stop",
      header: "Pickup stop",
      hideOnMobile: true,
      render: (student) => (
        <span className="text-[12px] text-ink-soft">
          {stopsByRoute(student.routeId).find((stop) => stop.id === student.stopId)?.name ?? "—"}
        </span>
      ),
    },
    {
      key: "bus",
      header: "Bus",
      hideOnMobile: true,
      render: (student) => (
        <span className="tabular text-[12px] text-ink-soft">
          {vehicleById(student.vehicleId)?.registration ??
            vehicleById(routeById(student.routeId)?.vehicleId ?? "")?.registration ??
            "—"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (student) => (
        <Badge tone={student.status === "active" ? "brand" : "neutral"} size="sm" className="capitalize">
          {student.status}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (student) => (
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            aria-label={student.status === "active" ? `Deactivate ${student.name}` : `Activate ${student.name}`}
            title={student.status === "active" ? "Deactivate account" : "Activate account"}
            onClick={(event) => {
              event.stopPropagation();
              updateRow("students", student.id, {
                status: student.status === "active" ? "inactive" : "active",
              });
            }}
            className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-amber-50 hover:text-amber-700"
          >
            <Power className="size-3.5" />
          </button>
          <button
            type="button"
            aria-label={`Edit ${student.name}`}
            onClick={(event) => {
              event.stopPropagation();
              openEdit(student);
            }}
            className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-brand-50 hover:text-brand-700"
          >
            <Pencil className="size-3.5" />
          </button>
          <button
            type="button"
            aria-label={`Remove ${student.name}`}
            onClick={(event) => {
              event.stopPropagation();
              setDeleting(student);
            }}
            className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-rose-50 hover:text-rose-600"
          >
            <Trash2 className="size-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Manage students"
        description={`${db.students.length} day scholars registered for college transport.`}
        backTo="/admin"
        actions={
          <Button onClick={openInvite}>
            <Plus className="size-4" /> Invite student
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Active students", value: db.students.filter((s) => s.status === "active").length },
          { label: "Inactive", value: db.students.filter((s) => s.status === "inactive").length },
          { label: "Assigned routes", value: new Set(db.students.map((s) => s.routeId).filter(Boolean)).size },
          { label: "Unassigned stops", value: db.students.filter((s) => !s.stopId).length },
        ].map((stat) => (
          <div key={stat.label} className="rounded-2xl border border-hairline bg-white px-4 py-3.5 shadow-soft">
            <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">{stat.label}</p>
            <p className="mt-1 font-display text-xl font-bold tabular text-ink">{stat.value}</p>
          </div>
        ))}
      </div>

      <Card className="overflow-hidden">
        <TableToolbar query={query} onQueryChange={setQuery} placeholder="Search name, roll or email">
          <Select
            value={routeFilter}
            onChange={(event) => setRouteFilter(event.target.value)}
            className="h-10 w-[170px] text-[13px]"
            aria-label="Filter by route"
          >
            <option value="all">All routes</option>
            {db.routes.map((route) => (
              <option key={route.id} value={route.id}>
                {route.code} · {route.name}
              </option>
            ))}
          </Select>
          <Select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="h-10 w-[140px] text-[13px]"
            aria-label="Filter by status"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
        </TableToolbar>
        <EntityTable
          columns={columns}
          rows={paged.rows}
          onRowClick={openEdit}
          emptyMessage="No students match this search."
        />
        <TablePagination
          page={paged.page}
          pageCount={paged.pageCount}
          total={students.length}
          from={paged.from}
          to={paged.to}
          onPageChange={setPage}
          label="students"
        />
      </Card>

      {/* Invitation: the account is created with no role until this code is redeemed. */}
      <Dialog
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite a student"
        description="The student registers with this email and code; the role and route are applied server-side."
        footer={
          <>
            <Button variant="ghost" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="invite-student">
              Create invitation
            </Button>
          </>
        }
      >
        <form id="invite-student" onSubmit={submitInvite} className="grid gap-4 sm:grid-cols-2">
          <Field label="College email" htmlFor="invite-email" className="sm:col-span-2">
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
              <Input
                id="invite-email"
                type="email"
                value={invite.email}
                onChange={(event) => setInvite({ ...invite, email: event.target.value })}
                placeholder="name@student.northline.edu.in"
                className="pl-10"
              />
            </div>
          </Field>
          <Field label="Roll number" htmlFor="invite-roll">
            <Input
              id="invite-roll"
              value={invite.rollNo}
              onChange={(event) => setInvite({ ...invite, rollNo: event.target.value })}
              placeholder="22CS041"
            />
          </Field>
          <Field label="Route" htmlFor="invite-route">
            <Select
              id="invite-route"
              value={invite.routeId}
              onChange={(event) => {
                const route = routeById(event.target.value);
                setInvite({
                  ...invite,
                  routeId: event.target.value,
                  stopId: "",
                  vehicleId: route?.vehicleId ?? "",
                });
              }}
            >
              <option value="">Select…</option>
              {db.routes.map((route) => (
                <option key={route.id} value={route.id}>
                  {route.code} · {route.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Pickup stop" htmlFor="invite-stop" hint="Only stops on the selected route.">
            <Select
              id="invite-stop"
              value={invite.stopId}
              disabled={!invite.routeId}
              onChange={(event) => setInvite({ ...invite, stopId: event.target.value })}
            >
              <option value="">{invite.routeId ? "Select…" : "Choose a route first"}</option>
              {inviteStops.map((stop) => (
                <option key={stop.id} value={stop.id}>
                  {stop.order}. {stop.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Bus" htmlFor="invite-bus" hint="Defaults to the bus assigned to the route.">
            <Select
              id="invite-bus"
              value={invite.vehicleId}
              disabled={!invite.routeId}
              onChange={(event) => setInvite({ ...invite, vehicleId: event.target.value })}
            >
              <option value="">Route bus</option>
              {busesFor(invite.routeId).map((vehicle) => (
                <option key={vehicle.id} value={vehicle.id}>
                  {vehicle.registration} · {vehicle.capacity} seats
                </option>
              ))}
            </Select>
          </Field>
          {inviteError ? (
            <p role="alert" className="sm:col-span-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12px] text-rose-700">
              {inviteError}
            </p>
          ) : null}
          <p className="sm:col-span-2 text-[11px] leading-relaxed text-ink-muted">
            The invitation is bound to this email, expires in 7 days and can be used once. Phone,
            department and year are filled in by the student during onboarding.
          </p>
        </form>
      </Dialog>

      {/* Edit profile and transport assignment. */}
      <Dialog
        open={Boolean(editing && draft)}
        onClose={() => {
          setEditing(null);
          setDraft(null);
        }}
        title={editing ? `Edit ${editing.name}` : "Edit student"}
        description="Assignments are validated against the route, bus capacity and stop list."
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
            <Button type="submit" form="edit-student">
              Save changes
            </Button>
          </>
        }
      >
        {draft ? (
          <form id="edit-student" onSubmit={submitEdit} className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" htmlFor="edit-name">
              <Input
                id="edit-name"
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              />
            </Field>
            <Field label="Roll number" htmlFor="edit-roll">
              <Input
                id="edit-roll"
                value={draft.rollNo}
                onChange={(event) => setDraft({ ...draft, rollNo: event.target.value })}
              />
            </Field>
            <Field label="College email" htmlFor="edit-email">
              <Input
                id="edit-email"
                type="email"
                value={draft.email}
                onChange={(event) => setDraft({ ...draft, email: event.target.value })}
              />
            </Field>
            <Field label="Phone" htmlFor="edit-phone">
              <Input
                id="edit-phone"
                value={draft.phone}
                onChange={(event) => setDraft({ ...draft, phone: event.target.value })}
              />
            </Field>
            <Field label="Guardian phone" htmlFor="edit-guardian">
              <Input
                id="edit-guardian"
                value={draft.guardianPhone}
                onChange={(event) => setDraft({ ...draft, guardianPhone: event.target.value })}
              />
            </Field>
            <Field label="Department" htmlFor="edit-department">
              <Select
                id="edit-department"
                value={draft.department}
                onChange={(event) => setDraft({ ...draft, department: event.target.value })}
              >
                {!departments.includes(draft.department) && draft.department ? (
                  <option value={draft.department}>{draft.department}</option>
                ) : null}
                {departments.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Year" htmlFor="edit-year">
              <Select
                id="edit-year"
                value={draft.year}
                onChange={(event) => setDraft({ ...draft, year: event.target.value })}
              >
                {[1, 2, 3, 4].map((year) => (
                  <option key={year} value={String(year)}>
                    Year {year}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Account status" htmlFor="edit-status">
              <Select
                id="edit-status"
                value={draft.status}
                onChange={(event) =>
                  setDraft({ ...draft, status: event.target.value === "inactive" ? "inactive" : "active" })
                }
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </Select>
            </Field>
            <Field label="Route" htmlFor="edit-route">
              <Select
                id="edit-route"
                value={draft.routeId}
                onChange={(event) => {
                  const route = routeById(event.target.value);
                  setDraft({
                    ...draft,
                    routeId: event.target.value,
                    stopId: "",
                    vehicleId: route?.vehicleId ?? "",
                  });
                }}
              >
                <option value="">Unassigned</option>
                {db.routes.map((route) => (
                  <option key={route.id} value={route.id}>
                    {route.code} · {route.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Pickup stop" htmlFor="edit-stop">
              <Select
                id="edit-stop"
                value={draft.stopId}
                disabled={!draft.routeId}
                onChange={(event) => setDraft({ ...draft, stopId: event.target.value })}
              >
                <option value="">{draft.routeId ? "Select…" : "Choose a route first"}</option>
                {editStops.map((stop) => (
                  <option key={stop.id} value={stop.id}>
                    {stop.order}. {stop.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Bus" htmlFor="edit-bus" hint="Changing the bus reassigns the route's vehicle.">
              <Select
                id="edit-bus"
                value={draft.vehicleId}
                disabled={!draft.routeId}
                onChange={(event) => setDraft({ ...draft, vehicleId: event.target.value })}
              >
                <option value="">Route bus</option>
                {busesFor(draft.routeId).map((vehicle) => (
                  <option key={vehicle.id} value={vehicle.id}>
                    {vehicle.registration} · {vehicle.capacity} seats
                  </option>
                ))}
              </Select>
            </Field>
            {editError ? (
              <p role="alert" className="sm:col-span-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12px] text-rose-700">
                {editError}
              </p>
            ) : null}
          </form>
        ) : null}
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={`Remove ${deleting?.name ?? "student"}?`}
        description="The student's login is revoked and their seat is released. This cannot be undone."
        confirmLabel="Remove student"
        onConfirm={() => deleting && deleteRow("students", deleting.id)}
      />
    </div>
  );
}
