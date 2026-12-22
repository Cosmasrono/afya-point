// The developer (software vendor) account. There is exactly one: it signs
// itself up and confirms by email (see lib/server/accounts.ts), clinic admins
// can't see, create, edit or delete it, and no staff account can be given its
// role, email or username (lib/auth/developer-identity.ts).
//
// It can view every page and branch but changes no clinic data. The only
// switches it may flip: lock/unlock the whole system, open/close branches,
// switch staff accounts on or off, set the subscription price, and add
// subscription time by hand.

import { prisma } from "@/lib/prisma";
import { MAX_FEE, monthlyFee, subscriptionState, type SubscriptionState } from "@/lib/server/subscription-rules";

export { DEVELOPER_ID, developerEmail, isDeveloperIdentity } from "@/lib/auth/developer-identity";

// --- the system lock ------------------------------------------------------------
//
// Two things lock the system: the developer's own switch ("manual"), and the
// monthly subscription running out past its grace days ("subscription"). A
// subscription lock still lets clinic admins sign in, so they can pay.

export interface SystemLock {
  locked: boolean;
  reason: "manual" | "subscription" | null;
  message: string | null; // the developer's own message (manual lock)
  subscription: SubscriptionState;
}

// Checked on every API request, so cached briefly; the developer's own switch
// and a subscription payment clear the cache so the change is immediate on
// this server. The subscription state is worked out fresh on every read.
let cached: {
  value: { manual: boolean; message: string | null; paidUntil: Date; fee: number };
  at: number;
} | null = null;
const CACHE_MS = 15_000;

export function clearSystemLockCache() {
  cached = null;
}

/** The subscription's paid-up date. A clinic that has never had one (a new
 *  install, or one from before subscriptions) starts as due today. */
export async function subscriptionPaidUntil(): Promise<Date> {
  const s = await prisma.clinicSettings.findFirst({ select: { id: true, subscriptionPaidUntil: true } });
  if (s?.subscriptionPaidUntil) return s.subscriptionPaidUntil;
  const now = new Date();
  if (s) await prisma.clinicSettings.update({ where: { id: s.id }, data: { subscriptionPaidUntil: now } });
  else await prisma.clinicSettings.create({ data: { subscriptionPaidUntil: now } });
  return now;
}

export async function systemLock(): Promise<SystemLock> {
  if (!cached || Date.now() - cached.at >= CACHE_MS) {
    const s = await prisma.clinicSettings.findFirst({
      select: { systemLocked: true, lockMessage: true, subscriptionPaidUntil: true, subscriptionFee: true },
    });
    const paidUntil = s?.subscriptionPaidUntil ?? (await subscriptionPaidUntil());
    cached = {
      value: {
        manual: s?.systemLocked === true,
        message: s?.lockMessage ?? null,
        paidUntil,
        fee: monthlyFee(s?.subscriptionFee),
      },
      at: Date.now(),
    };
  }
  const { manual, message, paidUntil, fee } = cached.value;
  const subscription = subscriptionState(paidUntil, fee);
  const reason = manual ? "manual" : subscription.state === "expired" ? "subscription" : null;
  return { locked: reason !== null, reason, message, subscription };
}

/** The monthly price right now, read fresh (not cached) — what a payment
 *  is charged at. */
export async function currentSubscriptionFee(): Promise<number> {
  const s = await prisma.clinicSettings.findFirst({ select: { subscriptionFee: true } });
  return monthlyFee(s?.subscriptionFee);
}

/** The developer sets the monthly price. Payments already started keep the
 *  price they were started at; every new one uses this. */
export async function setSubscriptionFee(fee: number): Promise<{ fee: number } | { error: string }> {
  const value = Number(fee);
  if (!Number.isInteger(value) || value < 1 || value > MAX_FEE) {
    return { error: `Enter a whole number of shillings between 1 and ${MAX_FEE.toLocaleString("en-KE")}.` };
  }
  const existing = await prisma.clinicSettings.findFirst({ select: { id: true } });
  if (existing) await prisma.clinicSettings.update({ where: { id: existing.id }, data: { subscriptionFee: value } });
  else await prisma.clinicSettings.create({ data: { subscriptionFee: value } });
  cached = null;
  return { fee: value };
}

/** Whether this lock keeps this role out. A subscription lock lets admins in
 *  (they are the ones who can pay); the developer is never locked out. */
export function lockAppliesTo(lock: SystemLock, role: string): boolean {
  if (!lock.locked || role === "developer") return false;
  return !(lock.reason === "subscription" && role === "admin");
}

/** Lock or unlock the system for every clinic account. */
export async function setSystemLock(locked: boolean, message: string | null) {
  const existing = await prisma.clinicSettings.findFirst();
  const data = { systemLocked: locked, lockMessage: message?.trim().slice(0, 300) || null };
  if (existing) await prisma.clinicSettings.update({ where: { id: existing.id }, data });
  else await prisma.clinicSettings.create({ data });
  cached = null;
}

/** The message clinic staff see while the system is locked. */
export function lockMessageFor(lock: SystemLock): string {
  if (lock.reason === "subscription") {
    return `This system's monthly subscription (KES ${lock.subscription.fee.toLocaleString("en-KE")}) has run out. A clinic administrator can sign in and renew it by M-Pesa to restore access.`;
  }
  return lock.message?.trim() || "The system is temporarily unavailable. Please contact your system provider.";
}
