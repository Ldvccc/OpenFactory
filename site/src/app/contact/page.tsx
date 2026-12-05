import type { Metadata } from "next";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { ContactView } from "./contact-view";

export const metadata: Metadata = { title: "Talk to an engineer · OpenFactory" };

export default function ContactPage() {
  return (
    <main className="flex min-h-dvh flex-col">
      <SiteHeader />
      <ContactView />
      <SiteFooter />
    </main>
  );
}
