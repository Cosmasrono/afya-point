// Outbound email (SMTP via nodemailer). Node.js runtime only.
//
// Reads the MAIL_* variables from .env. When they are missing (e.g. a fresh
// checkout) the send functions throw, and callers surface a friendly error.
import nodemailer from "nodemailer";

export function mailConfigured(): boolean {
  return Boolean(process.env.MAIL_HOST && process.env.MAIL_USERNAME);
}

function transporter() {
  const port = Number(process.env.MAIL_PORT ?? 587);
  return nodemailer.createTransport({
    host: process.env.MAIL_HOST,
    port,
    secure: port === 465, // 587 uses STARTTLS, negotiated automatically
    auth: {
      user: process.env.MAIL_USERNAME,
      pass: process.env.MAIL_PASSWORD,
    },
  });
}

export async function sendPasswordResetEmail(opts: {
  to: string;
  name: string;
  link: string;
}): Promise<void> {
  const from = `"${process.env.MAIL_FROM_NAME ?? "Mibuyuni Afyapoint Clinic"}" <${
    process.env.MAIL_FROM_ADDRESS ?? process.env.MAIL_USERNAME
  }>`;

  await transporter().sendMail({
    from,
    to: opts.to,
    subject: "Reset your Mibuyuni Afyapoint Clinic password",
    text: [
      `Hi ${opts.name},`,
      "",
      "Someone (hopefully you) asked to reset your Mibuyuni Afyapoint Clinic password.",
      "Open the link below to choose a new one. It expires in 30 minutes",
      "and can only be used once.",
      "",
      opts.link,
      "",
      "If you didn't request this, you can safely ignore this email.",
    ].join("\n"),
    html: `
      <div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:480px;margin:0 auto;padding:24px">
        <h2 style="color:#134e4a;margin:0 0 12px">Reset your Mibuyuni Afyapoint Clinic password</h2>
        <p style="color:#3f3f46;line-height:1.6">Hi ${opts.name},</p>
        <p style="color:#3f3f46;line-height:1.6">
          Someone (hopefully you) asked to reset your Mibuyuni Afyapoint Clinic password.
          Click the button below to choose a new one. The link expires in
          <strong>30 minutes</strong> and can only be used once.
        </p>
        <p style="margin:24px 0">
          <a href="${opts.link}"
             style="background:#0d9488;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;display:inline-block;font-weight:600">
            Choose a new password
          </a>
        </p>
        <p style="color:#71717a;font-size:13px;line-height:1.6">
          If the button doesn't work, copy this link into your browser:<br/>
          <a href="${opts.link}" style="color:#0d9488;word-break:break-all">${opts.link}</a>
        </p>
        <p style="color:#71717a;font-size:13px">
          If you didn't request this, you can safely ignore this email.
        </p>
      </div>`,
  });
}

/** An approved superadmin asked to sign up: the link where they choose their
 *  name and password. */
export async function sendSuperAdminSignupEmail(opts: { to: string; link: string }): Promise<void> {
  const from = `"${process.env.MAIL_FROM_NAME ?? "Mibuyuni Afyapoint Clinic"}" <${
    process.env.MAIL_FROM_ADDRESS ?? process.env.MAIL_USERNAME
  }>`;
  await transporter().sendMail({
    from,
    to: opts.to,
    subject: "Finish your superadmin sign-up",
    text: [
      "Hello,",
      "",
      "You have been approved as a superadmin of the clinic system.",
      "Open the link below to choose your name and password. It expires in 24 hours.",
      "",
      opts.link,
      "",
      "If you didn't ask for this, ignore this email. Don't forward it: the link gives access to the account.",
    ].join("\n"),
    html: `
      <div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:480px;margin:0 auto;padding:24px">
        <h2 style="color:#134e4a;margin:0 0 12px">Finish your superadmin sign-up</h2>
        <p style="color:#3f3f46;line-height:1.6">
          You have been approved as a superadmin of the clinic system. Click below to choose your name and
          password. The link expires in <strong>24 hours</strong>.
        </p>
        <p style="margin:24px 0">
          <a href="${opts.link}"
             style="background:#0d9488;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;display:inline-block;font-weight:600">
            Choose my password
          </a>
        </p>
        <p style="color:#71717a;font-size:13px;line-height:1.6">
          If the button doesn't work, copy this link into your browser:<br/>
          <a href="${opts.link}" style="color:#0d9488;word-break:break-all">${opts.link}</a>
        </p>
        <p style="color:#71717a;font-size:13px">
          If you didn't ask for this, ignore this email. Don't forward it: the link gives access to the account.
        </p>
      </div>`,
  });
}

/** The developer confirms their sign-up: the account only works once this
 *  link is opened, which proves they own the developer email. */
export async function sendDeveloperConfirmEmail(opts: {
  to: string;
  name: string;
  link: string;
}): Promise<void> {
  const from = `"${process.env.MAIL_FROM_NAME ?? "Mibuyuni Afyapoint Clinic"}" <${
    process.env.MAIL_FROM_ADDRESS ?? process.env.MAIL_USERNAME
  }>`;

  await transporter().sendMail({
    from,
    to: opts.to,
    subject: "Confirm your developer account",
    text: [
      `Hi ${opts.name},`,
      "",
      "Someone (hopefully you) signed up as the developer of this clinic system.",
      "Open the link below to switch the account on. It expires in 24 hours.",
      "",
      opts.link,
      "",
      "If this wasn't you, ignore this email — the account stays switched off.",
    ].join("\n"),
    html: `
      <div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:480px;margin:0 auto;padding:24px">
        <h2 style="color:#134e4a;margin:0 0 12px">Confirm your developer account</h2>
        <p style="color:#3f3f46;line-height:1.6">Hi ${opts.name},</p>
        <p style="color:#3f3f46;line-height:1.6">
          Someone (hopefully you) signed up as the developer of this clinic system.
          Click below to switch the account on. The link expires in <strong>24 hours</strong>.
        </p>
        <p style="margin:24px 0">
          <a href="${opts.link}"
             style="background:#0d9488;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;display:inline-block;font-weight:600">
            Confirm developer account
          </a>
        </p>
        <p style="color:#71717a;font-size:13px;line-height:1.6">
          If the button doesn't work, copy this link into your browser:<br/>
          <a href="${opts.link}" style="color:#0d9488;word-break:break-all">${opts.link}</a>
        </p>
        <p style="color:#71717a;font-size:13px">
          If this wasn't you, ignore this email — the account stays switched off.
        </p>
      </div>`,
  });
}

export async function sendAccountSetupEmail(opts: {
  to: string;
  name: string;
  link: string;
}): Promise<void> {
  const from = `"${process.env.MAIL_FROM_NAME ?? "Mibuyuni Afyapoint Clinic"}" <${
    process.env.MAIL_FROM_ADDRESS ?? process.env.MAIL_USERNAME
  }>`;

  await transporter().sendMail({
    from,
    to: opts.to,
    subject: "Set up your Mibuyuni Afyapoint Clinic account password",
    text: [
      `Hi ${opts.name},`,
      "",
      "An account has been created for you on Mibuyuni Afyapoint Clinic.",
      "Open the link below to choose your password.",
      "The link expires in 30 minutes and can only be used once.",
      "",
      opts.link,
      "",
      "If you were not expecting this, contact your administrator.",
    ].join("\n"),
    html: `
      <div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:480px;margin:0 auto;padding:24px">
        <h2 style="color:#134e4a;margin:0 0 12px">Set up your Mibuyuni Afyapoint Clinic password</h2>
        <p style="color:#3f3f46;line-height:1.6">Hi ${opts.name},</p>
        <p style="color:#3f3f46;line-height:1.6">
          An account has been created for you on Mibuyuni Afyapoint Clinic. Click the button below
          to choose your password. The link expires in <strong>30 minutes</strong>
          and can only be used once.
        </p>
        <p style="margin:24px 0">
          <a href="${opts.link}"
             style="background:#0d9488;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;display:inline-block;font-weight:600">
            Set my password
          </a>
        </p>
        <p style="color:#71717a;font-size:13px;line-height:1.6">
          If the button doesn't work, copy this link into your browser:<br/>
          <a href="${opts.link}" style="color:#0d9488;word-break:break-all">${opts.link}</a>
        </p>
        <p style="color:#71717a;font-size:13px">
          If you were not expecting this, contact your administrator.
        </p>
      </div>`,
  });
}

export async function sendCredentialsEmail(opts: {
  to: string;
  name: string;
  username: string;
  password: string;
  setupLink: string;
}): Promise<void> {
  const from = `"${process.env.MAIL_FROM_NAME ?? "Mibuyuni Afyapoint Clinic"}" <${
    process.env.MAIL_FROM_ADDRESS ?? process.env.MAIL_USERNAME
  }>`;

  await transporter().sendMail({
    from,
    to: opts.to,
    subject: "Your Mibuyuni Afyapoint Clinic account — choose your password",
    text: [
      `Hi ${opts.name},`,
      "",
      "An account has been created for you on Mibuyuni Afyapoint Clinic.",
      "Open the link below to choose a password you'll remember:",
      "",
      opts.setupLink,
      "",
      `Your username is: ${opts.username}`,
      "",
      "The link works for 7 days. If it expires, or if you would rather sign",
      "in first, use this temporary password and change it later from the",
      "'Forgot password' link on the sign-in page:",
      "",
      `  Temporary password: ${opts.password}`,
      "",
      "If you were not expecting this, contact your administrator.",
    ].join("\n"),
    html: `
      <div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:480px;margin:0 auto;padding:24px">
        <h2 style="color:#134e4a;margin:0 0 12px">Welcome to Mibuyuni Afyapoint Clinic</h2>
        <p style="color:#3f3f46;line-height:1.6">Hi ${opts.name},</p>
        <p style="color:#3f3f46;line-height:1.6">
          An account has been created for you. Click below to choose a password
          you&rsquo;ll remember &mdash; the link works for <strong>7 days</strong>.
        </p>
        <p style="margin:24px 0">
          <a href="${opts.setupLink}"
             style="background:#0d9488;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;display:inline-block;font-weight:600">
            Choose my password
          </a>
        </p>
        <table style="margin:20px 0;border-collapse:collapse;background:#f4f4f5;border-radius:10px">
          <tr>
            <td style="padding:10px 16px;color:#71717a;font-size:13px">Username</td>
            <td style="padding:10px 16px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-weight:600;color:#18181b">${opts.username}</td>
          </tr>
          <tr>
            <td style="padding:10px 16px;color:#71717a;font-size:13px">Temporary password</td>
            <td style="padding:10px 16px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-weight:600;color:#18181b">${opts.password}</td>
          </tr>
        </table>
        <p style="color:#71717a;font-size:13px;line-height:1.6">
          You can also sign in with the temporary password above and change it
          later from the <strong>Forgot password</strong> link on the sign-in page.
        </p>
        <p style="color:#71717a;font-size:13px;line-height:1.6">
          If the button doesn&rsquo;t work, copy this link into your browser:<br/>
          <a href="${opts.setupLink}" style="color:#0d9488;word-break:break-all">${opts.setupLink}</a>
        </p>
        <p style="color:#71717a;font-size:13px">
          If you were not expecting this, contact your administrator.
        </p>
      </div>`,
  });
}

const escapeHtml = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/** The clinic's local time for dates in patient emails. The server may run
 *  in UTC, so the zone is explicit (override with CLINIC_TIMEZONE). */
export function formatClinicDateTime(at: Date): string {
  return at.toLocaleString("en-KE", {
    timeZone: process.env.CLINIC_TIMEZONE ?? "Africa/Nairobi",
    dateStyle: "full",
    timeStyle: "short",
  });
}

/** Tell a patient their appointment was booked, moved or cancelled, or
 *  remind them of one coming up. */
export async function sendAppointmentEmail(opts: {
  to: string;
  patientName: string;
  kind: "booked" | "moved" | "cancelled" | "reminder";
  scheduledAt: Date;
  reason: string;
  doctorName?: string;
  branchName?: string;
  branchAddress?: string;
  branchPhone?: string;
}): Promise<void> {
  const clinic = process.env.MAIL_FROM_NAME ?? "Mibuyuni Afyapoint Clinic";
  const from = `"${clinic}" <${
    process.env.MAIL_FROM_ADDRESS ?? process.env.MAIL_USERNAME
  }>`;
  const when = formatClinicDateTime(opts.scheduledAt);
  const where = [opts.branchName, opts.branchAddress].filter(Boolean).join(", ");
  const subject =
    opts.kind === "cancelled"
      ? `Your appointment on ${when} has been cancelled`
      : opts.kind === "moved"
        ? `Your appointment has been moved to ${when}`
        : opts.kind === "reminder"
          ? `Reminder: your appointment on ${when}`
          : `Appointment confirmed: ${when}`;
  const intro =
    opts.kind === "cancelled"
      ? "Your appointment below has been cancelled. Please contact us if you would like to book a new time."
      : opts.kind === "moved"
        ? "Your appointment has been moved. The new details are below."
        : opts.kind === "reminder"
          ? "This is a reminder of your upcoming appointment. The details are below."
          : "Your appointment is booked. The details are below.";
  const rows: [string, string][] = [
    ["Date & time", when],
    ["Reason", opts.reason],
    ...(opts.doctorName ? ([["Doctor", opts.doctorName]] as [string, string][]) : []),
    ...(where ? ([["Where", where]] as [string, string][]) : []),
  ];
  const contact = opts.branchPhone
    ? `To change or cancel, call us on ${opts.branchPhone}.`
    : "To change or cancel, please contact the clinic.";

  await transporter().sendMail({
    from,
    to: opts.to,
    subject,
    text: [
      `Hi ${opts.patientName},`,
      "",
      intro,
      "",
      ...rows.map(([k, v]) => `${k}: ${v}`),
      "",
      opts.kind === "cancelled" ? "" : "Please arrive 10 minutes early.",
      contact,
      "",
      clinic,
    ].join("\n"),
    html: `
      <div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:480px;margin:0 auto;padding:24px">
        <h2 style="color:#134e4a;margin:0 0 12px">${escapeHtml(subject)}</h2>
        <p style="color:#3f3f46;line-height:1.6">Hi ${escapeHtml(opts.patientName)},</p>
        <p style="color:#3f3f46;line-height:1.6">${escapeHtml(intro)}</p>
        <table style="margin:20px 0;border-collapse:collapse;background:#f4f4f5;border-radius:10px;width:100%">
          ${rows
            .map(
              ([k, v]) => `<tr>
            <td style="padding:10px 16px;color:#71717a;font-size:13px;white-space:nowrap">${escapeHtml(k)}</td>
            <td style="padding:10px 16px;font-weight:600;color:#18181b">${escapeHtml(v)}</td>
          </tr>`,
            )
            .join("")}
        </table>
        ${
          opts.kind === "cancelled"
            ? ""
            : `<p style="color:#3f3f46;line-height:1.6">Please arrive 10 minutes early.</p>`
        }
        <p style="color:#71717a;font-size:13px;line-height:1.6">${escapeHtml(contact)}</p>
        <p style="color:#71717a;font-size:13px">${escapeHtml(clinic)}</p>
      </div>`,
  });
}
