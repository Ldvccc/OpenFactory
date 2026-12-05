import { randomUUID } from "node:crypto";
import { runAgent } from "@/lib/openclaw";
import { rejectCrossSite } from "@/lib/sameOrigin";

// Copilot bridge (no longer called by the web app pages; kept for agents and scripts): forwards a question to a local OpenClaw agent through the
// `openclaw agent` CLI. No API key lives here: OpenClaw owns its credentials, and the web app's own secrets
// are stripped from the child process (lib/openclaw.ts). Disabled unless OPENCLAW_COPILOT=1.

const AGENTS = new Set(["of-chief", "of-market", "of-critic", "of-coach", "of-machines", "of-maintenance"]);
const MAX_QUESTION = 2000;

type Body = { question?: string; agent?: string; session?: string; mode?: "copilot" | "raw" };

export async function POST(req: Request) {
  const refused = rejectCrossSite(req);
  if (refused) return refused;
  if (process.env.OPENCLAW_COPILOT !== "1") {
    return Response.json({ ok: false, error: "Copilot disabled: add OPENCLAW_COPILOT=1 to front-viz/.env.local." }, { status: 503 });
  }
  const body = (await req.json().catch(() => ({}))) as Body;
  const question = String(body.question ?? "").trim().slice(0, MAX_QUESTION);
  const agent = AGENTS.has(String(body.agent)) ? String(body.agent) : "of-chief";
  const session = typeof body.session === "string" && /^[a-z0-9-]{4,64}$/i.test(body.session) ? body.session : randomUUID();
  if (!question) return Response.json({ ok: false, error: "Empty question." }, { status: 400 });

  // Keyword routes the chief to its read-only "COPILOTE." mode (see agents/workspaces/of-chief/SOUL.md).
  const message = agent === "of-chief" && body.mode !== "raw" ? `COPILOTE. ${question}` : question;
  const answer = await runAgent(agent, message, session);
  if (answer.error) return Response.json({ ok: false, error: answer.error }, { status: 502 });
  return Response.json({ ok: answer.ok, agent, session, text: answer.text, durationMs: answer.durationMs });
}
