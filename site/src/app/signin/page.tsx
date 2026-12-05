import type { Metadata } from "next";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { SignInView } from "./signin-view";

export const metadata: Metadata = { title: "Open the app · OpenFactory" };

export default function SignInPage() {
  const appUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return (
    <main className="flex min-h-dvh flex-col">
      <SiteHeader />
      <SignInView appUrl={appUrl} />
      <SiteFooter />
    </main>
  );
}
