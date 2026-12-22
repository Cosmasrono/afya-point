"use client";

// Booking form shared by the Appointments page (reception picks the patient)
// and the consultation (the doctor books a follow-up for the patient in front
// of them). Saving emails the patient when they have an address on file.

import { useMemo, useState } from "react";
import { bookAppointment, useClinic } from "@/lib/store";
import type { ID, Patient } from "@/lib/types";
import { Button, Field, inputClass } from "@/components/ui";
import { patientName, searchPatients } from "@/lib/selectors";

const pad = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM-DDTHH:mm" in the browser's local time, for datetime-local. */
export function toLocalInput(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 9:00 a.m., `days` from today — the usual follow-up slot. */
function morningIn(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(9, 0, 0, 0);
  return toLocalInput(d);
}

export const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit" });

export const dateTimeOf = (iso: string) =>
  new Date(iso).toLocaleString("en-KE", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

export function AppointmentForm({
  patient: fixedPatient,
  visitId,
  defaultDoctorId,
  defaultReason = "",
  onDone,
  onCancel,
}: {
  /** The patient being booked; omit to let the user search for one. */
  patient?: Patient;
  visitId?: ID;
  defaultDoctorId?: ID;
  defaultReason?: string;
  onDone?: () => void;
  onCancel?: () => void;
}) {
  const data = useClinic();
  const [query, setQuery] = useState("");
  const [pickedId, setPickedId] = useState<ID | null>(null);
  const patient = fixedPatient ?? data.patients.find((p) => p.id === pickedId);
  const [doctorId, setDoctorId] = useState<ID>(defaultDoctorId ?? "");
  const [when, setWhen] = useState(() => morningIn(fixedPatient ? 7 : 1));
  const [reason, setReason] = useState(defaultReason);
  const [notes, setNotes] = useState("");
  // Prefilled once a patient is chosen; anything typed here is saved to them.
  const [emailDraft, setEmailDraft] = useState<string | null>(null);
  const email = emailDraft ?? patient?.email ?? "";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const matches = query.trim() ? searchPatients(data, query).slice(0, 6) : [];

  // The chosen doctor's other bookings that day, so a free slot is easy to see.
  const sameDay = useMemo(() => {
    if (!doctorId || !when) return [];
    const day = new Date(when).toDateString();
    return data.appointments
      .filter(
        (a) =>
          a.doctorId === doctorId &&
          a.status === "booked" &&
          new Date(a.scheduledAt).toDateString() === day,
      )
      .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  }, [data.appointments, doctorId, when]);

  const missing = !patient
    ? "Choose a patient"
    : !when
      ? "Pick a date and time"
      : !reason.trim()
        ? "Enter the reason"
        : null;

  const save = async () => {
    if (!patient || missing) return;
    setBusy(true);
    setError(null);
    const err = await bookAppointment({
      patientId: patient.id,
      doctorId: doctorId || undefined,
      scheduledAt: new Date(when).toISOString(),
      reason: reason.trim(),
      notes: notes.trim() || undefined,
      visitId,
      email: email.trim() || undefined,
    });
    setBusy(false);
    if (err) {
      setError(err);
      return;
    }
    onDone?.();
  };

  return (
    <div className="flex flex-col gap-3">
      {!fixedPatient && (
        <Field label="Patient">
          {patient ? (
            <div className="flex items-center justify-between rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-sm">
              <span>
                <strong>{patientName(patient)}</strong>{" "}
                <span className="text-zinc-500">
                  {patient.mrn} · {patient.phone}
                </span>
              </span>
              <button
                type="button"
                className="text-xs font-medium text-teal-700 hover:underline"
                onClick={() => {
                  setPickedId(null);
                  setEmailDraft(null);
                }}
              >
                Change
              </button>
            </div>
          ) : (
            <div className="relative">
              <input
                className={`${inputClass} w-full`}
                placeholder="Search by name, MRN or national ID"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {matches.length > 0 && (
                <ul className="mt-1 overflow-hidden rounded-xl border border-zinc-200 bg-white text-sm shadow-sm">
                  {matches.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        className="flex w-full justify-between gap-3 px-3 py-2 text-left hover:bg-teal-50"
                        onClick={() => {
                          setPickedId(p.id);
                          setQuery("");
                          setEmailDraft(null);
                        }}
                      >
                        <span className="font-medium">{patientName(p)}</span>
                        <span className="text-xs text-zinc-500">
                          {p.mrn} · {p.phone}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {query.trim() && matches.length === 0 && (
                <p className="mt-1 text-xs text-zinc-500">
                  No match. New patients are registered at reception first.
                </p>
              )}
            </div>
          )}
        </Field>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Date & time">
          <input
            className={inputClass}
            type="datetime-local"
            min={toLocalInput(new Date())}
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />
        </Field>
        <Field label="Doctor">
          <select
            className={inputClass}
            value={doctorId}
            onChange={(e) => setDoctorId(e.target.value)}
          >
            <option value="">Any available doctor</option>
            {data.doctorRoster.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
                {d.away ? " (away today)" : ""}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="-mt-1 flex flex-wrap gap-2 text-xs">
        {[
          { label: "Tomorrow", days: 1 },
          { label: "In 1 week", days: 7 },
          { label: "In 2 weeks", days: 14 },
          { label: "In 1 month", days: 30 },
        ].map((q) => (
          <button
            key={q.days}
            type="button"
            className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-zinc-600 hover:bg-zinc-50"
            onClick={() => setWhen(morningIn(q.days))}
          >
            {q.label}
          </button>
        ))}
      </div>
      {sameDay.length > 0 && (
        <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
          Already booked that day: {sameDay.map((a) => timeOf(a.scheduledAt)).join(", ")}
        </p>
      )}

      <Field label="Reason">
        <input
          className={inputClass}
          placeholder="e.g. Follow-up review, results discussion"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Field>
      <Field label="Notes for the clinic (optional)">
        <textarea
          className={`${inputClass} h-16 py-2`}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </Field>
      <Field label="Patient email (confirmation is sent here)">
        <input
          className={inputClass}
          type="email"
          placeholder="name@example.com"
          value={email}
          disabled={!patient}
          onChange={(e) => setEmailDraft(e.target.value)}
        />
      </Field>
      {patient && !email.trim() && (
        <p className="-mt-1 text-xs text-zinc-500">
          No email on file, so the booking is saved without a confirmation email.
        </p>
      )}

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="flex gap-2">
        {onCancel && (
          <Button variant="secondary" className="flex-1" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button className="flex-1" disabled={busy || !!missing} onClick={save}>
          {busy
            ? "Booking…"
            : (missing ?? (email.trim() ? "Book & email patient" : "Book appointment"))}
        </Button>
      </div>
    </div>
  );
}
