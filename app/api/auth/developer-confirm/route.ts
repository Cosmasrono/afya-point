// GET /api/auth/developer-confirm?token=… — the link from the developer's
// confirmation email. Switches the account on, then sends them to sign in.
import { appLink } from "@/lib/server/app-url";
import { NextResponse } from "next/server";
import { confirmDeveloper } from "@/lib/server/accounts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const ok = await confirmDeveloper(url.searchParams.get("token") ?? "").catch(() => false);
  const to = appLink("/login", req.url);
  to.searchParams.set("developer", ok ? "confirmed" : "invalid");
  return NextResponse.redirect(to);
}
