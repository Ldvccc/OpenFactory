import type { Metadata } from "next";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { DocsView } from "./docs-view";

export const metadata: Metadata = { title: "Documentation · OpenFactory" };

export default function DocsPage() {
  return (
    <main className="min-h-dvh">
      <SiteHeader />
      <DocsView />
      <SiteFooter />
    </main>
  );
}
