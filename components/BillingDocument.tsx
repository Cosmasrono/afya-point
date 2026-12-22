"use client";

// The printable frame shared by subscription receipts and bills: a back link
// and print button (hidden from the printout), and the letterhead with the
// document's title and number. "Print / save PDF" uses the browser's print
// dialog, where "Save as PDF" gives a file to keep or send.

import Link from "next/link";
import { useEffect, type ReactNode } from "react";
import { ArrowLeftIcon, PrinterIcon } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { Button, EmptyState } from "@/components/ui";

export const kesExact = (n: number) =>
  `KES ${n.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function BackLink() {
  return (
    <Link href="/profile" className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-700 hover:underline">
      <ArrowLeftIcon className="size-4" />
      Back to my profile
    </Link>
  );
}

/** Loading and error states, with the way back. */
export function DocumentPlaceholder({ error, loading }: { error: string | null; loading: string }) {
  if (!error) return <p className="text-sm text-zinc-500">{loading}</p>;
  return (
    <div className="space-y-4">
      <BackLink />
      <EmptyState>{error}</EmptyState>
    </div>
  );
}

export function BillingDocument({
  title,
  number,
  stamp,
  children,
}: {
  title: string;
  number: string;
  /** e.g. PAID / UNPAID, shown under the number. */
  stamp?: { label: string; className: string };
  children: ReactNode;
}) {
  // Name the saved PDF after the document.
  useEffect(() => {
    const previous = document.title;
    document.title = `${title.charAt(0)}${title.slice(1).toLowerCase()} ${number}`;
    return () => {
      document.title = previous;
    };
  }, [title, number]);

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex items-center justify-between gap-3 print:hidden">
        <BackLink />
        <Button onClick={() => window.print()}>
          <PrinterIcon className="size-4" />
          Print / save PDF
        </Button>
      </div>

      <article className="rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <header className="flex items-start justify-between gap-6 border-b border-zinc-200 pb-6">
          <div className="flex items-center gap-3">
            <BrandLogo size="lg" />
            <div>
              <p className="font-display text-lg font-semibold text-zinc-950">Afya Point Medical Centre</p>
              <p className="text-xs text-zinc-500">Clinic management system</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-2xl font-bold tracking-tight text-teal-800">{title}</p>
            <p className="mt-1 font-mono text-sm text-zinc-700">{number}</p>
            {stamp && (
              <span className={`mt-2 inline-block rounded-md border-2 px-2 py-0.5 text-xs font-bold tracking-widest ${stamp.className}`}>
                {stamp.label}
              </span>
            )}
          </div>
        </header>
        {children}
      </article>
    </div>
  );
}

export function DocItem({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className={mono ? "mt-0.5 font-mono text-zinc-900" : "mt-0.5 text-zinc-900"}>{value}</dd>
    </div>
  );
}
