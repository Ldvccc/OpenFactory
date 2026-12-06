import { NextResponse, type NextRequest } from "next/server";

// Light gate for the hackathon build: the app opens once the visitor has signed in with an email on
// /signin (served by the marketing site, see next.config.ts), which sets this cookie. No real accounts.
const SESSION_COOKIE = "of_session";

export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  // The app's own API routes spend the server's secrets (human token, model and Exa keys): answer JSON,
  // a redirect to an HTML page would only confuse the caller.
  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ ok: false, error: "Sign in first." }, { status: 401 });
  }
  return NextResponse.redirect(new URL("/signin", request.url));
}

// Gated: the app's pages and its own API routes. Open: landing page, sign-in, docs, team, the site's APIs
// (/api/live, /api/signin), the twin relay (/api/v1, which has its own tokens) and static files.
export const config = {
  matcher: [
    "/((?!$|signin|docs|team|api/live|api/signin|api/v1|site-static|_next|machine-thumb|favicon\\.ico|.*\\..*).*)",
  ],
};
