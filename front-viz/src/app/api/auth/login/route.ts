import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { ACCOUNTS } from "@/lib/accounts";
import { SESSION_COOKIE, SESSION_MAX_AGE_S, authConfigured, createSession } from "@/lib/session";

// BID test accounts: email from lib/accounts.ts, shared password checked against BID_PASSWORD_SHA256.
export async function POST(req: Request) {
  const expected = Buffer.from((process.env.BID_PASSWORD_SHA256 ?? "").trim().toLowerCase(), "hex");
  if (!authConfigured() || expected.length !== 32) {
    return Response.json({ ok: false, error: "not_configured" }, { status: 503 });
  }
  const body = (await req.json().catch(() => ({}))) as { email?: unknown; password?: unknown };
  const email = String(body.email ?? "").trim().toLowerCase();
  const hash = createHash("sha256").update(String(body.password ?? "")).digest();
  const account = ACCOUNTS.find((a) => a.email === email);
  // Compare the hash even for an unknown email, so timing does not reveal which emails exist.
  const passwordOk = timingSafeEqual(hash, expected);
  if (!account || !passwordOk) return Response.json({ ok: false, error: "bad_credentials" }, { status: 401 });

  const https = req.headers.get("x-forwarded-proto") === "https" || req.url.startsWith("https:");
  (await cookies()).set(SESSION_COOKIE, await createSession(account.email), {
    httpOnly: true,
    sameSite: "lax",
    secure: https,
    path: "/",
    maxAge: SESSION_MAX_AGE_S,
  });
  return Response.json({ ok: true, name: account.name });
}
