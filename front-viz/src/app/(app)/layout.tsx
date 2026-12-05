import AlarmNotifier from "@/components/shell/AlarmNotifier";
import Sidebar from "@/components/shell/Sidebar";
import TopBar from "@/components/shell/TopBar";
import StaleBanner from "@/components/shell/StaleBanner";
import SectionTabs from "@/components/shell/SectionTabs";
import { TwinProvider } from "@/lib/TwinProvider";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <TwinProvider>
      <AlarmNotifier />
      <div className="flex h-dvh overflow-hidden bg-canvas text-ink">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar />
          <StaleBanner />
          <SectionTabs />
          <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
        </div>
      </div>
    </TwinProvider>
  );
}
