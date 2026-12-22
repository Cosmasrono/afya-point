// Admin-only user management. Middleware already restricts /api/users to the
// admin role; we re-check here as defense in depth.
//
// The clinic has one or two superadmins (lib/server/accounts.ts): the owner,
// and one more admin the owner may choose. Admins manage the clinic staff;
// only superadmins create or manage admins and delete accounts; only the owner
// can remove or delete the other superadmin, and nobody can remove the owner.
// Each superadmin changes only its own password and email. The developer's account is not a clinic user and never
// appears here.
import { appLink } from "@/lib/server/app-url";
import { NextResponse } from "next/server";
import * as repo from "@/lib/server/clinic-repo";
import { getSession } from "@/lib/auth/session";
import { canView, hasPermission } from "@/lib/auth/roles";
import { mailConfigured, sendCredentialsEmail } from "@/lib/server/mail";
import { isSuperAdmin, ownerId, setSuperAdmin } from "@/lib/server/accounts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
async function ensureCanManageUsers() {
  const session = await getSession();
  return session && hasPermission(session.role, "users.manage") ? session : null;
}

const forbidden = (error: string) => NextResponse.json({ error }, { status: 403 });

export async function GET() {
  // Admins manage users; the developer may look (its writes are refused).
  const session = await getSession();
  if (!session || !canView(session.role, "users.manage")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const users = await repo.listUsers();
  const owner = await ownerId();
  return NextResponse.json({
    users,
    me: { id: session.id, superAdmin: await isSuperAdmin(session.id), owner: owner === session.id },
    ownerId: owner,
  });
}

export async function POST(req: Request) {
  const session = await ensureCanManageUsers();
  if (!session) return forbidden("Forbidden");
  const body = await req.json();
  if (body?.role === "admin" && !(await isSuperAdmin(session.id))) {
    return forbidden("Only a superadmin can create admin accounts.");
  }
  const result = await repo.createUser(body);
  if ("error" in result) {
    return NextResponse.json(result, { status: 400 });
  }

  // Email the new account its sign-in details. Failing to send must not undo
  // the account, so problems come back as a warning the admin can act on.
  let warning: string | undefined;
  if (result.user.email) {
    if (!mailConfigured()) {
      warning =
        "User was created, but email is not configured, so the sign-in details were not sent.";
    } else {
      try {
        // A setup token lets them pick their own password straight from the
        // email; the temporary password is the fallback if it lapses.
        const reset = await repo.createPasswordReset(
          result.user.email,
          repo.SETUP_TTL_MS,
        );
        const origin = appLink("/", req.url).origin;
        await sendCredentialsEmail({
          to: result.user.email,
          name: result.user.name,
          username: result.user.username,
          password: result.tempPassword,
          setupLink: new URL(
            reset
              ? `/reset-password?token=${reset.token}`
              : "/forgot-password",
            origin,
          ).toString(),
        });
      } catch (err) {
        console.error("credentials email failed", err);
        warning =
          "User was created, but we could not email the sign-in details.";
      }
    }
  }

  return NextResponse.json({ users: await repo.listUsers(), warning });
}

export async function PATCH(req: Request) {
  const session = await ensureCanManageUsers();
  if (!session) return forbidden("Forbidden");
  const body = (await req.json()) as {
    id?: string;
    role?: string;
    active?: boolean;
    password?: string;
    email?: string;
    branchId?: string;
    superAdmin?: boolean;
  };
  const target = body.id ? await repo.getUserById(body.id) : null;
  if (!target) return NextResponse.json({ error: "User not found." }, { status: 404 });

  // Granting or removing superadmin is its own action, never mixed with others.
  if (typeof body.superAdmin === "boolean") {
    const r = await setSuperAdmin(session.id, target.id, body.superAdmin);
    if ("error" in r) return forbidden(r.error);
    return NextResponse.json({ users: await repo.listUsers() });
  }

  const actorIsSuper = await isSuperAdmin(session.id);
  if (target.superAdmin) {
    if (body.role !== undefined && body.role !== "admin") return forbidden("A superadmin can't be given another role.");
    if (body.active === false) return forbidden("A superadmin can't be disabled.");
    if (target.id !== session.id) return forbidden("Superadmins can only change their own account.");
  } else if (target.role === "admin" || body.role === "admin") {
    if (!actorIsSuper) return forbidden("Only a superadmin can manage admin accounts.");
  }

  const result = await repo.updateUser({ ...body, id: target.id } as Parameters<typeof repo.updateUser>[0]);
  if ("error" in result) {
    return NextResponse.json(result, { status: 400 });
  }
  return NextResponse.json({ users: await repo.listUsers() });
}

export async function DELETE(req: Request) {
  const session = await ensureCanManageUsers();
  if (!session) return forbidden("Forbidden");
  if (!(await isSuperAdmin(session.id))) return forbidden("Only a superadmin can delete users.");

  const { id } = (await req.json()) as { id?: string };
  if (!id) return NextResponse.json({ error: "User not found." }, { status: 404 });

  const result = await repo.deleteUser(id, session.id);
  if ("error" in result) {
    return NextResponse.json(result, { status: 400 });
  }
  return NextResponse.json({ users: await repo.listUsers() });
}
