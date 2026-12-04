import { SiteHeader } from "@/components/site-header";
import { HomeView } from "./home-view";

// One screen, no scroll.
export default function Home() {
  return (
    <main className="flex h-dvh flex-col overflow-hidden">
      <SiteHeader />
      <HomeView />
    </main>
  );
}
