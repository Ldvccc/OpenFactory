import { humanToken, TWIN_URL } from "./twinClient";

export type HumanResult = { ok: true; body: Record<string, unknown> } | { ok: false; error: string };

/**
 * Calls a human-only twin route (demo, reset, clock, tick). The human token is asked once and kept
 * for the browser session, never in code. See shared/API.md, section "Humain".
 */
export async function humanPost(path: string, body: Record<string, unknown> = {}): Promise<HumanResult> {
  const send = (token: string) =>
    fetch(`${TWIN_URL}/api/v1${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
  try {
    let token = humanToken();
    if (!token) return { ok: false, error: "Jeton humain requis." };
    let res = await send(token);
    if (res.status === 401 || res.status === 403) {
      token = humanToken(true);
      if (!token) return { ok: false, error: "Jeton humain refusé." };
      res = await send(token);
    }
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.ok === false) return { ok: false, error: json.error ?? `HTTP ${res.status}` };
    return { ok: true, body: json };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Jumeau injoignable." };
  }
}
