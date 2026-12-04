// Health probe of the local OpenClaw gateway, used by the "Connect your agent" card.
export async function GET() {
  const url = (process.env.OPENCLAW_GATEWAY_URL ?? "http://127.0.0.1:18789").replace(/\/$/, "");
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1500), cache: "no-store" });
    return Response.json({ ok: true, status: res.status, copilot: process.env.OPENCLAW_COPILOT === "1" });
  } catch {
    return Response.json({ ok: false, copilot: process.env.OPENCLAW_COPILOT === "1" });
  }
}
