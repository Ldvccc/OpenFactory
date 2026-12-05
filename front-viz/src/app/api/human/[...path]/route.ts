// Human actions relay (approve, acknowledge, faults, clock…): forwards to the twin with the human token.
// The token comes from TWIN_HUMAN_TOKEN (front-viz/.env.local, server side) or, if it is not set, from the
// operator who typed it once in the browser (X-Human-Token header).
import { rejectCrossSite } from "@/lib/sameOrigin";

const TWIN_API_URL = (process.env.TWIN_API_URL ?? "http://127.0.0.1:8080").replace(/\/$/, "");

export async function POST(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const refused = rejectCrossSite(req);
  if (refused) return refused;
  const token = process.env.TWIN_HUMAN_TOKEN || req.headers.get("x-human-token") || "";
  if (!token) return Response.json({ ok: false, error: "human token required", needToken: true }, { status: 401 });
  const { path } = await ctx.params;
  if (!path.every((p) => /^[A-Za-z0-9_.-]+$/.test(p))) return Response.json({ ok: false, error: "Invalid path." }, { status: 400 });
  const body = await req.text();
  // Name from the Profile page: signs the action in the twin's audit log (letters, digits, spaces, . - @ only).
  let actor = req.headers.get("x-twin-actor") ?? "";
  try {
    actor = decodeURIComponent(actor);
  } catch {}
  // Header values must stay Latin-1 on the way to the twin.
  actor = actor.replace(/[^\p{L}\p{N} .@'-]/gu, "").replace(/[^\u0000-ÿ]/g, "").trim().slice(0, 60);
  try {
    const res = await fetch(`${TWIN_API_URL}/api/v1/${path.join("/")}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(actor ? { "X-Twin-Actor": actor } : {}) },
      body: body || "{}",
      cache: "no-store",
      signal: AbortSignal.timeout(60000),
    });
    const text = await res.text();
    // Token typed in the browser and refused: tell the page to ask again.
    const needToken = (res.status === 401 || res.status === 403) && !process.env.TWIN_HUMAN_TOKEN;
    if (needToken) return Response.json({ ok: false, error: "human token refused", needToken: true }, { status: 401 });
    return new Response(text, { status: res.status, headers: { "Content-Type": "application/json" } });
  } catch {
    return Response.json({ ok: false, error: "Twin unreachable." }, { status: 502 });
  }
}
