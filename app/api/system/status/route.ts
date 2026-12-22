// Is the system locked — by developer support, or because the monthly
// subscription ran out? Polled by every signed-in screen so staff who were
// already working see the lock notice promptly, and admins see when the
// subscription needs renewing.
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { lockMessageFor, systemLock } from "@/lib/server/developer";
import { mpesaConfigured } from "@/lib/server/mpesa";
import { ensureCurrentBill } from "@/lib/server/bills";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  // Every screen polls this, so it is where a due bill gets noticed (throttled).
  await ensureCurrentBill().catch((err) => console.error("bill generation failed", err));
  const lock = await systemLock();
  const canPay = session.role === "admin";
  return NextResponse.json({
    locked: lock.locked,
    reason: lock.reason,
    message: lock.locked ? lockMessageFor(lock) : null,
    // The developer account keeps working while it's locked. A subscription
    // lock covers admins' screens too, but theirs carries the pay form.
    appliesToMe: lock.locked && session.role !== "developer",
    // Only admins (who pay) and the developer see the subscription itself.
    subscription:
      canPay || session.role === "developer"
        ? { ...lock.subscription, canPay, payConfigured: mpesaConfigured("subscription") }
        : null,
  });
}
