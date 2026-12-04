import { redirect } from "next/navigation";

// Sign-in now lives in the web app (BID accounts, one session for every page). The old form
// (signin-view, actions) stays for reference but is no longer routed.
export default function SignInPage() {
  const appUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  redirect(`${appUrl}/login`);
}
