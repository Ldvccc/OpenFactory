import { randomUUID } from "node:crypto";
import { CREW } from "@/lib/agentRoster";
import { exaConfigured, exaSearch, type Source } from "@/lib/exa";
import { recordActivity } from "@/lib/health";
import { runAgent } from "@/lib/openclaw";
import { rejectCrossSite } from "@/lib/sameOrigin";

// Chat: optional web search (Exa, server side) then the chosen OpenClaw agent answers, citing the sources.
// Read-only: the agent cannot approve anything; human actions go through the console and the twin.
const MAX_QUESTION = 2000;

type Body = { question?: string; agent?: string; web?: boolean; searchOnly?: boolean; session?: string };

export async function POST(req: Request) {
  const refused = rejectCrossSite(req);
  if (refused) return refused;
  const body = (await req.json().catch(() => ({}))) as Body;
  const question = String(body.question ?? "").trim().slice(0, MAX_QUESTION);
  if (!question) return Response.json({ ok: false, error: "Empty question." }, { status: 400 });
  const agent = CREW.find((a) => a.code === body.agent) ?? CREW[0];
  const session = typeof body.session === "string" && /^[a-z0-9-]{4,64}$/i.test(body.session) ? body.session : randomUUID();

  let sources: Source[] = [];
  let searchError: string | null = null;
  if (body.web || body.searchOnly) {
    try {
      sources = await exaSearch(question);
    } catch (e) {
      searchError = e instanceof Error ? e.message : "Web search failed.";
    }
  }
  if (body.searchOnly) {
    return Response.json({ ok: !searchError, agent: agent.code, session, text: null, sources, searchError, webConfigured: exaConfigured() });
  }
  if (process.env.OPENCLAW_COPILOT !== "1") {
    return Response.json({
      ok: false,
      agent: agent.code,
      session,
      sources,
      searchError,
      error: "Agents are disabled: add OPENCLAW_COPILOT=1 to front-viz/.env.local and start the OpenClaw gateway.",
    });
  }
  const sourceBlock = sources.length
    ? "\n\nWeb sources found by Exa (cite them as [1], [2]…; say so when they do not answer the question):\n" +
      sources.map((s) => `[${s.n}] ${s.title}${s.date ? ` (${s.date})` : ""} — ${s.url}\n    ${s.snippet}`).join("\n")
    : "";
  // Some agents have a read-only chat mode keyword (ATLAS: "COPILOTE.", see its SOUL.md).
  const answer = await runAgent(agent.id, `${agent.chatPrefix ?? ""}${question}\n\n(Answer in English.)${sourceBlock}`, session);
  recordActivity(agent.id, { ok: answer.ok, at: Date.now(), ms: answer.durationMs, detail: answer.ok ? "chat answer" : answer.error ?? "no answer", mode: answer.mode });
  return Response.json({
    ok: answer.ok,
    agent: agent.code,
    session,
    text: answer.text || null,
    error: answer.error,
    durationMs: answer.durationMs,
    mode: answer.mode,
    sources,
    searchError,
  });
}
