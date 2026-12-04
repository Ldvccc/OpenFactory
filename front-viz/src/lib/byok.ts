import { cookies } from "next/headers";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

// Bring-your-own-key for the copilot. Each user pastes their own Anthropic API key once; the server
// keeps it only in an encrypted, httpOnly cookie (AES-256-GCM, key derived from COPILOT_COOKIE_SECRET)
// and hands it to the agent run through its environment. Never written to disk, never logged.

export const KEY_COOKIE = "of_ak";
export const KEY_MAX_AGE_S = 12 * 60 * 60;
const KEY_SHAPE = /^sk-ant-[A-Za-z0-9_-]{20,200}$/;

const RAW_SECRET = process.env.COPILOT_COOKIE_SECRET ?? "";
const SECRET = RAW_SECRET.length >= 32 ? createHash("sha256").update(RAW_SECRET).digest() : null;
const secret = () => SECRET;

/** The current user's key from their cookie, or null. */
export const readKey = async () => unseal((await cookies()).get(KEY_COOKIE)?.value);

/** Error shape shared by the copilot routes. */
export const fail = (error: string, status: number, extra: object = {}) => Response.json({ ok: false, error, ...extra }, { status });

/** Shared by save and forget so the two never drift. `secure` follows the request, so plain-http LAN demos still keep the cookie. */
export function keyCookieOpts(req: Request) {
  const https = req.headers.get("x-forwarded-proto") === "https" || req.url.startsWith("https:");
  return { httpOnly: true, sameSite: "strict" as const, secure: https, path: "/api/copilot" };
}

/** Expires the key cookie (forget, or a key Anthropic now rejects). */
export async function dropKey(req: Request) {
  (await cookies()).set(KEY_COOKIE, "", { ...keyCookieOpts(req), maxAge: 0 });
}

export const copilotOn = () => process.env.OPENCLAW_COPILOT === "1";

export const byokEnabled = () => secret() !== null;
export const looksLikeKey = (k: string) => KEY_SHAPE.test(k);
export const keyHint = (k: string) => `sk-ant-…${k.slice(-4)}`;

export function seal(apiKey: string): string {
  const k = secret();
  if (!k) throw new Error("COPILOT_COOKIE_SECRET missing");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", k, iv);
  const body = Buffer.concat([c.update(apiKey, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), body].map((b) => b.toString("base64url")).join(".");
}

export function unseal(token: string | undefined): string | null {
  const k = secret();
  if (!k || !token) return null;
  try {
    const [iv, tag, body] = token.split(".").map((p) => Buffer.from(p, "base64url"));
    const d = createDecipheriv("aes-256-gcm", k, iv);
    d.setAuthTag(tag);
    const key = Buffer.concat([d.update(body), d.final()]).toString("utf8");
    return looksLikeKey(key) ? key : null;
  } catch {
    return null;
  }
}

/** Checks the key against Anthropic without spending tokens (model listing). */
export async function checkKey(apiKey: string): Promise<{ ok: boolean; rejected?: boolean; error?: string }> {
  try {
    const res = await fetch("https://api.anthropic.com/v1/models?limit=1", {
      headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (res.ok) return { ok: true };
    if (res.status === 401 || res.status === 403) return { ok: false, rejected: true, error: "Anthropic rejected this key." };
    return { ok: false, error: `Anthropic answered ${res.status}, try again.` };
  } catch {
    return { ok: false, error: "Could not reach Anthropic to check the key." };
  }
}
