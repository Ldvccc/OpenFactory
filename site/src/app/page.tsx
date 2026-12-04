import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { HomeView } from "./home-view";

export default function Home() {
  return (
    <main className="min-h-dvh">
      <SiteHeader />
      <HomeView />
      <SiteFooter />
    </main>
  );
}
