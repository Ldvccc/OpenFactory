"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { LogoMark } from "@/components/shell/Pixel";

const COMPANY = process.env.NEXT_PUBLIC_COMPANY_NAME ?? "BID";

/** Named login (firstname.hack@bid.com): the person then acts as the on-call operator, signed in the twin. */
export default function LoginForm() {
  const next = useSearchParams().get("next") ?? "/chat";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    }).catch(() => null);
    const json = res ? await res.json().catch(() => ({})) : { error: "Server unreachable." };
    setBusy(false);
    if (!res?.ok) return setError(json.error ?? "Login failed.");
    window.location.href = next.startsWith("/") && !next.startsWith("//") ? next : "/chat";
  };

  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-4 text-ink">
      <form onSubmit={submit} className="w-full max-w-sm border border-line bg-white p-8">
        <div className="flex items-center gap-2.5">
          <LogoMark size={28} />
          <span className="text-[17px] font-semibold tracking-tight">OpenFactory</span>
          <span className="ml-auto border border-line px-1.5 py-0.5 font-mono text-[10px] uppercase text-muted">{COMPANY}</span>
        </div>
        <h1 className="mt-6 text-[22px] font-medium tracking-tight">Sign in</h1>
        <p className="mt-1 text-[13px] text-muted">Use your work account (firstname.hack@bid.com). Your actions are recorded under your name.</p>
        <label className="mt-6 block text-[12px] font-medium text-ink-soft">
          Email
          <input
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="firstname.hack@bid.com"
            className="mt-1 w-full border border-line bg-paper px-3 py-2 text-[14px] outline-none focus:border-ink/40"
          />
        </label>
        <label className="mt-4 block text-[12px] font-medium text-ink-soft">
          Password
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full border border-line bg-paper px-3 py-2 text-[14px] outline-none focus:border-ink/40"
          />
        </label>
        {error && <p className="mt-4 border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">{error}</p>}
        <button type="submit" disabled={busy} className="mt-6 w-full bg-acid px-4 py-2.5 text-[14px] font-medium text-on-acid hover:bg-acid/85 disabled:opacity-60">
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
