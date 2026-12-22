"use client";

// When the system is locked, every clinic account's screen is covered by the
// lock notice (their API calls are refused too). Two things lock it: the
// developer's switch, and the monthly subscription running out. For the
// subscription lock, admins get the M-Pesa pay form on the notice; before it
// gets that far they see a "renew" reminder. The developer account always
// sees a thin "view only" strip instead — and a reminder when it is locked.

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useSession } from "./SessionProvider";
import { SubscriptionPay, formatDate } from "./SubscriptionPay";

interface Subscription {
  state: "active" | "due-soon" | "overdue" | "expired";
  fee: number;
  paidUntil: string;
  lockAt: string;
  daysLeft: number;
  canPay: boolean;
  payConfigured: boolean;
}

interface Status {
  locked: boolean;
  reason: "manual" | "subscription" | null;
  message: string | null;
  appliesToMe: boolean;
  subscription: Subscription | null;
}

const POLL_MS = 60_000;

export function SystemLockGate() {
  const session = useSession();
  const pathname = usePathname();
  const [status, setStatus] = useState<Status | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const check = useCallback(
    () =>
      fetch("/api/system/status", { cache: "no-store" })
        .then((r) => (r.ok ? (r.json() as Promise<Status>) : null))
        .then((s) => s && setStatus(s))
        .catch(() => {}),
    [],
  );

  useEffect(() => {
    if (!session) return;
    void check();
    const t = setInterval(check, POLL_MS);
    return () => clearInterval(t);
  }, [session, check]);

  /** After a renewal: refresh the status, and reload if the system had been
   *  locked so every screen fetches its data again. */
  const paid = useCallback(() => {
    const wasLocked = status?.locked;
    void check().then(() => {
      if (wasLocked) setTimeout(() => window.location.reload(), 1500);
    });
  }, [check, status?.locked]);

  if (!session || pathname === "/" || pathname === "/login") return null;

  if (session.role === "developer") {
    return (
      <div
        className={
          "fixed inset-x-0 top-0 z-90 px-4 py-1 text-center text-[11px] font-semibold print:hidden " +
          (status?.locked ? "bg-amber-500 text-amber-950" : "bg-sky-700 text-white")
        }
      >
        Developer access · view only — clinic data can&apos;t be changed from this account
        {status?.locked &&
          (status.reason === "subscription"
            ? " · SYSTEM LOCKED — subscription unpaid (see the Developer console)"
            : " · SYSTEM LOCKED for all clinic staff (unlock in the Developer console)")}
      </div>
    );
  }

  const sub = status?.subscription;

  // Locked: cover the screen.
  if (status?.locked && status.appliesToMe) {
    const adminCanPay = status.reason === "subscription" && sub?.canPay;
    return (
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="system-locked-title"
        className="fixed inset-0 z-100 grid place-items-center bg-teal-950/85 p-6 backdrop-blur-sm"
      >
        <div className="max-w-md rounded-2xl bg-white p-6 text-center shadow-2xl">
          <p className="text-4xl" aria-hidden>
            🔒
          </p>
          <h2 id="system-locked-title" className="mt-2 font-display text-xl font-semibold text-teal-950">
            {status.reason === "subscription" ? "Subscription expired" : "System unavailable"}
          </h2>
          <p className="mt-2 text-sm text-zinc-600">{status.message}</p>
          {adminCanPay && sub && (
            <SubscriptionPay className="mt-4" fee={sub.fee} payConfigured={sub.payConfigured} onPaid={paid} />
          )}
          <button
            onClick={async () => {
              await fetch("/api/auth/logout", { method: "POST" });
              window.location.href = "/login";
            }}
            className={
              adminCanPay
                ? "mt-4 text-xs font-semibold text-zinc-500 hover:text-zinc-800"
                : "mt-5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            }
          >
            Sign out
          </button>
        </div>
      </div>
    );
  }

  // Not locked yet: remind admins when renewal is near or overdue.
  if (!sub?.canPay || (sub.state !== "due-soon" && sub.state !== "overdue")) return null;
  const overdue = sub.state === "overdue";
  if (dismissed && !overdue && !payOpen) return null;

  return (
    <>
      <div
        role="status"
        className={
          "fixed bottom-4 right-4 z-80 max-w-sm rounded-2xl border p-4 text-sm shadow-xl print:hidden " +
          (overdue ? "border-rose-300 bg-rose-50 text-rose-900" : "border-amber-300 bg-amber-50 text-amber-950")
        }
      >
        <p className="font-semibold">{overdue ? "Subscription overdue" : "Subscription renewal due"}</p>
        <p className="mt-1 text-xs">
          {overdue
            ? `It ran out on ${formatDate(sub.paidUntil)}. The system locks for all staff on ${formatDate(sub.lockAt)} unless it's renewed.`
            : `KES ${sub.fee.toLocaleString("en-KE")} a month, due ${formatDate(sub.paidUntil)} (${sub.daysLeft} day${sub.daysLeft === 1 ? "" : "s"} left).`}
        </p>
        <div className="mt-3 flex gap-2">
          <button
            onClick={() => setPayOpen(true)}
            className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
          >
            Pay now
          </button>
          {!overdue && (
            <button
              onClick={() => setDismissed(true)}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
            >
              Later
            </button>
          )}
        </div>
      </div>

      {payOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="subscription-pay-title"
          className="fixed inset-0 z-100 grid place-items-center bg-teal-950/60 p-6"
          onClick={(e) => e.target === e.currentTarget && setPayOpen(false)}
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <h2 id="subscription-pay-title" className="font-display text-lg font-semibold text-teal-950">
              Renew subscription
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              KES {sub.fee.toLocaleString("en-KE")} per month. Paid up to {formatDate(sub.paidUntil)}; months you pay
              for are added after that date{overdue ? " (from today, as it has passed)" : ""}.
            </p>
            <SubscriptionPay
              className="mt-4"
              fee={sub.fee}
              payConfigured={sub.payConfigured}
              onPaid={() => {
                paid();
                setTimeout(() => setPayOpen(false), 2500);
              }}
            />
            <button
              onClick={() => setPayOpen(false)}
              className="mt-3 w-full text-xs font-semibold text-zinc-500 hover:text-zinc-800"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
}
