// Signed session cookie for the BID test accounts. Web Crypto only, so the same code runs in the
// proxy (route guard) and in server components. Not a full auth system: no database, no reset flow.

import { ACCOUNTS, type Account } from "./accounts";

export const SESSION_COOKIE = "of_session";
export const SESSION_MAX_AGE_S = 7 * 24 * 60 * 60;

const enc = new TextEncoder();
const b64url = (b: ArrayBuffer | Uint8Array) => Buffer.from(b instanceof Uint8Array ? b : new Uint8Array(b)).toString("base64url");

function secret(): string | null {
  const s = process.env.AUTH_SECRET ?? "";
  return s.length >= 32 ? s : null;
}
export const authConfigured = () => secret() !== null;

async function hmac(data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret()!), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

export async function createSession(email: string): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify({ e: email, x: Date.now() + SESSION_MAX_AGE_S * 1000 })));
  return `${body}.${await hmac(body)}`;
}

/** The signed-in account, or null (missing, tampered, expired or unknown). */
export async function readSession(token: string | undefined): Promise<Account | null> {
  if (!token || !secret()) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig || (await hmac(body)) !== sig) return null;
  try {
    const { e, x } = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { e: string; x: number };
    if (typeof x !== "number" || x < Date.now()) return null;
    return ACCOUNTS.find((a) => a.email === e) ?? null;
  } catch {
    return null;
  }
}
