"use client";

// The signed-in person's own page: their account details and, for clinic
// admins (who pay) and the developer, the software subscription — where it
// stands, a renew form, and every payment with a printable receipt.

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { FileTextIcon, ReceiptTextIcon } from "lucide-react";
import { Card, EmptyState, PageHeader, cn } from "@/components/ui";
import { SubscriptionPay, formatDate, periodLabel } from "@/components/SubscriptionPay";
import { ROLE_LABELS, type Role } from "@/lib/auth/roles";
import { WARN_DAYS } from "@/lib/server/subscription-rules";

interface Payment {
  id: string;
  number: string | null;
  method: string;
  amount: number;
  months: number;
  days: number;
  status: string;
  receipt: string | null;
  phone: string | null;
  byName: string | null;
  detail: string | null;
  paidUntil: string | null;
  createdAt: string;
}

interface Bill {
  id: string;
  number: string;
  periodFrom: string;
  periodTo: string;
  amount: number;
  dueDate: string;
  status: "unpaid" | "paid";
  overdue: boolean;
  paymentId: string | null;
  paidAt: string | null;
  createdAt: string;
}

interface Profile {
  user: {
    name: string;
    username: string;
    email: string | null;
    role: Role;
    superAdmin: boolean;
    branch: string | null;
    memberSince: string | null;
  };
  subscription: {
    state: "active" | "due-soon" | "overdue" | "expired";
    fee: number;
    paidUntil: string;
    lockAt: string;
    daysLeft: number;
    canPay: boolean;
    payConfigured: boolean;
    payments: Payment[];
    bills: Bill[];
  } | null;
}

const STATE_BADGE: Record<string, { label: string; className: string }> = {
  active: { label: "Active", className: "bg-emerald-100 text-emerald-800" },
  "due-soon": { label: "Due soon", className: "bg-amber-100 text-amber-800" },
  overdue: { label: "Overdue", className: "bg-orange-100 text-orange-800" },
  expired: { label: "Expired", className: "bg-rose-100 text-rose-800" },
};

const kes = (n: number) => `KES ${n.toLocaleString("en-KE")}`;

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/profile", { cache: "no-store" });
      const body = (await res.json().catch(() => ({}))) as Profile & { error?: string };
      if (!res.ok) {
        setError(body.error ?? "Could not load your profile.");
        return;
      }
      setError(null);
      setProfile(body);
    } catch {
      setError("Network error. Try again.");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load
    void load();
  }, [load]);

  if (error) return <EmptyState>{error}</EmptyState>;
  if (!profile) return <p className="text-sm text-zinc-500">Loading your profile…</p>;

  const { user, subscription: sub } = profile;
  return (
    <div className="space-y-6">
      <PageHeader title="My profile" subtitle="Your account and, for administrators, the system subscription." />

      <Card>
        <div className="flex flex-wrap items-center gap-4">
          <div className="grid size-14 place-items-center rounded-full bg-teal-700 text-xl font-semibold text-white">
            {user.name.trim().charAt(0).toUpperCase() || "?"}
          </div>
          <div>
            <p className="text-lg font-semibold text-zinc-950">{user.name}</p>
            <p className="text-sm text-zinc-600">
              {ROLE_LABELS[user.role]}
              {user.superAdmin && (
                <span className="ml-2 rounded-full bg-teal-100 px-2 py-0.5 text-xs font-semibold text-teal-800">
                  Superadmin
                </span>
              )}
            </p>
          </div>
        </div>
        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <Detail label="Username" value={user.username} />
          <Detail label="Email" value={user.email ?? "Not set"} />
          <Detail label="Branch" value={user.branch ?? (user.role === "admin" ? "All branches" : "Main branch")} />
          <Detail label="Member since" value={user.memberSince ? formatDate(user.memberSince) : "—"} />
        </dl>
      </Card>

      {sub && <SubscriptionSection sub={sub} onPaid={() => void load()} />}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</dt>
      <dd className="mt-1 break-words text-zinc-900">{value}</dd>
    </div>
  );
}

function SubscriptionSection({ sub, onPaid }: { sub: NonNullable<Profile["subscription"]>; onPaid: () => void }) {
  const badge = STATE_BADGE[sub.state] ?? STATE_BADGE.active;
  const paid = sub.payments.filter((p) => p.status === "success");
  const totalPaid = paid.reduce((sum, p) => sum + p.amount, 0);
  const openBill = sub.bills.find((b) => b.status === "unpaid") ?? null;

  return (
    <>
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-950">System subscription</h2>
            <p className="mt-1 text-sm text-zinc-600">
              {kes(sub.fee)} per month · paid up to <strong>{formatDate(sub.paidUntil)}</strong>
              {sub.state !== "active" && sub.state !== "expired" && (
                <> · locks on {formatDate(sub.lockAt)} if unpaid</>
              )}
            </p>
          </div>
          <span className={cn("rounded-full px-3 py-1 text-xs font-semibold", badge.className)}>{badge.label}</span>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <Stat label="Total paid" value={kes(totalPaid)} />
          <Stat label="Payments" value={String(paid.length)} />
          <Stat
            label={sub.daysLeft >= 0 ? "Days left" : "Days overdue"}
            value={String(Math.abs(sub.daysLeft))}
          />
        </div>

        {openBill && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
            <div>
              <p className="font-semibold text-amber-900">
                Bill {openBill.number}: {kes(openBill.amount)} due {formatDate(openBill.dueDate)}
              </p>
              <p className="mt-0.5 text-amber-800">
                For {formatDate(openBill.periodFrom)} – {formatDate(openBill.periodTo)}.
                {sub.canPay ? " Pay it below." : ""}
              </p>
            </div>
            <Link
              href={`/profile/bills/${openBill.id}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 ring-1 ring-amber-200 hover:bg-amber-100"
            >
              <FileTextIcon className="size-4" />
              View bill
            </Link>
          </div>
        )}

        {sub.canPay && (
          <div className="mt-5 max-w-md border-t border-zinc-100 pt-4">
            <p className="mb-2 text-sm font-medium text-zinc-800">{openBill ? "Pay this bill" : "Renew now"}</p>
            <SubscriptionPay fee={sub.fee} payConfigured={sub.payConfigured} onPaid={onPaid} />
          </div>
        )}
      </Card>

      <BillsCard bills={sub.bills} />

      <Card className="p-0">
        <div className="flex items-center justify-between px-5 pt-5">
          <h2 className="text-base font-semibold text-zinc-950">Payment history</h2>
          <p className="text-xs text-zinc-500">Open a receipt to print it or save it as PDF.</p>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-zinc-50 text-xs text-zinc-500">
              <tr>
                <th className="px-5 py-2.5 font-semibold">Date</th>
                <th className="px-3 py-2.5 font-semibold">Receipt no.</th>
                <th className="px-3 py-2.5 font-semibold">Paid by</th>
                <th className="px-3 py-2.5 font-semibold">For</th>
                <th className="px-3 py-2.5 font-semibold">Amount</th>
                <th className="px-3 py-2.5 font-semibold">Status</th>
                <th className="px-3 py-2.5 font-semibold">Paid up to</th>
                <th className="px-5 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {sub.payments.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-8 text-center text-zinc-400">
                    No payments yet.
                  </td>
                </tr>
              ) : (
                sub.payments.map((p) => (
                  <tr key={p.id} className="border-t border-zinc-100">
                    <td className="px-5 py-3 text-zinc-600">
                      {new Date(p.createdAt).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" })}
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-zinc-700">{p.number ?? "—"}</td>
                    <td className="px-3 py-3">
                      {p.method === "mpesa" ? (
                        <>
                          {p.byName ?? "M-Pesa"}
                          {p.receipt && <span className="block font-mono text-[11px] text-zinc-400">M-Pesa {p.receipt}</span>}
                        </>
                      ) : (
                        <span title={p.detail ?? undefined}>System provider</span>
                      )}
                    </td>
                    <td className="px-3 py-3">{periodLabel(p.months, p.days)}</td>
                    <td className="px-3 py-3">{p.amount ? kes(p.amount) : "—"}</td>
                    <td className="px-3 py-3">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-xs font-semibold",
                          p.status === "success"
                            ? "bg-emerald-100 text-emerald-800"
                            : p.status === "failed"
                              ? "bg-rose-100 text-rose-800"
                              : "bg-zinc-100 text-zinc-600",
                        )}
                        title={p.status === "failed" ? (p.detail ?? undefined) : undefined}
                      >
                        {p.status === "success" ? "Paid" : p.status === "failed" ? "Failed" : "Waiting"}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-zinc-600">{p.paidUntil ? formatDate(p.paidUntil) : "—"}</td>
                    <td className="px-5 py-3 text-right">
                      {p.status === "success" && (
                        <Link
                          href={`/profile/receipts/${p.id}`}
                          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-50"
                        >
                          <ReceiptTextIcon className="size-4" />
                          Receipt
                        </Link>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

function BillsCard({ bills }: { bills: Bill[] }) {
  return (
    <Card className="p-0">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-5">
        <h2 className="text-base font-semibold text-zinc-950">Monthly bills</h2>
        <p className="text-xs text-zinc-500">
          Each month&apos;s bill is generated {WARN_DAYS} days before the paid month ends.
        </p>
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-zinc-50 text-xs text-zinc-500">
            <tr>
              <th className="px-5 py-2.5 font-semibold">Bill no.</th>
              <th className="px-3 py-2.5 font-semibold">Period</th>
              <th className="px-3 py-2.5 font-semibold">Amount</th>
              <th className="px-3 py-2.5 font-semibold">Due</th>
              <th className="px-3 py-2.5 font-semibold">Status</th>
              <th className="px-5 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {bills.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-8 text-center text-zinc-400">
                  No bills yet. The next one appears {WARN_DAYS} days before the paid-up date.
                </td>
              </tr>
            ) : (
              bills.map((b) => {
                const overdue = b.overdue;
                return (
                  <tr key={b.id} className="border-t border-zinc-100">
                    <td className="px-5 py-3 font-mono text-xs text-zinc-700">{b.number}</td>
                    <td className="px-3 py-3 text-zinc-600">
                      {formatDate(b.periodFrom)} – {formatDate(b.periodTo)}
                    </td>
                    <td className="px-3 py-3">{kes(b.amount)}</td>
                    <td className="px-3 py-3 text-zinc-600">{formatDate(b.dueDate)}</td>
                    <td className="px-3 py-3">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-xs font-semibold",
                          b.status === "paid"
                            ? "bg-emerald-100 text-emerald-800"
                            : overdue
                              ? "bg-rose-100 text-rose-800"
                              : "bg-amber-100 text-amber-800",
                        )}
                      >
                        {b.status === "paid" ? "Paid" : overdue ? "Overdue" : "Unpaid"}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Link
                        href={`/profile/bills/${b.id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-50"
                      >
                        <FileTextIcon className="size-4" />
                        Bill
                      </Link>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-zinc-50 p-3">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-1 text-lg font-semibold text-zinc-950">{value}</p>
    </div>
  );
}
