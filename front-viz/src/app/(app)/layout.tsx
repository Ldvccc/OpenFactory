import PixelBackdrop from "@/components/shell/PixelBackdrop";
import Sidebar from "@/components/shell/Sidebar";
import SimClock from "@/components/shell/SimClock";
import { TwinProvider } from "@/lib/TwinProvider";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <TwinProvider>
      <div className="relative h-dvh overflow-hidden">
        <PixelBackdrop />
        <div className="absolute right-8 top-5 hidden md:block">
          <SimClock />
        </div>
        {/* The app panel sits on the landscape and bleeds off the right and bottom edges. */}
        <div className="absolute inset-0 flex overflow-hidden bg-canvas md:left-10 md:top-14 md:rounded-tl-[30px] md:shadow-[0_30px_80px_-20px_rgb(0_0_0/0.6)] md:ring-1 md:ring-white/50 lg:left-14 lg:top-16">
          <Sidebar />
          <main className="min-w-0 flex-1 overflow-y-auto">{children}</main>
        </div>
      </div>
    </TwinProvider>
  );
}
