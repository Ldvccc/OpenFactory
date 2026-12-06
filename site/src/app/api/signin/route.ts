import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";

// Sign-in for the hackathon build: no password, any email opens the app. The email is kept locally
// (site/.data/signups.jsonl, gitignored) so the team can get back in touch. Anyone reusing this repo
// plugs in their own storage or auth here.
const SIGNUPS_FILE = path.join(process.cwd(), ".data", "signups.jsonl");
const SESSION_COOKIE = "of_session"; // read by front-viz/src/proxy.ts

// Relative redirects keep the browser on the host it used (localhost vs 127.0.0.1), so the cookie set
// here is sent on the next request. Absolute URLs could switch host and loop back to /signin.
const go = (location: string) => new NextResponse(null, { status: 303, headers: { Location: location } });

export async function POST(request: NextRequest) {
  const form = await request.formData();
  const email = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 160);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return go("/signin?error=email");
  }
  try {
    await mkdir(path.dirname(SIGNUPS_FILE), { recursive: true });
    await appendFile(SIGNUPS_FILE, JSON.stringify({ email, at: new Date().toISOString() }) + "\n", "utf8");
  } catch {
    // Storage is a nice-to-have: never block someone from entering the app because of it.
  }
  const res = go("/chat");
  // Not httpOnly: the app's "Sign out" clears it from the browser.
  res.cookies.set(SESSION_COOKIE, "1", { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 30 });
  return res;
}
