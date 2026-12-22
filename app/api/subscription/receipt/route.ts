// One subscription payment's receipt, for printing or saving as PDF.
//   GET /api/subscription/receipt?id=<payment id> → PaymentReceipt
// Clinic admins (who pay) and the developer only; successful payments only.

import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { paymentReceipt } from "@/lib/server/subscription";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.role !== "admin" && session.role !== "developer") {
    return NextResponse.json({ error: "Only a clinic administrator can view subscription receipts." }, { status: 403 });
  }
  const id = new URL(req.url).searchParams.get("id");
  if (!id || !/^[a-f0-9]{24}$/i.test(id)) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  try {
    const receipt = await paymentReceipt(id);
    if (!receipt) return NextResponse.json({ error: "No receipt: this payment wasn't completed." }, { status: 404 });
    return NextResponse.json(receipt);
  } catch (err) {
    console.error("GET /api/subscription/receipt failed", err);
    return NextResponse.json({ error: "Could not load the receipt." }, { status: 500 });
  }
}
