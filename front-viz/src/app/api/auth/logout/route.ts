import { cookies } from "next/headers";
import { KEY_COOKIE } from "@/lib/byok";
import { SESSION_COOKIE } from "@/lib/session";

// Signs out and forgets the personal API key too, so the next person on this browser starts clean.
export async function POST() {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
  jar.set(KEY_COOKIE, "", { path: "/api/copilot", maxAge: 0 });
  return Response.json({ ok: true });
}
