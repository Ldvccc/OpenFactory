import { NextResponse, type NextRequest } from "next/server";

// Light gate for the hackathon build: the app opens once the visitor has signed in with an email on
// /signin (served by the marketing site, see next.config.ts), which sets this cookie. No real accounts.
const SESSION_COOKIE = "of_session";

export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  return NextResponse.redirect(new URL("/signin", request.url));
}

// Only the app's pages are gated. Landing page, sign-in, docs, team, APIs and static files stay open.
export const config = {
  matcher: [
    "/((?!$|signin|docs|team|api|site-static|_next|machine-thumb|favicon\\.ico|.*\\..*).*)",
  ],
};
