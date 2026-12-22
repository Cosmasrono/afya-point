// WhatsApp reminders via "click to chat" links (wa.me). The link opens
// WhatsApp (app or web) on the staff member's device with the message
// typed out; they press send. No WhatsApp Business account is needed.

/** Kenyan numbers in international form for wa.me: "0712 345 678",
 *  "712345678" and "+254712345678" all become "254712345678".
 *  Returns null when it doesn't look like a phone number. */
export function toWhatsAppNumber(phone: string | undefined): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = `254${digits.slice(1)}`;
  else if (/^[17]\d{8}$/.test(digits)) digits = `254${digits}`;
  return digits.length >= 10 && digits.length <= 15 ? digits : null;
}

/** The reminder text: who, when, which doctor, where. */
export function appointmentReminderText(opts: {
  patientName: string;
  scheduledAt: string; // ISO
  reason: string;
  doctorName?: string;
  branchName?: string;
  branchPhone?: string;
}): string {
  const when = new Date(opts.scheduledAt).toLocaleString("en-KE", {
    timeZone: "Africa/Nairobi",
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
  const clinic = opts.branchName ? `Afya Point Medical Centre ${opts.branchName}` : "Afya Point Medical Centre";
  return [
    `Hello ${opts.patientName},`,
    "",
    `This is a reminder of your appointment at ${clinic}:`,
    `Date & time: ${when}`,
    `Doctor: ${opts.doctorName ?? "Any available doctor"}`,
    `Reason: ${opts.reason}`,
    "",
    "Please arrive 10 minutes early.",
    opts.branchPhone
      ? `To change or cancel, call us on ${opts.branchPhone}.`
      : "To change or cancel, please reply to this message.",
  ].join("\n");
}

export function whatsAppLink(number: string, text: string): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}
