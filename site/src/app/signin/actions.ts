"use server";

import { createHash, timingSafeEqual } from "node:crypto";
import { redirect } from "next/navigation";

// error is a code, translated by the form: "not_configured" | "bad_credentials".
export type SignInState = { error: "not_configured" | "bad_credentials" | null };

// Demo sign-in for the hackathon: one account, read from site/.env.local (never committed).
// DEMO_LOGIN_EMAIL and DEMO_LOGIN_PASSWORD_SHA256 (hex sha256 of the password). Not real auth.
export async function signIn(_prev: SignInState, form: FormData): Promise<SignInState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const expectedEmail = (process.env.DEMO_LOGIN_EMAIL ?? "").trim().toLowerCase();
  const expectedHash = (process.env.DEMO_LOGIN_PASSWORD_SHA256 ?? "").trim().toLowerCase();

  if (!expectedEmail || !expectedHash) {
    return { error: "not_configured" };
  }
  const hash = createHash("sha256").update(password).digest();
  const expected = Buffer.from(expectedHash, "hex");
  const ok = email === expectedEmail && expected.length === hash.length && timingSafeEqual(hash, expected);
  if (!ok) return { error: "bad_credentials" };

  const appUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  redirect(`${appUrl}/supervision`);
}
