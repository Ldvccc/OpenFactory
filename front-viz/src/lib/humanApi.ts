import { humanApi } from "./twinClient";

export type HumanResult = { ok: true; body: Record<string, unknown> } | { ok: false; error: string };

/**
 * Human-only twin route (demo, reset, clock, ack, faults…), signed with the logged-in person's name.
 * Goes through the web app's server relay: no token in the browser. See shared/API.md, section "Humain".
 */
export async function humanPost(path: string, body: Record<string, unknown> = {}): Promise<HumanResult> {
  try {
    return { ok: true, body: await humanApi(path, body) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Twin unreachable." };
  }
}
