import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/auth/password";
import { signSession, SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/auth/jwt";
import { ROLES, type Role } from "@/lib/auth/roles";
import { isDeveloperIdentity, lockAppliesTo, lockMessageFor, systemLock } from "@/lib/server/developer";
import { developerLogin } from "@/lib/server/accounts";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    // Staff sign in with whichever they were given: the username an admin
    // created for them, or their email. `email` is still accepted so an older
    // cached copy of the login page keeps working.
    const identifier = String(body.identifier ?? body.email ?? "")
      .trim()
      .toLowerCase();
    const password = body.password;

    // The one developer account (signed up and confirmed by email) always
    // gets in — it's the one that can unlock a locked system.
    const developer = identifier
      ? await developerLogin(identifier, String(password ?? ""))
      : null;
    if (developer === "pending") {
      return NextResponse.json(
        { error: "Confirm your developer account first: open the link we emailed you." },
        { status: 403 },
      );
    }
    if (developer) {
      return withSession(await signSession(developer), developer.name, developer.role);
    }
    // The developer's email/username never falls through to a staff account.
    if (isDeveloperIdentity(identifier)) {
      return NextResponse.json({ error: "Invalid username or password" }, { status: 401 });
    }

    // Guarded: a blank identifier would otherwise match the email-less users
    // created by the seed script, whose `email` is null.
    const user = identifier
      ? await prisma.user.findFirst({
          where: { OR: [{ username: identifier }, { email: identifier }] },
        })
      : null;

    const ok =
      user &&
      user.active &&
      // Only clinic roles sign in from the database — never "developer",
      // and never an account that somehow carries the developer's email.
      (ROLES as string[]).includes(user.role) &&
      !isDeveloperIdentity(user.email) &&
      (await verifyPassword(String(password ?? ""), user.passwordHash));

    if (!ok || !user) {
      return NextResponse.json(
        { error: "Invalid username or password" },
        { status: 401 },
      );
    }

    // While the system is locked, no clinic account gets in — except admins
    // when it is the subscription that ran out, so they can renew it.
    const lock = await systemLock();
    if (lockAppliesTo(lock, user.role)) {
      return NextResponse.json({ error: lockMessageFor(lock) }, { status: 423 });
    }

    const token = await signSession({
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role as Role,
    });
    return withSession(token, user.name, user.role);
  } catch (err) {
    console.error("login failed", err);
    return NextResponse.json({ error: "Login failed" }, { status: 500 });
  }
}

/** The success reply, carrying the session cookie. */
function withSession(token: string, name: string, role: string) {
  const res = NextResponse.json({ ok: true, user: { name, role } });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return res;
}
