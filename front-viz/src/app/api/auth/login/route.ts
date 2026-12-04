import { accountsConfigured, checkPassword } from "@/lib/accounts";
import { SESSION_COOKIE, SESSION_TTL_S, signSession } from "@/lib/session";

export async function POST(req: Request) {
  if (!accountsConfigured()) {
    return Response.json({ ok: false, error: "Login is not configured: set AUTH_SECRET and OF_ACCOUNTS in front-viz/.env.local." }, { status: 503 });
  }
  const body = (await req.json().catch(() => ({}))) as { email?: string; password?: string };
  const account = checkPassword(String(body.email ?? ""), String(body.password ?? ""));
  if (!account) return Response.json({ ok: false, error: "Wrong email or password." }, { status: 401 });
  const token = await signSession(account);
  if (!token) return Response.json({ ok: false, error: "AUTH_SECRET is missing or too short." }, { status: 503 });
  const res = Response.json({ ok: true, user: account });
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.headers.append("Set-Cookie", `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_S}${secure}`);
  return res;
}
