// POST /api/auth/superadmin-signup
//   { email }                 → emails the sign-up link, if that email is approved
//   { token, name, password } → from the link: sets them and switches the account on
import { NextResponse } from "next/server";
import { finishSuperAdminSignup, startSuperAdminSignup } from "@/lib/server/accounts";
import { mailConfigured, sendSuperAdminSignupEmail } from "@/lib/server/mail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      email?: string;
      token?: string;
      name?: string;
      password?: string;
    };
    if (body.token) {
      const r = await finishSuperAdminSignup({
        token: String(body.token),
        name: String(body.name ?? ""),
        password: String(body.password ?? ""),
      });
      return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
    }

    if (!mailConfigured()) {
      return NextResponse.json(
        { error: "Email isn't configured on this server, so the sign-up link can't be sent." },
        { status: 503 },
      );
    }
    const r = await startSuperAdminSignup(String(body.email ?? ""));
    if (r) {
      const link = new URL(
        `/superadmin-signup?token=${r.token}`,
        process.env.APP_URL ?? new URL(req.url).origin,
      ).toString();
      // Logged, not reported: an error here would reveal that the email is approved.
      await sendSuperAdminSignupEmail({ to: r.to, link }).catch((err) =>
        console.error("superadmin sign-up email failed", err),
      );
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("superadmin sign-up failed", err);
    return NextResponse.json({ error: "Sign-up failed. Try again shortly." }, { status: 500 });
  }
}
