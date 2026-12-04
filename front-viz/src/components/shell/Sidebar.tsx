"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useTwinData } from "@/lib/TwinProvider";
import { NAV_SECTIONS } from "./nav";
import { LogoMark, PixelIcon } from "./Pixel";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3002";
const COLLAPSE_KEY = "of.sidebar.collapsed";

export default function Sidebar() {
  const pathname = usePathname();
  const { state, raw } = useTwinData();
  const live = state?.source === "live";
  const unacked: number = raw?.alarm_counts?.unacknowledged ?? 0;
  const criticalActive: number = raw?.alarm_counts?.critical_active ?? 0;
  const openAlerts = state?.incidents.filter((i) => i.status !== "resolved").length ?? 0;
  // Collapsed = icons only, to give the line synoptic more room. Remembered in this browser.
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    let saved = false;
    try {
      saved = localStorage.getItem(COLLAPSE_KEY) === "1";
    } catch {}
    if (saved) setTimeout(() => setCollapsed(true), 0);
  }, []);
  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
    } catch {}
  };

  return (
    <aside className={`hidden shrink-0 flex-col border-r border-line bg-paper transition-[width] md:flex ${collapsed ? "w-[60px]" : "w-[248px]"}`}>
      <div className={`flex h-14 items-center border-b border-line ${collapsed ? "justify-center" : "gap-2.5 px-5"}`}>
        <Link href="/supervision" className="flex items-center gap-2.5" title="OpenFactory">
          <LogoMark size={26} />
          {!collapsed && <span className="text-[15px] font-semibold tracking-tight">OpenFactory</span>}
        </Link>
        {!collapsed && <span className="ml-auto border border-line px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-muted">beta</span>}
      </div>

      <nav className={`flex-1 overflow-y-auto py-4 ${collapsed ? "px-2" : "px-3"}`}>
        {NAV_SECTIONS.map((section) => (
          <div key={section.title} className="mb-5">
            {collapsed ? <div className="mx-2 mb-2 border-t border-line" /> : <p className="eyebrow px-2.5 pb-2 !text-[10px]">{section.title}</p>}
            {section.items.map((n) => {
              const active = !n.external && !n.href.includes("#") && pathname.startsWith(n.href);
              const cls = `group relative flex items-center gap-3 py-2 text-[13.5px] transition-colors ${collapsed ? "justify-center px-0" : "px-2.5"} ${
                active ? "bg-white text-ink" : "text-ink-soft hover:bg-white/60 hover:text-ink"
              }`;
              const inner = (
                <>
                  {active && <span className="absolute inset-y-1 left-0 w-0.5 bg-acid" />}
                  <PixelIcon name={n.icon} size={14} className={active ? "text-acid" : "text-muted group-hover:text-ink"} />
                  {!collapsed && <span className="flex-1">{n.label}</span>}
                  {n.href === "/alarms" && unacked > 0 && (
                    <span
                      className={`px-1.5 font-mono text-[10px] font-semibold text-white ${collapsed ? "absolute right-0.5 top-0.5" : ""} ${criticalActive > 0 ? "animate-pulse bg-red-600" : "bg-amber-500"}`}
                      title={`${unacked} unacknowledged alarm${unacked > 1 ? "s" : ""}`}
                    >
                      {unacked}
                    </span>
                  )}
                  {n.href === "/agents" && openAlerts > 0 && !collapsed && (
                    <span className="bg-ember px-1.5 font-mono text-[10px] font-semibold text-white">{openAlerts}</span>
                  )}
                  {n.external && !collapsed && <span className="font-mono text-[10px] text-muted">↗</span>}
                </>
              );
              return n.external ? (
                <a key={n.href} href={n.href} target="_blank" rel="noreferrer" className={cls} title={collapsed ? n.label : undefined}>
                  {inner}
                </a>
              ) : (
                <Link key={n.href} href={n.href} aria-current={active ? "page" : undefined} className={cls} title={collapsed ? n.label : undefined}>
                  {inner}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <button
        type="button"
        onClick={toggle}
        className="flex items-center justify-center gap-2 border-t border-line py-2.5 text-[12px] text-muted hover:text-ink"
        title={collapsed ? "Expand the menu" : "Collapse the menu"}
        aria-label={collapsed ? "Expand the menu" : "Collapse the menu"}
      >
        <span className="font-mono">{collapsed ? "»" : "«"}</span>
        {!collapsed && "Collapse menu"}
      </button>
      {!collapsed && (
      <>
      <div className="border-t border-line px-5 py-4">
        <p className="eyebrow !text-[10px]">Systems</p>
        <ul className="mt-2.5 flex flex-col gap-1.5 text-[12px]">
          <SystemLine label="Twin" ok={live} detail={live ? "live" : "demo"} />
          <SystemLine label="OpenClaw agents" ok={live} detail={live ? "MCP" : "offline"} />
        </ul>
      </div>
      <div className="flex items-center gap-3 border-t border-line px-5 py-3.5">
        <span className="grid size-7 place-items-center border border-line bg-white text-acid">
          <PixelIcon name="agents" size={13} />
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[12.5px] font-medium">Demo workspace</p>
          <p className="font-mono text-[10px] text-muted">Claw Hack · Shenzhen</p>
        </div>
        <a href={SITE_URL} title="Back to the website" className="p-1 text-muted hover:text-ink">
          <PixelIcon name="exit" size={13} />
        </a>
      </div>
      </>
      )}
    </aside>
  );
}

function SystemLine({ label, ok, detail }: { label: string; ok: boolean; detail: string }) {
  return (
    <li className="flex items-center gap-2">
      <span className={`size-1.5 ${ok ? "bg-acid" : "bg-muted/50"}`} />
      <span className="flex-1 text-ink-soft">{label}</span>
      <span className="font-mono text-[10.5px] text-muted">{detail}</span>
    </li>
  );
}
