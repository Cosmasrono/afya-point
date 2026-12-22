// Results of Amani's reminder calls (see lib/server/amani.ts).
//
//   POST /api/integrations/amani
//   X-CarePham-Signature: t=<unix time>,v1=<HMAC-SHA256 of "<t>.<raw body>" with AMANI_WEBHOOK_SECRET>
//
// No staff session here (Amani is another program), so the signature is the only way in:
// proxy.ts lets this one path through and everything is checked below.

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { rescheduleAppointment, setAppointmentStatus } from "@/lib/server/clinic-repo";
import { setAmaniNote, verifyAmaniSignature } from "@/lib/server/amani";

export const runtime = "nodejs";

interface AmaniEvent {
  event?: string;
  external_id?: string;
  result?: string;
  outcome_label?: string;
  booking?: { starts_at?: string; status?: string; reference?: string };
  previous_starts_at?: string | null;
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyAmaniSignature(raw, req.headers.get("x-carepham-signature"))) {
    return NextResponse.json({ error: "Bad or missing signature" }, { status: 401 });
  }
  let e: AmaniEvent;
  try {
    e = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Not JSON" }, { status: 400 });
  }
  if (e.event !== "reminder_call.finished") {
    return NextResponse.json({ ok: true, ignored: "unknown event" });
  }
  // Our appointment ids are MongoDB ObjectIds. Anything else isn't ours: say OK so Amani stops retrying.
  const id = e.external_id ?? "";
  const appointment = /^[a-f0-9]{24}$/i.test(id)
    ? await prisma.appointment.findUnique({ where: { id } })
    : null;
  if (!appointment) return NextResponse.json({ ok: true, ignored: "no such appointment" });

  const when = (iso?: string | null) => (iso ? short(new Date(iso)) : "");
  const today = short(new Date()); // e.g. "Tue 15 Dec, 18:02"
  let note: string;

  switch (e.result) {
    case "confirmed":
      note = `Patient confirmed on the reminder call (${today}).`;
      break;
    case "cancelled": {
      if (appointment.status === "booked") {
        await setAppointmentStatus({ id, status: "cancelled", fromAmani: true });
      }
      note = `Patient cancelled on the reminder call (${today}).`;
      break;
    }
    case "moved": {
      const to = e.booking?.starts_at;
      const moved = to
        ? await rescheduleAppointment({
            id,
            scheduledAt: to,
            doctorId: appointment.doctorId ?? undefined,
            fromAmani: true,
          })
        : { error: "no new time was given" };
      note =
        moved && "error" in moved
          ? `⚠ On the call the patient asked to move to ${when(to)}, but it could not be moved here (${moved.error}). Please phone them.`
          : `Patient moved it on the call, from ${when(e.previous_starts_at ?? appointment.scheduledAt.toISOString())} to ${when(to)}.`;
      break;
    }
    case "callback_requested":
      note = `⚠ The patient asked for a staff member to call them back (${today}).`;
      break;
    case "opted_out":
      note = `The patient asked not to get reminder calls. The appointment is unchanged.`;
      break;
    case "not_reached":
      note = `Reminder call not answered (${today}).`;
      break;
    default:
      note = `Reminder call: ${e.outcome_label ?? e.result ?? "ended"} (${today}).`;
  }
  await setAmaniNote(id, note);
  return NextResponse.json({ ok: true });
}

/** "Tue 15 Dec, 18:02" in the clinic's time zone. */
function short(at: Date): string {
  return at.toLocaleString("en-KE", {
    timeZone: process.env.CLINIC_TIMEZONE ?? "Africa/Nairobi",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}
