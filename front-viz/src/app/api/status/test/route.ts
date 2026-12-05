import { testAgent, testExa } from "@/lib/health";
import { rejectCrossSite } from "@/lib/sameOrigin";

// On-demand real tests: one Exa search, or one agent turn (model + OpenClaw + twin MCP).
// An agent turn costs model tokens: only when the agents are enabled (OPENCLAW_COPILOT=1).
type Body = { target?: "exa" | "agent"; agent?: string };

export async function POST(req: Request) {
  const refused = rejectCrossSite(req);
  if (refused) return refused;
  const body = (await req.json().catch(() => ({}))) as Body;
  if (body.target === "exa") return Response.json(await testExa());
  if (body.target === "agent") {
    if (process.env.OPENCLAW_COPILOT !== "1") {
      return Response.json({ ok: false, at: Date.now(), ms: 0, detail: "Agents are disabled: set OPENCLAW_COPILOT=1 in front-viz/.env.local." });
    }
    return Response.json(await testAgent(String(body.agent ?? "")));
  }
  return Response.json({ ok: false, detail: "Unknown test." }, { status: 400 });
}
