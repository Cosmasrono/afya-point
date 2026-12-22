// Monthly subscription bills. Near the end of each paid month — WARN_DAYS
// before the paid-up date — the system generates the bill for the next month:
// one month at the developer's current price, due on the paid-up date. A
// payment that carries the subscription past a bill's period marks it paid.
//
// There is no scheduler: whoever looks first (any signed-in screen's status
// check, a profile, the developer console) generates it. A compare-and-set on
// ClinicSettings.billedThrough makes sure only one of them does.

import { prisma } from "@/lib/prisma";
import { currentSubscriptionFee, subscriptionPaidUntil } from "@/lib/server/developer";
import { extendPaidUntil, WARN_DAYS } from "@/lib/server/subscription-rules";

const DAY_MS = 24 * 60 * 60 * 1000;
// The status check runs on every screen; looking for a due bill once every
// few minutes per server is plenty.
const CHECK_EVERY_MS = 5 * 60_000;
let lastCheck = 0;

/** Is the month ending on `paidUntil` close enough to its end to bill the next? */
export function billIsDue(paidUntil: Date, now = new Date()): boolean {
  return now.getTime() >= paidUntil.getTime() - WARN_DAYS * DAY_MS;
}

/** The month a bill for a subscription paid up to `paidUntil` covers. */
export function nextBillPeriod(paidUntil: Date): { from: Date; to: Date } {
  return { from: new Date(paidUntil), to: extendPaidUntil(paidUntil, 1, 0, paidUntil) };
}

/** "INV-20270121-9C3D": the date it falls due and the end of its id. */
export function billNumber(b: { id: string; periodFrom: Date }): string {
  const d = b.periodFrom;
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  return `INV-${ymd}-${b.id.slice(-4).toUpperCase()}`;
}

/** Generate next month's bill if it is due and not generated yet. `force`
 *  skips the few-minutes throttle (profile and console views). */
export async function ensureCurrentBill(force = false): Promise<void> {
  if (!force && Date.now() - lastCheck < CHECK_EVERY_MS) return;
  lastCheck = Date.now();

  const paidUntil = await subscriptionPaidUntil();
  if (!billIsDue(paidUntil)) return;

  // A bill still open (e.g. the developer gave a few days' grace, which moved
  // the date without paying the month) stays the bill: no second one.
  const open = await prisma.subscriptionBill.findFirst({ where: { status: "unpaid" }, select: { id: true } });
  if (open) return;

  const { from, to } = nextBillPeriod(paidUntil);
  const claimed = await prisma.clinicSettings.updateMany({
    where: { OR: [{ billedThrough: { isSet: false } }, { billedThrough: null }, { billedThrough: { lt: from } }] },
    data: { billedThrough: from },
  });
  if (claimed.count !== 1) return; // already billed, or another request just did

  await prisma.subscriptionBill.create({
    data: {
      periodFrom: from,
      periodTo: to,
      amount: await currentSubscriptionFee(),
      dueDate: from,
      status: "unpaid",
    },
  });
}

/** After a payment moved the paid-up date to `paidUntil`: every open bill
 *  whose month is now covered is paid by it. */
export async function settleBills(paymentId: string, paidUntil: Date): Promise<void> {
  await prisma.subscriptionBill.updateMany({
    where: { status: "unpaid", periodTo: { lte: paidUntil } },
    data: { status: "paid", paymentId, paidAt: new Date() },
  });
}

function mapBill(b: {
  id: string;
  periodFrom: Date;
  periodTo: Date;
  amount: number;
  dueDate: Date;
  status: string;
  paymentId: string | null;
  paidAt: Date | null;
  createdAt: Date;
}) {
  return {
    id: b.id,
    number: billNumber(b),
    periodFrom: b.periodFrom.toISOString(),
    periodTo: b.periodTo.toISOString(),
    amount: b.amount,
    dueDate: b.dueDate.toISOString(),
    status: b.status as "unpaid" | "paid",
    /** Unpaid and past its due date. */
    overdue: b.status === "unpaid" && b.dueDate.getTime() < Date.now(),
    paymentId: b.paymentId,
    paidAt: b.paidAt?.toISOString() ?? null,
    createdAt: b.createdAt.toISOString(),
  };
}

export type Bill = ReturnType<typeof mapBill>;

/** Bills, newest first. */
export async function listBills(limit = 24): Promise<Bill[]> {
  const rows = await prisma.subscriptionBill.findMany({ orderBy: { createdAt: "desc" }, take: limit });
  return rows.map(mapBill);
}

/** One bill, for its printable page. */
export async function getBill(id: string): Promise<Bill | null> {
  const b = await prisma.subscriptionBill.findUnique({ where: { id } });
  return b ? mapBill(b) : null;
}
