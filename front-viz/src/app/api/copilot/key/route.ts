import { cookies } from "next/headers";
import { KEY_COOKIE, KEY_MAX_AGE_S, byokEnabled, checkKey, copilotOn, dropKey, fail, keyCookieOpts, keyHint, looksLikeKey, readKey, seal } from "@/lib/byok";

// The user's own Anthropic key for the copilot: status (GET), save after a check (POST), forget (DELETE).
// The key never comes back to the browser, only a 4-character hint. Off unless the copilot is on.

const OFF = "Copilot disabled: add OPENCLAW_COPILOT=1 to front-viz/.env.local.";

export async function GET() {
  if (!copilotOn()) return fail(OFF, 503);
  const key = await readKey();
  return Response.json({ enabled: byokEnabled(), hint: key ? keyHint(key) : null });
}

export async function POST(req: Request) {
  if (!copilotOn()) return fail(OFF, 503);
  if (!byokEnabled()) return fail("Personal keys are off: set COPILOT_COOKIE_SECRET (32+ characters) in front-viz/.env.local.", 503);
  const body = (await req.json().catch(() => ({}))) as { key?: unknown };
  const key = String(body.key ?? "").trim();
  if (!looksLikeKey(key)) return fail("This does not look like an Anthropic API key (sk-ant-…).", 400);
  const check = await checkKey(key);
  if (!check.ok) return fail(check.error ?? "Invalid key.", 400);
  (await cookies()).set(KEY_COOKIE, seal(key), { ...keyCookieOpts(req), maxAge: KEY_MAX_AGE_S });
  return Response.json({ ok: true, hint: keyHint(key) });
}

export async function DELETE(req: Request) {
  if (!copilotOn()) return fail(OFF, 503);
  await dropKey(req);
  return Response.json({ ok: true });
}
