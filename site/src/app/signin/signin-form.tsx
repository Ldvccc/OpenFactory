"use client";

import Link from "next/link";
import { useState } from "react";
import { GoogleG, Mail } from "@/components/icons";

// Auth is not built yet (see docs/14_SECURITY_AND_PERMISSIONS.md once written).
// The form is honest about it: pilot access is invite-only.
export function SignInForm() {
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState(false);
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  return (
    <div className="w-full max-w-[420px]">
      <button
        type="button"
        onClick={() => setNotice(true)}
        className="flex w-full items-center justify-center gap-2.5 bg-field py-3 text-[0.95rem] transition-colors hover:bg-line"
      >
        <GoogleG /> Continue with Google
      </button>

      <div className="my-5 flex items-center gap-4 text-sm text-muted">
        <span className="h-px flex-1 bg-line" /> OR <span className="h-px flex-1 bg-line" />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) setNotice(true);
        }}
        className="space-y-3"
      >
        <label className="flex items-center gap-3 border border-line px-4 py-3 focus-within:border-brand">
          <Mail className="size-4 text-muted" />
          <input
            type="email"
            name="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            autoComplete="email"
            className="flex-1 bg-transparent text-[0.95rem] outline-none placeholder:text-[#9a9aa3]"
          />
        </label>
        <button
          type="submit"
          disabled={!valid}
          className="w-full bg-brand py-3 text-[0.95rem] text-white transition-colors hover:bg-brand-deep disabled:bg-brand-soft"
        >
          Continue with email
        </button>
      </form>

      {notice ? (
        <p role="status" className="mt-6 border-l-2 border-brand bg-field px-4 py-3 text-sm text-ink">
          OpenFactory is invite-only during the pilot.{" "}
          <Link href="/contact" className="text-brand underline underline-offset-4">
            Request access
          </Link>{" "}
          and we&apos;ll set up your plant.
        </p>
      ) : (
        <p className="mt-8 text-center text-sm text-muted">
          Part of a pilot team? Ask your administrator for an invite link.
        </p>
      )}
    </div>
  );
}
