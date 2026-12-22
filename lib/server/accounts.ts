// Who may hold the special accounts, and the rules that limit how many there are.
//
// THE DEVELOPER (software provider). One per system, stored as a user with role
// "developer" and the developer email (lib/auth/developer-identity.ts, default
// dev.cossi001@gmail.com). It signs itself up on /developer-signup; the account
// stays switched off until the link emailed to that address is opened, so
// only the owner of the inbox can claim it. Once confirmed it can't be signed
// up again (a forgotten password goes through "Forgot password?"). Clinic
// admins never see, create, edit or delete it.
//
// SUPERADMINS. At most two per clinic. The first is the OWNER: the admin
// created at first-time setup (or, on a system set up before superadmins
// existed, its oldest admin). The owner may make one other admin, e.g. a
// general manager, the second superadmin, and may take that back. Superadmins
// delete users and create or manage admins; nobody can disable, demote or
// delete one, and each changes only its own password and email. The owner
// can't lose the status: only the owner can grant or remove it, for others.
//
// A superadmin whose account is switched off is an APPROVED EMAIL waiting for
// its person to sign up on /superadmin-signup (a superadmin can't be disabled,
// so nothing else looks like this). They enter the email, open the link sent
// to it, and only then choose their name and password, which switches the
// account on. So nobody but the owner of the inbox can claim it.

import { createHash, randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import type { SessionUser } from "@/lib/auth/roles";
import { DEVELOPER_ID, developerEmail } from "@/lib/auth/developer-identity";

const CONFIRM_TTL_MS = 24 * 60 * 60 * 1000; // confirmation links live a day
const MIN_DEVELOPER_PASSWORD = 10;
export const MIN_SUPERADMIN_PASSWORD = 8;
const RESEND_AFTER_MS = 60_000; // at most one sign-up email a minute

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// --- superadmin ----------------------------------------------------------------

export const MAX_SUPERADMINS = 2;

/** The owner's user id: the longest-standing superadmin. Systems set up before
 *  superadmins existed get their oldest admin promoted the first time this is
 *  asked. */
export async function ownerId(): Promise<string | null> {
  const current = await prisma.user.findFirst({
    where: { superAdmin: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true },
  });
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
  if ((await ownerId()) === userId) return true;
  return (await prisma.user.count({ where: { id: userId, superAdmin: true } })) === 1;
}

/** The owner makes another admin the second superadmin, or takes it back. */
export async function setSuperAdmin(
  actorId: string,
  targetId: string,
  on: boolean,
): Promise<{ error: string } | { ok: true }> {
  const owner = await ownerId();
  if (!owner || actorId !== owner) return { error: "Only the owner can choose the second superadmin." };
  if (targetId === owner) return { error: "The owner is always a superadmin." };

  const target = await prisma.user.findUnique({ where: { id: targetId } });
  if (!target || target.role === "developer") return { error: "User not found." };
  if (!on) {
    await prisma.user.update({ where: { id: targetId }, data: { superAdmin: false } });
    return { ok: true };
  }
  if (target.superAdmin) return { ok: true };
  if (target.role !== "admin") return { error: "Make this person an administrator first." };
  if (!target.active) return { error: "Enable this account first." };
  // The owner is the oldest superadmin, so someone older can't become one too.
  const ownerUser = await prisma.user.findUnique({ where: { id: owner }, select: { createdAt: true } });
  if (ownerUser && target.createdAt < ownerUser.createdAt) {
    return { error: "This account is older than the owner's, so it can't be made a superadmin." };
  }
  if ((await prisma.user.count({ where: { superAdmin: true } })) >= MAX_SUPERADMINS) {
    return { error: `There can be at most ${MAX_SUPERADMINS} superadmins. Remove the other one first.` };
  }
  await prisma.user.update({ where: { id: targetId }, data: { superAdmin: true } });
  return { ok: true };
}

const APPROVED = { role: "admin", superAdmin: true, active: false } as const;

/** Is anyone approved as a superadmin still to sign up? */
export async function superAdminSignupOpen(): Promise<boolean> {
  return (await prisma.user.count({ where: APPROVED })) > 0;
}

/** Step 1: an approved email asks to sign up. Returns the token for the
 *  emailed link, or null when there is nothing to send. The caller answers
 *  the same either way, so the page can't be used to probe for emails. */
export async function startSuperAdminSignup(rawEmail: string): Promise<{ token: string; to: string } | null> {
  const email = rawEmail.trim().toLowerCase();
  if (!email) return null;
  const user = await prisma.user.findFirst({ where: { ...APPROVED, email } });
  if (!user) return null;
  const recent = await prisma.passwordReset.findFirst({
    where: { userId: user.id, createdAt: { gt: new Date(Date.now() - RESEND_AFTER_MS) } },
  });
  if (recent) return null;

  await prisma.passwordReset.deleteMany({ where: { userId: user.id } });
  const token = randomBytes(32).toString("base64url");
  await prisma.passwordReset.create({
    data: { userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + CONFIRM_TTL_MS) },
  });
  return { token, to: email };
}

/** Step 2: from the emailed link, they choose their name and password. */
export async function finishSuperAdminSignup(input: {
  token: string;
  name: string;
  password: string;
}): Promise<{ error: string } | { ok: true }> {
  const name = input.name.trim().slice(0, 100);
  if (!name) return { error: "Enter your name." };
  if (input.password.length < MIN_SUPERADMIN_PASSWORD) {
    return { error: `Use a password of at least ${MIN_SUPERADMIN_PASSWORD} characters.` };
  }
  const expired = { error: "This link is invalid or has expired. Enter your email again to get a new one." };
  const link = await prisma.passwordReset.findUnique({ where: { tokenHash: hashToken(input.token) } });
  if (!link || link.usedAt || link.expiresAt < new Date()) return expired;
  // Only an account still waiting to be claimed: never a way into a live one.
  const claimed = await prisma.user.updateMany({
    where: { id: link.userId, ...APPROVED },
    data: { name, passwordHash: await hashPassword(input.password), active: true },
  });
  if (claimed.count !== 1) return expired;
  await prisma.passwordReset.update({ where: { id: link.id }, data: { usedAt: new Date() } });
  return { ok: true };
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
