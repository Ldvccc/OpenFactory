import { byokEnabled, copilotOn } from "@/lib/byok";
import { exaEnabled } from "@/lib/exa";

// Which server features are on, for Settings > Integrations and System. Flags only, never values.
export async function GET() {
  const twin = (process.env.TWIN_API_URL ?? "http://127.0.0.1:8080").replace(/\/$/, "");
  const gateway = (process.env.OPENCLAW_GATEWAY_URL ?? "http://127.0.0.1:18789").replace(/\/$/, "");
  const ping = (url: string) => fetch(url, { signal: AbortSignal.timeout(1500), cache: "no-store" }).then((r) => r.status < 500).catch(() => false);
  const [twinUp, gatewayUp] = await Promise.all([ping(`${twin}/api/v1/state`), ping(gateway)]);
  return Response.json({
    copilot: copilotOn(),
    personalKeys: byokEnabled(),
    sharedLogin: process.env.OPENCLAW_SHARED === "1",
    exa: exaEnabled(),
    twin: twinUp,
    gateway: gatewayUp,
    model: process.env.COPILOT_MODEL ?? "anthropic/claude-sonnet-5-5",
    node: process.version,
  });
}
