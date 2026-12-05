import { status } from "@/lib/health";

// Real connection status: twin, MCP server, ops service, OpenClaw (CLI, gateway, agents), Claude
// credentials (presence only), Exa, plus the last real test of each agent. No secret is returned.
// Dynamic by nature: every call makes the checks now (uncached requests, cacheComponents mode).
export async function GET() {
  return Response.json(await status(), { headers: { "Cache-Control": "no-store" } });
}
