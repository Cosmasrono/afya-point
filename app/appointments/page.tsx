"use client";

// Booked visits: follow-ups the doctors asked for and appointments reception
// took over the phone. Booking, moving and cancelling email the patient;
// reception checks a patient in straight from their appointment.

import { useMemo, useState } from "react";
import {
  rescheduleAppointment,
  resendAppointmentEmail,
  setAppointmentStatus,
  startVisit,
  useClinic,
} from "@/lib/store";
import type { Appointment, AppointmentStatus, ID } from "@/lib/types";
import { Button, Card, EmptyState, PageHeader, cn, inputClass } from "@/components/ui";
import {
  AppointmentForm,
  dateTimeOf,
  timeOf,
  toLocalInput,
} from "@/components/AppointmentForm";
import { useSession } from "@/components/SessionProvider";
import { patientMap, patientName } from "@/lib/selectors";
import { useNow } from "@/lib/useNow";
import { appointmentReminderText, toWhatsAppNumber, whatsAppLink } from "@/lib/whatsapp";

type Tab = "today" | "upcoming" | "past" | "all";
type Source = "all" | "followup" | "booked";
const TABS: { key: Tab; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "upcoming", label: "Upcoming" },
  { key: "past", label: "Past 30 days" },
  { key: "all", label: "All" },
];

const STATUS_STYLE: Record<AppointmentStatus, string> = {
  booked: "bg-sky-50 text-sky-800 border-sky-200",
  attended: "bg-teal-50 text-teal-800 border-teal-200",
  missed: "bg-amber-50 text-amber-800 border-amber-200",
  cancelled: "bg-zinc-100 text-zinc-600 border-zinc-200",
};

export default function AppointmentsPage() {
  const data = useClinic();
  const session = useSession();
  const now = useNow();
  const [tab, setTab] = useState<Tab>("today");
  const [booking, setBooking] = useState(false);
  // Doctors land on their own list; everyone can switch.
  const [doctorFilter, setDoctorFilter] = useState<ID | "all">(
    session?.role === "doctor" ? session.id : "all",
  );
  // Follow-ups a doctor booked from a consultation carry its visitId;
  // everything else was booked from this page (usually reception).
  const [sourceFilter, setSourceFilter] = useState<Source>("all");

  const list = useMemo(() => {
    const todayKey = new Date(now).toDateString();
    return data.appointments
      .filter((a) => doctorFilter === "all" || a.doctorId === doctorFilter)
      .filter(
        (a) =>
          sourceFilter === "all" ||
          (sourceFilter === "followup" ? !!a.visitId : !a.visitId),
      )
      .filter((a) => {
        const at = new Date(a.scheduledAt);
        if (tab === "today") return at.toDateString() === todayKey;
        if (tab === "upcoming") return at.getTime() >= now && a.status === "booked";
        if (tab === "past") return at.getTime() < now && at.toDateString() !== todayKey;
        return true;
      })
      .sort((a, b) =>
        tab === "past"
          ? b.scheduledAt.localeCompare(a.scheduledAt)
          : a.scheduledAt.localeCompare(b.scheduledAt),
      );
  }, [data.appointments, tab, doctorFilter, sourceFilter, now]);

  // Group rows under a date heading.
  const groups = useMemo(() => {
    const map = new Map<string, Appointment[]>();
    for (const a of list) {
      const key = new Date(a.scheduledAt).toLocaleDateString("en-KE", {
        weekday: "long",
        day: "numeric",
        month: "long",
      });
      map.set(key, [...(map.get(key) ?? []), a]);
    }
    return [...map.entries()];
  }, [list]);

  const todayCount = data.appointments.filter(
    (a) =>
      a.status === "booked" &&
      new Date(a.scheduledAt).toDateString() === new Date(now).toDateString(),
  ).length;

  return (
    <div>
      <PageHeader
        title="Appointments"
        subtitle="Book follow-ups and visits for later. The patient is emailed when an appointment is booked, moved or cancelled."
        action={
          !booking && <Button onClick={() => setBooking(true)}>Book appointment</Button>
        }
      />

      {booking && (
        <Card className="mb-6 max-w-2xl">
          <h2 className="mb-3 font-semibold">New appointment</h2>
          <AppointmentForm
            defaultDoctorId={session?.role === "doctor" ? session.id : undefined}
            onDone={() => setBooking(false)}
            onCancel={() => setBooking(false)}
          />
        </Card>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
              tab === t.key
                ? "bg-teal-600 text-white"
                : "border border-zinc-300 bg-white text-zinc-600 hover:bg-zinc-50",
            )}
          >
            {t.label}
            {t.key === "today" && todayCount > 0 ? ` (${todayCount})` : ""}
          </button>
        ))}
        <select
          className={`${inputClass} ml-auto`}
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value as Source)}
          aria-label="Filter by how it was booked"
        >
          <option value="all">All bookings</option>
          <option value="followup">Doctor follow-ups</option>
          <option value="booked">Booked at reception</option>
        </select>
        <select
          className={inputClass}
          value={doctorFilter}
          onChange={(e) => setDoctorFilter(e.target.value)}
          aria-label="Filter by doctor"
        >
          <option value="all">All doctors</option>
          {data.doctorRoster.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </div>

      {groups.length === 0 ? (
        <EmptyState>
          {tab === "today" ? "No appointments today." : "No appointments here."}
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-5">
          {groups.map(([day, items]) => (
            <section key={day}>
              <h2 className="mb-2 text-sm font-semibold text-zinc-700">{day}</h2>
              <div className="flex flex-col gap-2">
                {items.map((a) => (
                  <AppointmentRow key={a.id} appointment={a} now={now} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function AppointmentRow({ appointment: a, now }: { appointment: Appointment; now: number }) {
  const data = useClinic();
  const session = useSession();
  const patient = patientMap(data).get(a.patientId);
  const doctor = data.doctorRoster.find((d) => d.id === a.doctorId);
  const [mode, setMode] = useState<"idle" | "move" | "email">("idle");
  const [when, setWhen] = useState(() => toLocalInput(new Date(a.scheduledAt)));
  const [doctorId, setDoctorId] = useState<ID>(a.doctorId ?? "");
  const [email, setEmail] = useState(patient?.email ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const booked = a.status === "booked";
  const isToday = new Date(a.scheduledAt).toDateString() === new Date(now).toDateString();
  const overdue = booked && new Date(a.scheduledAt).getTime() < now - 30 * 60_000;
  // Checking in opens a visit — a reception job.
  const canCheckIn =
    booked && isToday && (session?.role === "receptionist" || session?.role === "admin");
  const hasOpenVisit = data.visits.some(
    (v) => v.patientId === a.patientId && v.status !== "completed" && v.kind !== "walk-in",
  );

  // Once the booking confirmation has gone out, the email button sends a
  // reminder instead.
  const reminder = !!a.emailedAt;
  const waNumber = toWhatsAppNumber(patient?.phone);
  const branch = data.branches.find((b) => b.id === a.branchId);
  const openWhatsApp = () => {
    if (!waNumber || !patient) return;
    const text = appointmentReminderText({
      patientName: patient.firstName,
      scheduledAt: a.scheduledAt,
      reason: a.reason,
      doctorName: doctor?.name,
      branchName: branch?.name,
      branchPhone: branch?.phone,
    });
    window.open(whatsAppLink(waNumber, text), "_blank", "noopener,noreferrer");
  };

  const run = async (fn: () => Promise<string | null>) => {
    setBusy(true);
    setError(null);
    const err = await fn();
    setBusy(false);
    if (err) setError(err);
    else setMode("idle");
  };

  const checkIn = () =>
    run(async () => {
      const result = await startVisit(a.patientId, doctor && !doctor.away ? a.doctorId : undefined);
      if ("error" in result) return result.error;
      return setAppointmentStatus(a.id, "attended");
    });

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex gap-4">
          <div className="w-14 shrink-0 text-center">
            <p className="text-lg font-semibold tabular-nums text-zinc-900">{timeOf(a.scheduledAt)}</p>
          </div>
          <div>
            <p className="font-medium text-zinc-900">
              {patient ? patientName(patient) : "Unknown patient"}
              {patient && <span className="ml-2 text-xs font-normal text-zinc-500">{patient.mrn} · {patient.phone}</span>}
              {a.visitId && (
                <span className="ml-2 rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 align-middle text-xs font-medium text-violet-800">
                  Doctor follow-up
                </span>
              )}
            </p>
            <p className="text-sm text-zinc-600">
              {a.reason} · {doctor ? doctor.name : "Any available doctor"}
              {doctor?.away && isToday && <span className="ml-1 text-amber-700">(away today)</span>}
            </p>
            {a.notes && <p className="mt-1 whitespace-pre-line text-xs text-zinc-500">{a.notes}</p>}
            <p className="mt-1 text-xs">
              {a.emailedAt ? (
                <span className="text-teal-700">✓ Emailed {dateTimeOf(a.emailedAt)}</span>
              ) : a.emailError ? (
                <span className="text-amber-700">Not emailed: {a.emailError}</span>
              ) : (
                <span className="text-zinc-400">Not emailed</span>
              )}
              {a.bookedBy && <span className="text-zinc-400"> · booked by {a.bookedBy}</span>}
            </p>
          </div>
        </div>
        <span
          className={cn(
            "rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize",
            overdue ? "border-red-200 bg-red-50 text-red-700" : STATUS_STYLE[a.status],
          )}
        >
          {overdue ? "Overdue" : a.status}
        </span>
      </div>

      {booked && mode === "idle" && (
        <div className="mt-3 flex flex-wrap gap-2">
          {canCheckIn && (
            <Button
              size="sm"
              disabled={busy || hasOpenVisit}
              title={hasOpenVisit ? "This patient already has an open visit" : undefined}
              onClick={checkIn}
            >
              {hasOpenVisit ? "Already checked in" : "Check in"}
            </Button>
          )}
          {!canCheckIn && (
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => run(() => setAppointmentStatus(a.id, "attended"))}>
              Mark attended
            </Button>
          )}
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => setMode("move")}>
            Move
          </Button>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => setMode("email")}>
            {reminder ? "Email reminder" : "Send email"}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={busy || !waNumber}
            title={waNumber ? "Opens WhatsApp with the reminder typed out" : "No valid phone number on file"}
            onClick={openWhatsApp}
          >
            WhatsApp reminder
          </Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => setAppointmentStatus(a.id, "missed"))}>
            Missed
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => {
              if (window.confirm("Cancel this appointment? The patient will be emailed.")) {
                void run(() => setAppointmentStatus(a.id, "cancelled"));
              }
            }}
          >
            Cancel
          </Button>
        </div>
      )}

      {mode === "move" && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <input
            className={inputClass}
            type="datetime-local"
            min={toLocalInput(new Date())}
            value={when}
            onChange={(e) => setWhen(e.target.value)}
            aria-label="New date and time"
          />
          <select className={inputClass} value={doctorId} onChange={(e) => setDoctorId(e.target.value)} aria-label="Doctor">
            <option value="">Any available doctor</option>
            {data.doctorRoster.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            disabled={busy || !when}
            onClick={() =>
              run(() =>
                rescheduleAppointment({
                  id: a.id,
                  scheduledAt: new Date(when).toISOString(),
                  doctorId: doctorId || undefined,
                }),
              )
            }
          >
            {busy ? "Saving…" : "Move & email patient"}
          </Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => setMode("idle")}>
            Back
          </Button>
        </div>
      )}

      {mode === "email" && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <input
            className={`${inputClass} min-w-64`}
            type="email"
            placeholder="Patient email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-label="Patient email"
          />
          <Button
            size="sm"
            disabled={busy || !email.trim()}
            onClick={() => run(() => resendAppointmentEmail(a.id, email.trim(), reminder))}
          >
            {busy ? "Sending…" : reminder ? "Send reminder" : "Send"}
          </Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => setMode("idle")}>
            Back
          </Button>
        </div>
      )}

      {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    </Card>
  );
}
