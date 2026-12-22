"use client";

import { useState } from "react";
import { Button, Field, Spinner, inputClass } from "@/components/ui";

const linkClass = "text-sm font-medium text-teal-700 hover:underline";

export function SignupForm({ token }: { token: string | null }) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (token && password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/superadmin-signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(token ? { token, name, password } : { email }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.ok) setDone(true);
      else setError(body.error ?? "Sign-up failed.");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <>
        <h1 className="mb-1 font-display text-xl font-semibold text-teal-950">
          {token ? "Your account is ready" : "Check your email"}
        </h1>
        <p className="mb-5 text-sm text-zinc-600">
          {token ? (
            "Sign in with your email and the password you just chose."
          ) : (
            <>
              If <strong>{email}</strong> has been approved and hasn&apos;t signed up yet, we sent it a link to finish.
              Check the spam folder too. The link expires in 24 hours.
            </>
          )}
        </p>
        <a href="/login" className={linkClass}>
          {token ? "Sign in" : "Back to sign in"}
        </a>
      </>
    );
  }

  return (
    <>
      <h1 className="mb-1 font-display text-xl font-semibold text-teal-950">
        {token ? "Choose your password" : "Superadmin sign-up"}
      </h1>
      <p className="mb-5 text-sm text-zinc-500">
        {token
          ? "Your email is confirmed. Enter your name and choose a password to finish."
          : "Only for an email already approved as a superadmin. We'll email you a link to choose your password."}
      </p>
      <form onSubmit={submit} className="flex flex-col gap-4">
        {token ? (
          <>
            <Field label="Your full name">
              <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" autoFocus required />
            </Field>
            <Field label="Choose a password (8+ characters)">
              <input
                className={inputClass}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                minLength={8}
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
          </>
        ) : (
          <Field label="Your email">
            <input
              className={inputClass}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              autoFocus
              required
            />
          </Field>
        )}
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <Button type="submit" disabled={busy} className="w-full">
          {busy && <Spinner />}
          {busy ? "Please wait…" : token ? "Create my account" : "Email me the link"}
        </Button>
        {error && token && (
          <a href="/superadmin-signup" className={`self-center ${linkClass}`}>
            Get a new link
          </a>
        )}
        <a href="/login" className="self-center text-xs font-medium text-teal-700 hover:underline">
          Already have an account? Sign in
        </a>
      </form>
    </>
  );
}
