import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";

// Copilot bridge: forwards a question to a local OpenClaw agent through the `openclaw agent` CLI
// (which talks to the user's own gateway). No API key lives here: OpenClaw owns its credentials.
// Local demo only: disabled unless OPENCLAW_COPILOT=1 in front-viz/.env.local.

const AGENTS = new Set(["of-chief", "of-market", "of-critic", "of-coach", "of-machines"]);
const MAX_QUESTION = 2000;

type Body = { question?: string; agent?: string; session?: string; mode?: "copilot" | "raw" };

export async function POST(req: Request) {
  if (process.env.OPENCLAW_COPILOT !== "1") {
    return Response.json({ ok: false, error: "Copilot disabled: add OPENCLAW_COPILOT=1 to front-viz/.env.local." }, { status: 503 });
  }
  const body = (await req.json().catch(() => ({}))) as Body;
  const question = String(body.question ?? "").trim().slice(0, MAX_QUESTION);
  const agent = AGENTS.has(String(body.agent)) ? String(body.agent) : "of-chief";
  const session = typeof body.session === "string" && /^[a-z0-9-]{4,64}$/i.test(body.session) ? body.session : randomUUID();
  if (!question) return Response.json({ ok: false, error: "Question vide." }, { status: 400 });

  // Keyword routes the chief to its read-only "COPILOTE." mode (see agents/workspaces/of-chief/SOUL.md).
  const message = agent === "of-chief" && body.mode !== "raw" ? `COPILOTE. ${question}` : question;
  const args = ["agent", "--agent", agent, "--json", "--session-key", `agent:${agent}:webapp-${session}`, "--timeout", "240", "-m", message];

  const started = Date.now();
  const result = await new Promise<{ ok: boolean; out: string; err: string }>((resolve) => {
    execFile(/*turbopackIgnore: true*/ process.env.OPENCLAW_BIN ?? "openclaw", args, { timeout: 260_000, maxBuffer: 8 * 1024 * 1024 }, (error, stdout, stderr) =>
      resolve({ ok: !error, out: stdout, err: stderr || (error?.message ?? "") }),
    );
  });
  if (!result.ok) {
    return Response.json({ ok: false, error: "The agent did not answer (is the OpenClaw gateway running?).", detail: result.err.slice(-400) }, { status: 502 });
  }
  try {
    const json = JSON.parse(result.out);
    const text: string = (json.result?.payloads ?? []).map((p: { text?: string }) => p.text ?? "").join("\n\n").trim() || json.result?.meta?.finalAssistantVisibleText || "";
    return Response.json({
      ok: json.status === "ok",
      agent,
      session,
      text,
      durationMs: json.result?.meta?.durationMs ?? Date.now() - started,
      model: json.result?.meta?.systemPromptReport?.model ?? null,
      runId: json.runId ?? null,
    });
  } catch {
    return Response.json({ ok: false, error: "Unreadable answer from the agent." }, { status: 502 });
  }
}
