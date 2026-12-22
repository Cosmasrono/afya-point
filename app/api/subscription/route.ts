// The monthly software subscription, paid by a clinic admin.
//   POST /api/subscription { phone, months } → starts an M-Pesa push → { id, amount }
//   GET  /api/subscription?id=<payment id>   → { status, receipt?, detail?, paidUntil? }
// The amount is always the server's fee × months, never the client's figure.
// Works while the system is locked for an unpaid subscription — that is
// exactly when an admin needs it.

import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { mpesaConfigured } from "@/lib/server/mpesa";
import { checkMpesaPayment, startMpesaPayment } from "@/lib/server/subscription";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function adminOnly() {
  const session = await getSession();
  if (!session) return { denied: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  if (session.role !== "admin") {
    return { denied: NextResponse.json({ error: "Only a clinic administrator can pay the subscription." }, { status: 403 }) };
  }
  return { session };
}

export async function POST(req: Request) {
  const { session, denied } = await adminOnly();
  if (denied) return denied;
  if (!mpesaConfigured("subscription")) {
    return NextResponse.json(
      { error: "Subscription payments aren't set up on this server yet. Please contact your system provider." },
      { status: 501 },
    );
  }
  try {
    const body = (await req.json().catch(() => ({}))) as { phone?: string; months?: number };
    const r = await startMpesaPayment({
      phone: String(body.phone ?? ""),
      months: Number(body.months ?? 1),
      by: { id: session.id, name: session.name },
    });
    if ("error" in r) return NextResponse.json({ error: r.error }, { status: r.status });
    return NextResponse.json(r);
  } catch (err) {
    console.error("POST /api/subscription failed", err);
    return NextResponse.json({ error: "M-Pesa request failed." }, { status: 500 });
  }
}

export async function GET(req: Request) {
  const { denied } = await adminOnly();
  if (denied) return denied;
  const id = new URL(req.url).searchParams.get("id");
  if (!id || !/^[a-f0-9]{24}$/i.test(id)) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  try {
    const r = await checkMpesaPayment(id);
    if (!r) return NextResponse.json({ error: "Unknown payment" }, { status: 404 });
    return NextResponse.json(r);
  } catch (err) {
    console.error("GET /api/subscription failed", err);
    return NextResponse.json({ status: "pending" });
  }
}
