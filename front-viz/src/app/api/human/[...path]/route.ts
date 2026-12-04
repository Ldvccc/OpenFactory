import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

// Human actions relay: the logged-in person acts as the on-call operator. The human token stays on the
// server (TWIN_HUMAN_TOKEN, never sent to the browser) and the twin records the person's name (X-Twin-Actor).
const TWIN_API_URL = (process.env.TWIN_API_URL ?? "http://127.0.0.1:8080").replace(/\/$/, "");

export async function POST(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const session = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) return Response.json({ ok: false, error: "Not logged in." }, { status: 401 });
  const token = process.env.TWIN_HUMAN_TOKEN;
  if (!token) {
    return Response.json({ ok: false, error: "TWIN_HUMAN_TOKEN is not set in front-viz/.env.local (server side)." }, { status: 503 });
  }
  const { path } = await ctx.params;
  if (!path.every((p) => /^[A-Za-z0-9_.-]+$/.test(p))) return Response.json({ ok: false, error: "Invalid path." }, { status: 400 });
  const body = await req.text();
  try {
    const res = await fetch(`${TWIN_API_URL}/api/v1/${path.join("/")}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "X-Twin-Actor": `${session.name} ${session.email}`,
      },
      body: body || "{}",
      cache: "no-store",
      signal: AbortSignal.timeout(60000),
    });
    return new Response(await res.text(), { status: res.status, headers: { "Content-Type": "application/json" } });
  } catch {
    return Response.json({ ok: false, error: "Twin unreachable." }, { status: 502 });
  }
}
