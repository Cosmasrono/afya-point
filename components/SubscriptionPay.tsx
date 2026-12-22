"use client";

// A clinic admin renews the monthly subscription by M-Pesa: pick the months,
// enter the phone, approve the PIN prompt. The server prices it (fee × months)
// and adds the time once PayHero confirms; this form just starts the push and
// watches it.

import { useEffect, useRef, useState } from "react";
import { Button, cn, inputClass } from "./ui";

const POLL_MS = 3_000;
const GIVE_UP_MS = 150_000;

export function SubscriptionPay({
  fee,
  payConfigured,
  onPaid,
  className,
}: {
  fee: number;
  payConfigured: boolean;
  onPaid: (paidUntil: string | undefined) => void;
  className?: string;
}) {
  const [phone, setPhone] = useState("");
  const [months, setMonths] = useState(1);
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const startedAt = useRef(0);
  const onPaidRef = useRef(onPaid);
  useEffect(() => {
    onPaidRef.current = onPaid;
  }, [onPaid]);

  // Watch the push until M-Pesa answers.
  useEffect(() => {
    if (!paymentId) return;
    let cancelled = false;
    const tick = async () => {
      try {
        const res = await fetch(`/api/subscription?id=${paymentId}`, { cache: "no-store" });
        const r = (await res.json().catch(() => ({}))) as {
          status?: string;
          detail?: string;
          receipt?: string;
          paidUntil?: string;
        };
        if (cancelled) return;
        if (r.status === "success") {
          setPaymentId(null);
          setDone(
            `Paid${r.receipt ? ` · receipt ${r.receipt}` : ""}. Thank you! Subscription now runs to ${
              r.paidUntil ? formatDate(r.paidUntil) : "the new date"
            }.`,
          );
          onPaidRef.current(r.paidUntil);
          return;
        }
        if (r.status === "failed") {
          setPaymentId(null);
          setError(r.detail || "The payment didn't go through. You can try again.");
          return;
        }
      } catch {
        // network blip: keep watching
      }
      if (Date.now() - startedAt.current > GIVE_UP_MS) {
        setPaymentId(null);
        setError("No answer from M-Pesa yet. If you paid, it will show here shortly — otherwise try again.");
        return;
      }
      if (!cancelled) timer = setTimeout(tick, POLL_MS);
    };
    let timer = setTimeout(tick, POLL_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [paymentId]);

  const pay = async () => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const res = await fetch("/api/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, months }),
      });
      const r = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!res.ok || !r.id) {
        setError(r.error ?? "M-Pesa request failed.");
        return;
      }
      startedAt.current = Date.now();
      setPaymentId(r.id);
    } finally {
      setBusy(false);
    }
  };

  if (!payConfigured) {
    return (
      <p className={cn("rounded-lg bg-amber-50 p-3 text-xs text-amber-800", className)}>
        M-Pesa subscription payments aren&apos;t set up on this server yet. Please contact your system provider to renew.
      </p>
    );
  }

  const waiting = paymentId !== null;
  return (
    <div className={cn("space-y-2 text-left", className)}>
      <div className="flex gap-2">
        <label className="flex flex-1 flex-col gap-1 text-xs font-medium text-zinc-700">
          M-Pesa number
          <input
            className={inputClass}
            inputMode="tel"
            placeholder="0712 345678"
            value={phone}
            disabled={waiting}
            onChange={(e) => setPhone(e.target.value)}
          />
        </label>
        <label className="flex w-28 flex-col gap-1 text-xs font-medium text-zinc-700">
          Months
          <select
            className={inputClass}
            value={months}
            disabled={waiting}
            onChange={(e) => setMonths(Number(e.target.value))}
          >
            {[1, 2, 3, 6, 12].map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Button className="w-full" disabled={busy || waiting || !phone.trim()} onClick={() => void pay()}>
        {waiting
          ? "Check your phone and enter your M-Pesa PIN…"
          : busy
            ? "Sending prompt…"
            : `Pay KES ${(fee * months).toLocaleString("en-KE")} by M-Pesa`}
      </Button>
      {error && <p className="rounded-lg bg-red-50 p-2 text-xs text-red-700">{error}</p>}
      {done && <p className="rounded-lg bg-emerald-50 p-2 text-xs text-emerald-800">{done}</p>}
    </div>
  );
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" });
}

/** "1 month", "2 months + 7 days". */
export function periodLabel(months: number, days: number): string {
  return [
    months ? `${months} month${months === 1 ? "" : "s"}` : null,
    days ? `${days} day${days === 1 ? "" : "s"}` : null,
  ]
    .filter(Boolean)
    .join(" + ");
}
