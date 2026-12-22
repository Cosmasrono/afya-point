// Amani, the voice assistant (the CarePham voice desk), places reminder calls for our appointments.
//
// Out: every booked / moved / cancelled appointment is copied to Amani's API, keyed by our
//      appointment id (`external_id`), so Amani can call the patient before the visit.
// In:  Amani posts the result of each call to /api/integrations/amani (see that route), and the
//      result is written as one "📞 Amani:" line in the appointment's notes.
//
// Settings (.env.local or .env). Leave AMANI_API_URL empty to switch the whole thing off.
//   AMANI_API_URL=http://127.0.0.1:8000/api/v1
//   AMANI_API_TOKEN=<Amani: Settings → API access → Create API token>
//   AMANI_WEBHOOK_SECRET=<Amani: Settings → API access → Send call results to your system>
//   AMANI_CLINIC=clinic        (optional: only needed if the token can reach several clinics)

import { createHmac, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";

const NOTE_MARK = "📞 Amani:";

export function amaniConfigured(): boolean {
  return Boolean(process.env.AMANI_API_URL?.trim() && process.env.AMANI_API_TOKEN?.trim());
}

/** Copy one appointment's current state to Amani. Never throws: a failure is noted on the appointment. */
export async function syncAppointmentToAmani(id: string): Promise<void> {
  if (!amaniConfigured()) return;
  try {
    const a = await prisma.appointment.findUnique({ where: { id } });
    if (!a) return;
    if (a.status === "cancelled") {
      const res = await amani("POST", `/bookings/${encodeURIComponent(id)}/cancel`, {
        reason: "Cancelled in the clinic system",
      });
      // 404: Amani never had it (booked before the link was set up). Nothing to cancel.
      if (!res.ok && res.status !== 404) throw new Error(await describe(res));
      return;
    }
    if (a.status !== "booked") return; // attended / missed: the visit is over, nothing to remind
    if (a.scheduledAt.getTime() < Date.now()) return;

    const patient = await prisma.patient.findUnique({ where: { id: a.patientId } });
    if (!patient) return;
    const doctor = a.doctorId
      ? await prisma.user.findUnique({ where: { id: a.doctorId }, select: { name: true } })
      : null;
    const phone = patient.phone?.replace(/[^\d+]/g, "") || undefined;
    const body = {
      ...(process.env.AMANI_CLINIC?.trim() && { clinic: process.env.AMANI_CLINIC.trim() }),
      external_id: id,
      starts_at: a.scheduledAt.toISOString(),
      name: `${patient.firstName} ${patient.lastName}`.trim(),
      phone,
      reason: [a.reason, doctor ? `with ${doctor.name}` : null].filter(Boolean).join(", ").slice(0, 300),
      remind_by: "call", // the clinic system sends its own emails
      send_confirmation: false,
      keep_time: true, // our calendar and doctors decide what is free
    };

    let res = await amani("POST", "/bookings", body);
    if (res.status === 409) {
      // Already there: update it (new time, name or phone).
      const { external_id: _ignored, clinic: _c, ...changes } = body as typeof body & { clinic?: string };
      res = await amani("PATCH", `/bookings/${encodeURIComponent(id)}`, changes);
    }
    if (!res.ok) throw new Error(await describe(res));
    if (!phone) await setAmaniNote(id, "⚠ No phone number on file, so no reminder call can be made.");
    else await clearAmaniWarning(id);
  } catch (err) {
    console.error("Amani sync failed", id, err);
    await setAmaniNote(id, `⚠ Not sent to Amani for a reminder call (${shortError(err)}). Resend the email to try again.`);
  }
}

/** Run the sync without making the person who booked wait for Amani. */
export function syncInBackground(id: string): void {
  if (!amaniConfigured()) return;
  void syncAppointmentToAmani(id);
}

// --- results coming back from Amani -------------------------------------------------

/** Check Amani's X-CarePham-Signature ("t=<unix>,v1=<hex hmac>") over the raw body. */
export function verifyAmaniSignature(raw: string, header: string | null): boolean {
  const secret = process.env.AMANI_WEBHOOK_SECRET?.trim();
  if (!secret || !header) return false;
  const parts = Object.fromEntries(
    header.split(",").map((p) => {
      const i = p.indexOf("=");
      return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
    }),
  );
  const t = Number(parts.t);
  if (!Number.isFinite(t) || Math.abs(Date.now() / 1000 - t) > 300) return false; // 5 minutes
  const expected = createHmac("sha256", secret).update(`${t}.${raw}`).digest("hex");
  const given = String(parts.v1 ?? "");
  return given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

/** Put (or replace) the single "📞 Amani:" line in an appointment's notes. Staff notes stay as they are. */
export async function setAmaniNote(id: string, text: string): Promise<void> {
  const a = await prisma.appointment.findUnique({ where: { id }, select: { notes: true } });
  if (!a) return;
  const staff = withoutAmaniLine(a.notes);
  const line = `${NOTE_MARK} ${text}`;
  await prisma.appointment.update({
    where: { id },
    data: { notes: (staff ? `${staff}\n${line}` : line).slice(0, 1000) },
  });
}

async function clearAmaniWarning(id: string): Promise<void> {
  const a = await prisma.appointment.findUnique({ where: { id }, select: { notes: true } });
  if (!a?.notes?.includes(`${NOTE_MARK} ⚠`)) return;
  await prisma.appointment.update({
    where: { id },
    data: { notes: withoutAmaniLine(a.notes) || null },
  });
}

function withoutAmaniLine(notes: string | null | undefined): string {
  return (notes ?? "")
    .split("\n")
    .filter((l) => !l.startsWith(NOTE_MARK))
    .join("\n")
    .trim();
}

// --- HTTP -----------------------------------------------------------------------------

async function amani(method: string, path: string, body?: unknown): Promise<Response> {
  const base = process.env.AMANI_API_URL!.trim().replace(/\/+$/, "");
  return fetch(`${base}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${process.env.AMANI_API_TOKEN!.trim()}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    // Amani answers one request at a time and may be busy talking to a caller.
    signal: AbortSignal.timeout(60_000),
  });
}

async function describe(res: Response): Promise<string> {
  let msg = "";
  try {
    const j = (await res.json()) as { error?: string; message?: string };
    msg = j.error || j.message || "";
  } catch {
    /* not JSON */
  }
  return `HTTP ${res.status}${msg ? `: ${msg}` : ""}`;
}

function shortError(err: unknown): string {
  const m = err instanceof Error ? err.message : String(err);
  if (/fetch failed|ECONNREFUSED/i.test(m)) return "Amani is not running";
  if (/timeout|aborted/i.test(m)) return "Amani did not answer in time";
  return m.slice(0, 120);
}
