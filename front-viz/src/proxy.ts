import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, authConfigured, readSession } from "@/lib/session";

// Route guard: every page and API of the web app needs a BID session, except the login flow and
// static files. Without AUTH_SECRET the guard is off (local dev), and the login page says so.
export async function proxy(req: NextRequest) {
  if (!authConfigured()) return NextResponse.next();
  const user = await readSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (user) return NextResponse.next();
  const { pathname, search } = req.nextUrl;
  if (pathname.startsWith("/api/")) return NextResponse.json({ ok: false, error: "Sign in first." }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!login|api/auth|_next/|favicon.ico|machines/|machine-thumb).*)"],
};
