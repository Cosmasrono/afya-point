// The signed-in person's own profile.
//   GET /api/profile → { user, subscription | null }
// Everyone gets their own account details. Clinic admins (who pay) and the
// developer also get the subscription: where it stands and every payment,
// each successful one with a receipt number, and the monthly bills.

import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { getUserById } from "@/lib/server/clinic-repo";
import { systemLock } from "@/lib/server/developer";
import { mpesaConfigured } from "@/lib/server/mpesa";
import { recentPayments } from "@/lib/server/subscription";
import { ensureCurrentBill, listBills } from "@/lib/server/bills";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const isDeveloper = session.role === "developer";
    const staff = isDeveloper ? null : await getUserById(session.id);
    const branch = staff?.branchId
      ? await prisma.branch.findUnique({ where: { id: staff.branchId }, select: { name: true } })
      : null;

    const user = {
      name: session.name,
      username: session.username,
      email: isDeveloper ? session.username : (staff?.email ?? null),
      role: session.role,
      superAdmin: staff?.superAdmin ?? false,
      branch: branch?.name ?? null,
      memberSince: staff?.createdAt ?? null,
    };

    const seesSubscription = session.role === "admin" || isDeveloper;
    if (!seesSubscription) return NextResponse.json({ user, subscription: null });

    await ensureCurrentBill(true);
    const lock = await systemLock();
    const [payments, bills] = await Promise.all([recentPayments(100), listBills()]);
    return NextResponse.json({
      user,
      subscription: {
        ...lock.subscription,
        canPay: session.role === "admin",
        payConfigured: mpesaConfigured("subscription"),
        payments,
        bills,
      },
    });
  } catch (err) {
    console.error("GET /api/profile failed", err);
    return NextResponse.json({ error: "Could not load your profile." }, { status: 500 });
  }
}
