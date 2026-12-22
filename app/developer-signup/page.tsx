"use client";

// The developer (system provider) signs up here — once per system. The
// account only switches on after the link emailed to the developer address
// is opened, so nobody else can claim it.

import { useState } from "react";
import { AuthCard } from "@/components/AuthCard";
import { Button, Field, Spinner, inputClass } from "@/components/ui";

export default function DeveloperSignupPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/developer-signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; sentTo?: string };
      if (!res.ok) {
        setError(body.error ?? "Sign-up failed.");
        return;
      }
      setSentTo(body.sentTo ?? email);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard>
      {sentTo ? (
        <>
          <h1 className="mb-1 font-display text-xl font-semibold text-teal-950">Check your email</h1>
          <p className="text-sm text-zinc-600">
            We sent a confirmation link to <strong>{sentTo}</strong>. Open it to switch your developer account on,
            then sign in. The link expires in 24 hours.
          </p>
          <a href="/login" className="mt-5 inline-block text-sm font-medium text-teal-700 hover:underline">
            Back to sign in
          </a>
        </>
      ) : (
        <>
          <h1 className="mb-1 font-display text-xl font-semibold text-teal-950">Developer sign-up</h1>
          <p className="mb-5 text-sm text-zinc-500">
            For the system provider only. There is one developer account, and it is confirmed by an email link.
            Clinic staff get their accounts from their administrator.
          </p>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <Field label="Your name">
              <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoFocus required />
            </Field>
            <Field label="Developer email">
              <input
                className={inputClass}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </Field>
            <Field label="Choose a password (10+ characters)">
              <input
                className={inputClass}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                minLength={10}
                required
              />
            </Field>
            <Field label="Confirm password">
              <input
                className={inputClass}
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
                required
              />
            </Field>
            {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            <Button type="submit" disabled={busy} className="w-full">
              {busy && <Spinner />}
              {busy ? "Signing up…" : "Sign up"}
            </Button>
            <a href="/login" className="self-center text-xs font-medium text-teal-700 hover:underline">
              Already have an account? Sign in
            </a>
          </form>
        </>
      )}
    </AuthCard>
  );
}
