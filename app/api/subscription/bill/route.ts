// One monthly subscription bill, for its printable page.
//   GET /api/subscription/bill?id=<bill id> → Bill (+ receiptId once paid)
// Clinic admins (who pay) and the developer only.

import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { getBill } from "@/lib/server/bills";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.role !== "admin" && session.role !== "developer") {
    return NextResponse.json({ error: "Only a clinic administrator can view subscription bills." }, { status: 403 });
  }
  const id = new URL(req.url).searchParams.get("id");
  if (!id || !/^[a-f0-9]{24}$/i.test(id)) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  try {
    const bill = await getBill(id);
    if (!bill) return NextResponse.json({ error: "Bill not found." }, { status: 404 });
    return NextResponse.json(bill);
  } catch (err) {
    console.error("GET /api/subscription/bill failed", err);
    return NextResponse.json({ error: "Could not load the bill." }, { status: 500 });
  }
}
