// The monthly software subscription — the rules only, no database, so both
// the system lock (lib/server/developer.ts) and the payments
// (lib/server/subscription.ts) can use them.
//
// The price is set by the developer in the console (ClinicSettings.subscriptionFee).
// Until one is set: SUBSCRIPTION_MONTHLY_FEE from .env, or KES 500.
//
// Timeline around the paid-up date:
//   more than WARN_DAYS before it  → active
//   the last WARN_DAYS before it   → due-soon: admins see a "renew" banner
//   up to GRACE_DAYS after it      → overdue: the banner turns red
//   after that                     → expired: the system locks itself for
//                                    clinic staff; admins can still sign in to pay

export const WARN_DAYS = 5;
export const GRACE_DAYS = 3;
export const MAX_MONTHS = 12;
const DAY_MS = 24 * 60 * 60 * 1000;

export const MAX_FEE = 1_000_000;

/** The monthly price: the developer's own figure if set, else the default. */
export function monthlyFee(stored?: number | null): number {
  if (typeof stored === "number" && Number.isFinite(stored) && stored >= 1) return Math.round(stored);
  const v = Number(process.env.SUBSCRIPTION_MONTHLY_FEE);
  return Number.isFinite(v) && v >= 1 ? Math.round(v) : 500;
}

export type SubscriptionStateName = "active" | "due-soon" | "overdue" | "expired";

export interface SubscriptionState {
  state: SubscriptionStateName;
  fee: number;
  paidUntil: string; // ISO
  lockAt: string; // ISO: when the system locks if still unpaid
  /** Whole days until paidUntil; negative once it has passed. */
  daysLeft: number;
}

export function subscriptionState(paidUntil: Date, fee: number, now = new Date()): SubscriptionState {
  const until = paidUntil.getTime();
  const lockAt = until + GRACE_DAYS * DAY_MS;
  const t = now.getTime();
  const state: SubscriptionStateName =
    t >= lockAt ? "expired" : t >= until ? "overdue" : t >= until - WARN_DAYS * DAY_MS ? "due-soon" : "active";
  return {
    state,
    fee,
    paidUntil: new Date(until).toISOString(),
    lockAt: new Date(lockAt).toISOString(),
    daysLeft: Math.ceil((until - t) / DAY_MS),
  };
}

/** New paid-up date after buying time. Time bought late starts from now, so
 *  a clinic that paid after its date doesn't lose the days it was unpaid. */
export function extendPaidUntil(paidUntil: Date, months: number, days: number, now = new Date()): Date {
  const base = new Date(Math.max(paidUntil.getTime(), now.getTime()));
  if (months > 0) {
    const day = base.getDate();
    base.setDate(1);
    base.setMonth(base.getMonth() + months);
    // 31 Jan + 1 month → 28/29 Feb, not 3 Mar.
    const lastDay = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
    base.setDate(Math.min(day, lastDay));
  }
  if (days > 0) base.setTime(base.getTime() + days * DAY_MS);
  return base;
}
