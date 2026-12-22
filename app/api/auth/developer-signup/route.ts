// POST /api/auth/developer-signup { name, email, password }
// The developer signs up; the account stays off until the emailed link is
// opened. Only the developer email may sign up, and only once.
import { NextResponse } from "next/server";
import { startDeveloperSignup } from "@/lib/server/accounts";
import { mailConfigured, sendDeveloperConfirmEmail } from "@/lib/server/mail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    if (!mailConfigured()) {
      return NextResponse.json(
        { error: "Email isn't configured on this server, so the confirmation link can't be sent." },
        { status: 503 },
      );
    }
    const body = (await req.json().catch(() => ({}))) as { name?: string; email?: string; password?: string };
    const r = await startDeveloperSignup({
      name: String(body.name ?? ""),
      email: String(body.email ?? ""),
      password: String(body.password ?? ""),
    });
    if ("error" in r) return NextResponse.json({ error: r.error }, { status: r.status });

    const link = new URL(
      `/api/auth/developer-confirm?token=${r.token}`,
      process.env.APP_URL ?? new URL(req.url).origin,
    ).toString();
    await sendDeveloperConfirmEmail({ to: r.to, name: r.name, link });
    return NextResponse.json({ ok: true, sentTo: r.to });
  } catch (err) {
    console.error("developer sign-up failed", err);
    return NextResponse.json({ error: "Sign-up failed. Try again shortly." }, { status: 500 });
  }
}
