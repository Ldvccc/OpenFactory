import type { Metadata } from "next";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { SignInView } from "./signin-view";

export const metadata: Metadata = { title: "Connexion · OpenFactory" };

export default function SignInPage() {
  return (
    <main className="flex min-h-dvh flex-col">
      <SiteHeader />
      <SignInView />
      <SiteFooter />
    </main>
  );
}
