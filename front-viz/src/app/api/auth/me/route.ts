import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

export async function GET() {
  const s = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!s) return Response.json({ ok: false, error: "Not logged in." }, { status: 401 });
  return Response.json({ ok: true, user: { email: s.email, name: s.name } });
}
