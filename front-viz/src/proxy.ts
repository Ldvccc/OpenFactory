import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

// Every page of the web app needs a logged-in person (firstname.hack@bid.com). The twin's read API
// (/api/v1, relayed) stays as configured on the twin; human actions go through /api/human.
export async function proxy(request: NextRequest) {
  const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);
  if (session) return NextResponse.next();
  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ ok: false, error: "Not logged in." }, { status: 401 });
  }
  const url = new URL("/login", request.url);
  url.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(url);
}

export const config = {
  // Everything except the login page and its API, the twin read relay, static files and the thumbnail page.
  matcher: ["/((?!login|api/auth|api/v1|_next|machines/|machine-thumb|favicon\.ico|factorynet/).*)"],
};
