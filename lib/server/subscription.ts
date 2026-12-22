// Paying for the monthly software subscription. A clinic admin pays by
// M-Pesa (into the provider's own PayHero channel — see lib/server/mpesa.ts);
// the developer can also add time by hand (cash, a free month, a grace
// extension). Each successful payment pushes ClinicSettings.subscriptionPaidUntil
// forward exactly once. The rules (fee, warning and grace days) live in
// ./subscription-rules.ts; the lock itself in ./developer.ts.

import { prisma } from "@/lib/prisma";
import { settleBills } from "@/lib/server/bills";
import { clearSystemLockCache, currentSubscriptionFee, subscriptionPaidUntil } from "@/lib/server/developer";
import { normalizePhone, stkPush, stkQuery } from "@/lib/server/mpesa";
import { extendPaidUntil, MAX_MONTHS } from "@/lib/server/subscription-rules";

const PENDING_TTL_MS = 2 * 60_000;

function newReference(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

/** Add a successful payment's time to the paid-up date — once only, however
 *  many times the callback and the admin's polling both report the success. */
export async function applyPayment(paymentId: string): Promise<void> {
  const claimed = await prisma.subscriptionPayment.updateMany({
    where: { id: paymentId, status: "success", applied: false },
    data: { applied: true },
  });
  if (claimed.count !== 1) return;

  const payment = await prisma.subscriptionPayment.findUnique({ where: { id: paymentId } });
  if (!payment) return;

  // Compare-and-set, so two payments landing together both count.
  for (let attempt = 0; attempt < 5; attempt++) {
    const current = await subscriptionPaidUntil();
    const next = extendPaidUntil(current, payment.months, payment.days);
    const updated = await prisma.clinicSettings.updateMany({
      where: { subscriptionPaidUntil: current },
      data: { subscriptionPaidUntil: next },
    });
    if (updated.count === 1) {
      await prisma.subscriptionPayment.update({ where: { id: paymentId }, data: { paidUntil: next } });
      await settleBills(paymentId, next);
      clearSystemLockCache();
      return;
    }
  }
  // Leave it claimable again rather than lose the money's time.
  await prisma.subscriptionPayment.update({ where: { id: paymentId }, data: { applied: false } });
  console.error("subscription: could not apply payment", paymentId);
}

/** Start an M-Pesa push for `months` months of subscription. */
export async function startMpesaPayment(input: {
  phone: string;
  months: number;
  by: { id: string; name: string };
}): Promise<{ id: string; amount: number } | { error: string; status: number }> {
  const phone = normalizePhone(input.phone);
  if (!phone) return { error: "Enter a valid Safaricom number, e.g. 0712 345678.", status: 400 };
  const months = Math.round(Number(input.months));
  if (!Number.isInteger(months) || months < 1 || months > MAX_MONTHS) {
    return { error: `Choose between 1 and ${MAX_MONTHS} months.`, status: 400 };
  }
  // The developer's current price, read fresh — never a figure from the browser.
  const amount = (await currentSubscriptionFee()) * months;

  const push = await stkPush({
    phone,
    amount,
    accountReference: "System subscription",
    description: `Subscription ${months} month${months === 1 ? "" : "s"}`,
    account: "subscription",
  });
  if (!push.ok || !push.checkoutRequestId) {
    return { error: push.error ?? "M-Pesa request failed.", status: 502 };
  }

  const payment = await prisma.subscriptionPayment.create({
    data: {
      method: "mpesa",
      checkoutRequestId: push.checkoutRequestId,
      phone,
      amount,
      months,
      status: "pending",
      resultDesc: [
        push.payheroReference ? `PayHero reference: ${push.payheroReference}` : null,
        push.payheroCheckoutRequestId ? `CheckoutRequestID: ${push.payheroCheckoutRequestId}` : null,
      ]
        .filter(Boolean)
        .join("; "),
      byId: input.by.id,
      byName: input.by.name,
    },
  });
  return { id: payment.id, amount };
}

export interface PaymentStatus {
  status: "pending" | "success" | "failed";
  receipt?: string;
  detail?: string;
  paidUntil?: string;
}

const TIMED_OUT = "Timed out waiting for M-Pesa confirmation.";

/** Where a push stands, asking PayHero if the callback hasn't said yet.
 *  `fromCallback`: PayHero has just reported on this push, so ask again even
 *  if we had given up waiting, and don't give up now. */
export async function checkMpesaPayment(id: string, fromCallback = false): Promise<PaymentStatus | null> {
  let p = await prisma.subscriptionPayment.findUnique({ where: { id } });
  if (!p || p.method !== "mpesa") return null;

  const recheck = p.status === "pending" || (fromCallback && p.status === "failed" && p.resultDesc === TIMED_OUT);
  if (recheck) {
    const ref = p.resultDesc?.match(/PayHero reference:\s*([^;]+)/)?.[1]?.trim() || p.checkoutRequestId || "";
    const result = await stkQuery(ref, "subscription");
    if (result.status === "success") {
      p = await prisma.subscriptionPayment.update({
        where: { id },
        data: { status: "success", receipt: result.receipt ?? undefined, resultDesc: "Payment confirmed" },
      });
    } else if (result.status === "failed") {
      p = await prisma.subscriptionPayment.update({
        where: { id },
        data: { status: "failed", resultDesc: result.detail },
      });
    } else if (!fromCallback && p.status === "pending" && Date.now() - p.createdAt.getTime() >= PENDING_TTL_MS) {
      p = await prisma.subscriptionPayment.update({
        where: { id },
        data: { status: "failed", resultDesc: TIMED_OUT },
      });
    }
  }

  if (p.status === "success" && !p.applied) {
    await applyPayment(p.id);
    p = (await prisma.subscriptionPayment.findUnique({ where: { id } })) ?? p;
  }

  return {
    status: p.status as PaymentStatus["status"],
    receipt: p.receipt ?? undefined,
    detail: p.resultDesc ?? undefined,
    paidUntil: p.paidUntil?.toISOString(),
  };
}

/** PayHero's callback, when it is about a subscription push. Returns false if
 *  the references belong to no subscription payment (a till payment, then). */
export async function settleFromCallback(input: {
  externalReference?: string;
  checkoutRequestId?: string;
}): Promise<boolean> {
  const or = [
    input.externalReference ? { checkoutRequestId: input.externalReference } : null,
    input.checkoutRequestId ? { checkoutRequestId: input.checkoutRequestId } : null,
    input.checkoutRequestId ? { resultDesc: { contains: input.checkoutRequestId } } : null,
  ].filter((x) => x !== null);
  if (or.length === 0) return false;

  const p = await prisma.subscriptionPayment.findFirst({ where: { method: "mpesa", OR: or } });
  if (!p) return false;
  // The callback URL is public, so what it claims (success or failure) is not
  // trusted: it only prompts us to ask PayHero ourselves, which records the
  // real outcome and adds the time on success. PayHero's status can lag its
  // callback by a few seconds, so ask a few times before leaving it pending.
  for (let attempt = 0; attempt < 4; attempt++) {
    const result = await checkMpesaPayment(p.id, true);
    if (!result || result.status !== "pending") break;
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  return true;
}

/** The developer adds time by hand: cash received, a free month, a few days' grace. */
export async function addManualTime(input: {
  months: number;
  days: number;
  note?: string;
}): Promise<{ paidUntil: string } | { error: string }> {
  const months = Math.max(0, Math.round(Number(input.months) || 0));
  const days = Math.max(0, Math.round(Number(input.days) || 0));
  if (months + days === 0 || months > MAX_MONTHS || days > 90) {
    return { error: "Add between 1 day and 12 months." };
  }
  const payment = await prisma.subscriptionPayment.create({
    data: {
      method: "manual",
      // Unique field: manual entries get their own reference so they never collide.
      checkoutRequestId: newReference("MANUAL"),
      amount: 0,
      months,
      days,
      status: "success",
      resultDesc: input.note?.trim().slice(0, 200) || "Added by developer support",
      byName: "Developer support",
    },
  });
  await applyPayment(payment.id);
  const after = await prisma.subscriptionPayment.findUnique({ where: { id: payment.id } });
  return { paidUntil: (after?.paidUntil ?? (await subscriptionPaidUntil())).toISOString() };
}

/** "SUB-20261221-4F2A9C": the date paid and the end of the record's id. */
export function receiptNumber(p: { id: string; createdAt: Date }): string {
  const d = p.createdAt;
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  return `SUB-${ymd}-${p.id.slice(-6).toUpperCase()}`;
}

/** "254712345678" -> "2547••••5678": enough to recognise, not to reuse. */
function maskPhone(phone: string | null): string | null {
  if (!phone) return null;
  return phone.length > 8 ? `${phone.slice(0, 4)}••••${phone.slice(-4)}` : phone;
}

/** Everything a printed receipt shows, for one successful payment. */
export async function paymentReceipt(id: string) {
  const p = await prisma.subscriptionPayment.findUnique({ where: { id } });
  if (!p || p.status !== "success") return null;

  // The period this payment bought ends at the paid-up date it produced; it
  // started that many months and days earlier.
  let periodFrom: string | null = null;
  if (p.paidUntil) {
    const from = new Date(p.paidUntil);
    from.setMonth(from.getMonth() - p.months);
    from.setDate(from.getDate() - p.days);
    periodFrom = from.toISOString();
  }
  const provider = await prisma.user.findFirst({
    where: { role: "developer", active: true },
    select: { name: true },
  });

  return {
    number: receiptNumber(p),
    method: p.method as "mpesa" | "manual",
    amount: p.amount,
    months: p.months,
    days: p.days,
    mpesaReceipt: p.receipt,
    phone: maskPhone(p.phone),
    paidBy: p.byName,
    note: p.method === "manual" ? p.resultDesc : null,
    paidAt: p.createdAt.toISOString(),
    periodFrom,
    periodTo: p.paidUntil?.toISOString() ?? null,
    provider: provider?.name ?? null,
  };
}

export type PaymentReceipt = NonNullable<Awaited<ReturnType<typeof paymentReceipt>>>;

/** Recent payments, newest first: the developer console and admins' profiles. */
export async function recentPayments(limit = 20) {
  const rows = await prisma.subscriptionPayment.findMany({ orderBy: { createdAt: "desc" }, take: limit });
  return rows.map((p) => ({
    id: p.id,
    number: p.status === "success" ? receiptNumber(p) : null,
    method: p.method,
    amount: p.amount,
    months: p.months,
    days: p.days,
    status: p.status,
    receipt: p.receipt,
    phone: p.phone,
    byName: p.byName,
    detail: p.resultDesc,
    paidUntil: p.paidUntil?.toISOString() ?? null,
    createdAt: p.createdAt.toISOString(),
  }));
}
