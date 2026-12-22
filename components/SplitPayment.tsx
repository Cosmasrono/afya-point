"use client";

// Split payment, shared by every till: the customer pays part by M-Pesa
// and/or card, and the rest in cash. For example, a KSh 700 bill paid as
// KSh 200 M-Pesa + KSh 500 cash. The cashier types the M-Pesa and card amounts;
// cash is whatever is left. Each part is booked as its own payment, so
// takings by method (reports, till close, reconciliation) stay exact.

import { useState } from "react";
import { Button, Field, inputClass } from "@/components/ui";
import { StkBanner, type StkRequest, useStkPush } from "@/components/MpesaPrompt";
import type { PaymentPart } from "@/lib/types";

const money = (n: number) =>
  `KSh ${n.toLocaleString("en-KE", { maximumFractionDigits: 2 })}`;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Cash handed over against the cash part, for the receipt. */
export interface SplitCash {
  received: number;
  change: number;
}

export function SplitPayment({
  total,
  stkEnabled,
  defaultPhone = "",
  stkBase,
  busy,
  blocked,
  onPay,
}: {
  total: number;
  stkEnabled: boolean;
  defaultPhone?: string;
  /** What this till would push for the whole bill. Only the M-Pesa part is
   *  sent; the server still prices the bill to check the part fits inside it. */
  stkBase: Omit<StkRequest, "phone" | "splitAmount">;
  busy: boolean;
  /** Set when the till isn't ready yet, e.g. an empty cart. Shown on the button. */
  blocked?: string | null;
  /** Book the payment. Returns an error message, or null once it is recorded. */
  onPay: (
    parts: PaymentPart[],
    cash: SplitCash | undefined,
    shownMpesaRef?: string,
  ) => Promise<string | null>;
}) {
  const [mpesa, setMpesa] = useState("");
  const [card, setCard] = useState("");
  const [cashReceived, setCashReceived] = useState("");
  const [mpesaCode, setMpesaCode] = useState("");
  const [cardRef, setCardRef] = useState("");
  const [phone, setPhone] = useState(defaultPhone);
  const [error, setError] = useState<string | null>(null);

  const num = (v: string) => (v.trim() === "" ? 0 : Number(v));
  const m = num(mpesa);
  const c = num(card);
  const cash = round2(total - (Number.isFinite(m) ? m : 0) - (Number.isFinite(c) ? c : 0));
  const received = Number(cashReceived);
  const change = cash > 0 && Number.isFinite(received) ? round2(received - cash) : 0;

  const parts = (mpesaRef?: string): PaymentPart[] => {
    const list: PaymentPart[] = [];
    if (m > 0) list.push({ method: "mpesa", amount: round2(m), reference: mpesaRef ?? mpesaCode.trim() });
    if (c > 0) list.push({ method: "card", amount: round2(c), reference: cardRef.trim() });
    if (cash > 0) list.push({ method: "cash", amount: cash });
    return list;
  };

  const stkFlow = stkEnabled && m > 0;

  // The first thing still missing, shown on the button.
  const problem =
    blocked ||
    (!Number.isFinite(m) || !Number.isFinite(c) || m < 0 || c < 0
      ? "Enter valid amounts"
      : cash < 0
        ? "M-Pesa and card add up to more than the bill"
        : parts().length < 2
          ? "Enter the M-Pesa or card part — the rest is cash"
          : stkFlow && !Number.isInteger(m)
            ? "M-Pesa part must be whole shillings"
            : c > 0 && !cardRef.trim()
              ? "Enter the card reference"
              : m > 0 && !stkEnabled && !mpesaCode.trim()
                ? "Enter the M-Pesa code"
                : m > 0 && stkEnabled && !phone.trim()
                  ? "Enter the customer's phone number"
                  : cash > 0 && (cashReceived.trim() === "" || !Number.isFinite(received))
                    ? "Enter cash received"
                    : cash > 0 && received < cash
                      ? "Cash received is not enough"
                      : null);

  const cashInfo = cash > 0 ? { received, change } : undefined;

  const pay = async (mpesaRef?: string, shownRef?: string) => {
    setError(null);
    const err = await onPay(parts(mpesaRef), cashInfo, shownRef);
    if (err) setError(err);
  };

  const {
    stk,
    busy: stkBusy,
    error: stkError,
    request,
    reset: resetStk,
  } = useStkPush((checkoutRequestId, receipt) => void pay(checkoutRequestId, receipt));

  // Once a push is out, the amounts it was sent for must not change.
  const locked = stk?.status === "pending" || stk?.status === "success";
  const shownError = error ?? stkError;

  return (
    <div className="mt-3 rounded-xl border border-zinc-200 bg-zinc-50/60 p-3">
      <p className="text-xs text-zinc-600">
        Enter what the customer pays by M-Pesa and/or card. The rest is taken in cash.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label="M-Pesa amount (KSh)">
          <input
            className={inputClass}
            type="number"
            min={0}
            step={stkEnabled ? 1 : 0.01}
            inputMode="decimal"
            placeholder="e.g. 200"
            value={mpesa}
            disabled={locked}
            onChange={(e) => setMpesa(e.target.value)}
          />
        </Field>
        <Field label="Card amount (KSh)">
          <input
            className={inputClass}
            type="number"
            min={0}
            step="0.01"
            inputMode="decimal"
            placeholder="0"
            value={card}
            disabled={locked}
            onChange={(e) => setCard(e.target.value)}
          />
        </Field>
        {m > 0 &&
          (stkEnabled ? (
            <Field label="Customer phone (Safaricom)">
              <input
                className={inputClass}
                placeholder="e.g. 0712 345678"
                value={phone}
                disabled={locked}
                onChange={(e) => setPhone(e.target.value)}
              />
            </Field>
          ) : (
            <Field label="M-Pesa code">
              <input
                className={inputClass}
                placeholder="e.g. SGH4X2K9QT"
                value={mpesaCode}
                onChange={(e) => setMpesaCode(e.target.value)}
              />
            </Field>
          ))}
        {c > 0 && (
          <Field label="Card reference">
            <input
              className={inputClass}
              value={cardRef}
              disabled={locked}
              onChange={(e) => setCardRef(e.target.value)}
            />
          </Field>
        )}
        {cash > 0 && (
          <Field label={`Cash received (part due ${money(cash)})`}>
            <input
              className={inputClass}
              type="number"
              min={0}
              step="0.01"
              inputMode="decimal"
              placeholder={`At least ${cash.toLocaleString("en-KE")}`}
              value={cashReceived}
              disabled={locked}
              onChange={(e) => setCashReceived(e.target.value)}
            />
          </Field>
        )}
      </div>

      <ul className="mt-3 flex flex-col gap-1 rounded-lg bg-white p-3 text-sm">
        {m > 0 && Number.isFinite(m) && (
          <li className="flex justify-between">
            <span>M-Pesa</span>
            <span className="tabular-nums">{money(m)}</span>
          </li>
        )}
        {c > 0 && Number.isFinite(c) && (
          <li className="flex justify-between">
            <span>Card</span>
            <span className="tabular-nums">{money(c)}</span>
          </li>
        )}
        <li className={`flex justify-between ${cash < 0 ? "text-red-700" : ""}`}>
          <span>Cash</span>
          <span className="tabular-nums">{money(Math.max(0, cash))}</span>
        </li>
        <li className="mt-1 flex justify-between border-t border-zinc-200 pt-2 font-semibold">
          <span>Total</span>
          <span className="tabular-nums">{money(total)}</span>
        </li>
        {cash > 0 && cashReceived.trim() !== "" && received >= cash && (
          <li className="flex justify-between text-teal-800">
            <span>Change to return</span>
            <strong className="tabular-nums">{money(change)}</strong>
          </li>
        )}
      </ul>

      {shownError && (
        <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{shownError}</p>
      )}

      {stkFlow && stk && (
        <StkBanner
          stk={stk}
          phone={phone}
          onReset={resetStk}
          success={
            error ? (
              <>
                the payment was not recorded.{" "}
                <button
                  className="underline"
                  disabled={busy}
                  onClick={() => void pay(stk.id, stk.receipt ?? stk.id)}
                >
                  Retry recording it
                </button>
              </>
            ) : (
              "recording the split payment…"
            )
          }
        />
      )}

      {stkFlow ? (
        <Button
          className="mt-3 w-full"
          disabled={!!problem || busy || stkBusy || locked}
          onClick={() =>
            void request({ ...stkBase, phone, splitAmount: Math.round(m) })
          }
        >
          {problem ??
            (stk?.status === "pending"
              ? "Waiting for M-Pesa…"
              : `Request ${money(Math.round(m))} via M-Pesa${cash > 0 ? ` · then ${money(cash)} cash` : ""}`)}
        </Button>
      ) : (
        <Button
          className="mt-3 w-full"
          disabled={!!problem || busy}
          onClick={() => void pay()}
        >
          {busy ? "Recording…" : (problem ?? `Take ${money(total)} (split)`)}
        </Button>
      )}
      {stkFlow && cash > 0 && !problem && !locked && (
        <p className="mt-2 text-xs text-zinc-500">
          Collect the {money(cash)} cash first. The payment is recorded once M-Pesa confirms.
        </p>
      )}
    </div>
  );
}
