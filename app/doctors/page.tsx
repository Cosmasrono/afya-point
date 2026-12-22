"use client";

// Doctor availability board: who is free right now, who is with a patient,
// who is away (approved leave or excuse), each doctor's waiting queue and
// today's appointments. Everything is live from the clinic data, so there is
// no rota to maintain.

import { useMemo } from "react";
import { useClinic } from "@/lib/store";
import type { Appointment, DoctorRosterEntry, Patient, Visit } from "@/lib/types";
import { Card, EmptyState, PageHeader, cn } from "@/components/ui";
import { timeOf } from "@/components/AppointmentForm";
import { formatDuration, isWalkIn, patientMap, patientName } from "@/lib/selectors";
import { useNow } from "@/lib/useNow";

type Availability = "free" | "busy" | "away";

interface DoctorBoardRow {
  doctor: DoctorRosterEntry;
  status: Availability;
  current?: { patient?: Patient; sinceMs: number };
  waiting: number;
  seenToday: number;
  todays: Appointment[];
  next?: Appointment;
}

const STATUS_META: Record<Availability, { label: string; dot: string; chip: string }> = {
  free: { label: "Free", dot: "bg-teal-500", chip: "bg-teal-50 text-teal-800 border-teal-200" },
  busy: { label: "With a patient", dot: "bg-amber-500", chip: "bg-amber-50 text-amber-800 border-amber-200" },
  away: { label: "Away", dot: "bg-zinc-400", chip: "bg-zinc-100 text-zinc-600 border-zinc-200" },
};
const ORDER: Record<Availability, number> = { free: 0, busy: 1, away: 2 };

/** When the visit entered its current status. */
function stageStart(v: Visit): number {
  const last = v.timeline?.[v.timeline.length - 1];
  return new Date(last?.at ?? v.updatedAt).getTime();
}

export default function DoctorsPage() {
  const data = useClinic();
  const now = useNow();

  const rows = useMemo<DoctorBoardRow[]>(() => {
    const pmap = patientMap(data);
    const todayKey = new Date(now).toDateString();
    const visits = data.visits.filter((v) => !isWalkIn(v));
    return data.doctorRoster
      .map((doctor) => {
        const mine = visits.filter((v) => v.assignedDoctorId === doctor.id);
        const consulting = mine.find((v) => v.status === "with-doctor");
        const todays = data.appointments
          .filter(
            (a) =>
              a.doctorId === doctor.id &&
              a.status !== "cancelled" &&
              new Date(a.scheduledAt).toDateString() === todayKey,
          )
          .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
        const next = data.appointments
          .filter(
            (a) =>
              a.doctorId === doctor.id &&
              a.status === "booked" &&
              new Date(a.scheduledAt).getTime() >= now,
          )
          .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))[0];
        const status: Availability = doctor.away ? "away" : consulting ? "busy" : "free";
        return {
          doctor,
          status,
          current: consulting
            ? { patient: pmap.get(consulting.patientId), sinceMs: now - stageStart(consulting) }
            : undefined,
          waiting: mine.filter((v) => v.status === "waiting" || v.status === "back-to-doctor").length,
          // Started a consultation with them today.
          seenToday: mine.filter((v) =>
            (v.timeline ?? []).some(
              (e) => e.status === "with-doctor" && new Date(e.at).toDateString() === todayKey,
            ),
          ).length,
          todays,
          next,
        };
      })
      .sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.waiting - b.waiting);
  }, [data, now]);

  const branchName = (id?: string) => data.branches.find((b) => b.id === id)?.name;
  const showBranch = data.branches.filter((b) => b.active).length > 1;
  const pmap = patientMap(data);
  const count = (s: Availability) => rows.filter((r) => r.status === s).length;
  const unassignedToday = data.appointments.filter(
    (a) =>
      !a.doctorId &&
      a.status === "booked" &&
      new Date(a.scheduledAt).toDateString() === new Date(now).toDateString(),
  ).length;

  return (
    <div>
      <PageHeader
        title="Doctor availability"
        subtitle="Live view of every doctor: free, with a patient, or away on approved leave. Updates automatically."
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(["free", "busy", "away"] as Availability[]).map((s) => (
          <Card key={s} className="p-4">
            <p className="flex items-center gap-2 text-xs font-medium text-zinc-500">
              <span className={cn("size-2 rounded-full", STATUS_META[s].dot)} />
              {STATUS_META[s].label}
            </p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{count(s)}</p>
          </Card>
        ))}
        <Card className="p-4">
          <p className="text-xs font-medium text-zinc-500">Appointments today</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {rows.reduce((t, r) => t + r.todays.length, 0) + unassignedToday}
          </p>
          {unassignedToday > 0 && (
            <p className="text-xs text-zinc-500">{unassignedToday} with any doctor</p>
          )}
        </Card>
      </div>

      {rows.length === 0 ? (
        <EmptyState>No active doctor accounts. Add doctors under Setup → Users.</EmptyState>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((r) => (
            <Card key={r.doctor.id} className={cn("p-4", r.status === "away" && "opacity-75")}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-zinc-900">{r.doctor.name}</p>
                  {showBranch && (
                    <p className="text-xs text-zinc-500">
                      {branchName(r.doctor.branchId) ?? "All branches"}
                    </p>
                  )}
                </div>
                <span
                  className={cn(
                    "flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
                    STATUS_META[r.status].chip,
                  )}
                >
                  <span className={cn("size-1.5 rounded-full", STATUS_META[r.status].dot)} />
                  {STATUS_META[r.status].label}
                </span>
              </div>

              {r.status === "away" && (
                <p className="mt-2 text-sm text-zinc-600">On approved leave or excuse right now.</p>
              )}
              {r.current && (
                <p className="mt-2 text-sm text-zinc-700">
                  Seeing <strong>{patientName(r.current.patient)}</strong> for{" "}
                  {formatDuration(r.current.sinceMs)}
                </p>
              )}

              <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-zinc-50 p-2">
                  <dt className="text-[11px] text-zinc-500">Waiting</dt>
                  <dd className={cn("font-semibold tabular-nums", r.waiting > 3 && "text-amber-700")}>
                    {r.waiting}
                  </dd>
                </div>
                <div className="rounded-lg bg-zinc-50 p-2">
                  <dt className="text-[11px] text-zinc-500">Seen today</dt>
                  <dd className="font-semibold tabular-nums">{r.seenToday}</dd>
                </div>
                <div className="rounded-lg bg-zinc-50 p-2">
                  <dt className="text-[11px] text-zinc-500">Booked today</dt>
                  <dd className="font-semibold tabular-nums">{r.todays.length}</dd>
                </div>
              </dl>

              {r.todays.length > 0 && (
                <ul className="mt-3 flex flex-col gap-1 text-xs">
                  {r.todays.map((a) => (
                    <li
                      key={a.id}
                      className={cn(
                        "flex justify-between gap-2 rounded px-2 py-1",
                        a.status === "booked" ? "bg-sky-50 text-sky-900" : "bg-zinc-50 text-zinc-500 line-through",
                      )}
                    >
                      <span className="tabular-nums">{timeOf(a.scheduledAt)}</span>
                      <span className="truncate">{patientName(pmap.get(a.patientId))}</span>
                    </li>
                  ))}
                </ul>
              )}
              {r.next && new Date(r.next.scheduledAt).toDateString() !== new Date(now).toDateString() && (
                <p className="mt-3 text-xs text-zinc-500">
                  Next booking:{" "}
                  {new Date(r.next.scheduledAt).toLocaleString("en-KE", {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
