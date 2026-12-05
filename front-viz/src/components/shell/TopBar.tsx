"use client";

import { usePathname } from "next/navigation";
import { useTwinData } from "@/lib/TwinProvider";
import { ALL_NAV, isActive } from "./nav";
import SearchBox from "./SearchBox";
import ThemeToggle from "./ThemeToggle";

export default function TopBar() {
  const pathname = usePathname();
  const { state } = useTwinData();
  const current = ALL_NAV.find((n) => !n.external && isActive(pathname, { href: n.href.split("#")[0] }));
  const c = state?.clock;
  const status = c?.onBreak ? "shift break" : c?.paused ? (c.pauseReason === "auto" ? "agent analysing" : "paused") : "running";

  return (
    <header className="flex h-14 shrink-0 items-center gap-4 border-b border-line bg-canvas px-6">
      <p className="text-[13px] text-muted">
        OpenFactory <span className="px-1 text-line">/</span>
        <span className="text-ink">{current?.label ?? "Web app"}</span>
      </p>

      <SearchBox />

      {state && (
        <p className="hidden items-center gap-2 font-mono text-[11px] text-muted lg:flex">
          <span className={`size-1.5 ${c?.paused ? "bg-amber-500" : "bg-acid"}`} />
          T+{String(state.t).padStart(3, "0")} min · ×{c?.speed ?? 1} · {status}
        </p>
      )}
      <ThemeToggle />
    </header>
  );
}
