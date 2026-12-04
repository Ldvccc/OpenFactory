// Server only. Runs an OpenClaw agent through the `openclaw agent` CLI (the user's own gateway).
// The child process never receives the web app's secrets (human token, session secret, accounts, Exa key).
import { execFile } from "node:child_process";

const SECRET_ENV = /^(TWIN_HUMAN_TOKEN|AUTH_SECRET|OF_ACCOUNTS|EXA_API_KEY)/;

export type AgentAnswer = { ok: boolean; text: string; durationMs: number; error?: string };

export async function runAgent(agentId: string, message: string, session: string): Promise<AgentAnswer> {
  const args = ["agent", "--agent", agentId, "--json", "--session-key", `agent:${agentId}:webapp-${session}`, "--timeout", "240", "-m", message];
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !SECRET_ENV.test(k))) as NodeJS.ProcessEnv;
  const started = Date.now();
  const result = await new Promise<{ ok: boolean; out: string; err: string }>((resolve) => {
    execFile(/*turbopackIgnore: true*/ process.env.OPENCLAW_BIN ?? "openclaw", args, { timeout: 260_000, maxBuffer: 8 * 1024 * 1024, env }, (error, stdout, stderr) =>
      resolve({ ok: !error, out: stdout, err: stderr || (error?.message ?? "") }),
    );
  });
  if (!result.ok) return { ok: false, text: "", durationMs: Date.now() - started, error: "The agent did not answer (is the OpenClaw gateway running?)." };
  try {
    const json = JSON.parse(result.out);
    const text: string =
      (json.result?.payloads ?? []).map((p: { text?: string }) => p.text ?? "").join("\n\n").trim() || json.result?.meta?.finalAssistantVisibleText || "";
    return { ok: json.status === "ok", text, durationMs: json.result?.meta?.durationMs ?? Date.now() - started };
  } catch {
    return { ok: false, text: "", durationMs: Date.now() - started, error: "Unreadable answer from the agent." };
  }
}
