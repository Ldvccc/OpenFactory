import { NextResponse, type NextRequest } from "next/server";

// The site is meant to be visited through the web app (http://localhost:3000), which relays its pages
// (Next.js multi-zones, see front-viz/next.config.ts). Opened directly on :3002, the site has no /chat, so
// signing in ended on a 404. Direct visits are sent to the same page on the app's address instead.
//
// How a relayed request is recognised: the app's relay keeps the browser's address in x-forwarded-host
// (localhost:3000) while host becomes the site's own address. On a direct visit Next.js fills
// x-forwarded-host with the host itself, so the two are equal.
const APP_PORT = process.env.APP_PORT ?? "3000";

export function proxy(request: NextRequest) {
  const forwarded = request.headers.get("x-forwarded-host");
  if (forwarded && forwarded !== request.headers.get("host")) return NextResponse.next();
  const target = request.nextUrl.clone();
  target.port = APP_PORT; // same host name, so the sign-in cookie (set per host, not per port) is shared
  return NextResponse.redirect(target);
}

// Pages only: the site's API routes, build files and images keep answering on :3002.
export const config = {
  matcher: ["/((?!api|site-static|_next|favicon\\.ico|.*\\..*).*)"],
};
