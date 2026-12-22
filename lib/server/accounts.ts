// Who may hold the two special accounts, and the rules that keep each one single.
//
// THE DEVELOPER (software provider). One per system, stored as a user with role
// "developer" and the developer email (lib/auth/developer-identity.ts, default
// dev.cossi001@gmail.com). It signs itself up on /developer-signup; the account
// stays switched off until the link emailed to that address is opened, so
// only the owner of the inbox can claim it. Once confirmed it can't be signed
// up again (a forgotten password goes through "Forgot password?"). Clinic
// admins never see, create, edit or delete it.
//
// THE SUPERADMIN. One per clinic: the admin created at first-time setup (or,
// on a system set up before superadmins existed, its oldest admin). It alone
// deletes users and creates or manages other admins; nobody can disable,
// demote or delete it, and only it changes its own password and email.

import { createHash, randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import type { SessionUser } from "@/lib/auth/roles";
import { DEVELOPER_ID, developerEmail } from "@/lib/auth/developer-identity";

const CONFIRM_TTL_MS = 24 * 60 * 60 * 1000; // confirmation links live a day
const MIN_DEVELOPER_PASSWORD = 10;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// --- superadmin ----------------------------------------------------------------

/** The superadmin's user id. Systems set up before superadmins existed get
 *  their oldest admin promoted the first time this is asked. */
export async function superAdminId(): Promise<string | null> {
  const current = await prisma.user.findFirst({ where: { superAdmin: true }, select: { id: true } });
  if (current) return current.id;
  const oldest = await prisma.user.findFirst({
    where: { role: "admin" },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (!oldest) return null;
  await prisma.user.update({ where: { id: oldest.id }, data: { superAdmin: true } });
  return oldest.id;
}

export async function isSuperAdmin(userId: string): Promise<boolean> {
  return (await superAdminId()) === userId;
}

// --- developer -------------------------------------------------------------------

/** Clinic accounts only — the developer's own record is not a clinic user. */
export const CLINIC_USERS = { role: { not: "developer" } } as const;

/** Step 1: create (or refresh) the unconfirmed developer account and return
 *  the token for the emailed confirmation link. */
export async function startDeveloperSignup(input: {
  name: string;
  email: string;
  password: string;
}): Promise<{ error: string; status: number } | { token: string; to: string; name: string }> {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim() || "Developer";
  if (email !== developerEmail()) {
    return { error: "Developer sign-up is only open to the system provider's email.", status: 403 };
  }
  if (String(input.password ?? "").length < MIN_DEVELOPER_PASSWORD) {
    return { error: `Use a password of at least ${MIN_DEVELOPER_PASSWORD} characters.`, status: 400 };
  }

  const existing = await prisma.user.findFirst({ where: { role: "developer" } });
  if (existing?.active) {
    return {
      error: "The developer account already exists. Sign in, or use “Forgot password?” if you can't.",
      status: 409,
    };
  }
  // A staff account must never hold the developer's email or username.
  const clash = await prisma.user.findFirst({
    where: { role: { not: "developer" }, OR: [{ email }, { username: email }] },
  });
  if (clash) return { error: "That email is already used by a clinic account.", status: 409 };

  const passwordHash = await hashPassword(input.password);
  const user = existing
    ? await prisma.user.update({
        where: { id: existing.id },
        data: { name, email, username: email, passwordHash, active: false },
      })
    : await prisma.user.create({
        data: { name, email, username: email, passwordHash, role: "developer", active: false },
      });

  // A new sign-up supersedes any earlier link.
  await prisma.passwordReset.deleteMany({ where: { userId: user.id } });
  const token = randomBytes(32).toString("base64url");
  await prisma.passwordReset.create({
    data: { userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + CONFIRM_TTL_MS) },
  });
  return { token, to: email, name };
}

/** Step 2: the emailed link was opened — switch the developer account on. */
export async function confirmDeveloper(token: string): Promise<boolean> {
  const link = await prisma.passwordReset.findUnique({ where: { tokenHash: hashToken(String(token ?? "")) } });
  if (!link || link.usedAt || link.expiresAt < new Date()) return false;
  const user = await prisma.user.findUnique({ where: { id: link.userId } });
  if (!user || user.role !== "developer" || user.email?.toLowerCase() !== developerEmail()) return false;
  // Never a second developer: if another one is already confirmed, refuse.
  const other = await prisma.user.findFirst({ where: { role: "developer", active: true, id: { not: user.id } } });
  if (other) return false;
  await prisma.user.update({ where: { id: user.id }, data: { active: true } });
  await prisma.passwordReset.update({ where: { id: link.id }, data: { usedAt: new Date() } });
  return true;
}

/** Sign-in for the developer. "pending" = signed up but the email link
 *  hasn't been opened yet. */
export async function developerLogin(
  identifier: string,
  password: string,
): Promise<SessionUser | "pending" | null> {
  const email = developerEmail();
  if (identifier.trim().toLowerCase() !== email) return null;
  const user = await prisma.user.findFirst({ where: { role: "developer", email } });
  if (!user || !(await verifyPassword(password, user.passwordHash))) return null;
  if (!user.active) return "pending";
  // The session carries the fixed developer id, so anything that looks the
  // session's user up among clinic records quietly finds nothing.
  return { id: DEVELOPER_ID, username: email, name: user.name || "Developer support", role: "developer" };
}
