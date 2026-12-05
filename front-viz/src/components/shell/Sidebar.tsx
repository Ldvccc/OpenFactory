"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useTwinData } from "@/lib/TwinProvider";
import { COMPANY, isActive, NAV_SECTIONS } from "./nav";
import { LogoMark, PixelIcon } from "./Pixel";

const COLLAPSE_KEY = "of.sidebar.collapsed";
const COUNTER_KEY = "of.alarms.counter"; // Settings > Notifications; "0" hides the counter

export default function Sidebar() {
  const pathname = usePathname();
  const { state, raw } = useTwinData();
  const live = state?.source === "live";
  const unacked: number = raw?.alarm_counts?.unacknowledged ?? 0;
  const criticalActive: number = raw?.alarm_counts?.critical_active ?? 0;
  const [collapsed, setCollapsed] = useState(false);
  const [showCounter, setShowCounter] = useState(true);

  useEffect(() => {
    let saved = false;
    try {
      saved = localStorage.getItem(COLLAPSE_KEY) === "1";
    } catch {}
    if (saved) setTimeout(() => setCollapsed(true), 0);
    // Settings page changed a preference: apply it at once.
    const sync = () => {
      try {
        setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1");
        setShowCounter(localStorage.getItem(COUNTER_KEY) !== "0");
      } catch {}
    };
    setTimeout(sync, 0);
    window.addEventListener("of-sidebar", sync);
    window.addEventListener("of-prefs", sync);
    return () => {
      window.removeEventListener("of-sidebar", sync);
      window.removeEventListener("of-prefs", sync);
    };
  }, []);

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
    } catch {}
  };


  return (
    <aside className={`hidden shrink-0 flex-col border-r border-line bg-paper transition-[width] md:flex ${collapsed ? "w-[60px]" : "w-[232px]"}`}>
      <div className={`flex h-14 items-center border-b border-line ${collapsed ? "justify-center" : "gap-2.5 px-5"}`}>
        <Link href="/supervision" className="flex items-center gap-2.5" title="OpenFactory">
          <LogoMark size={26} />
          {!collapsed && <span className="text-[15px] font-semibold tracking-tight">OpenFactory</span>}
        </Link>
        {!collapsed && <span className="ml-auto border border-line px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-muted">{COMPANY}</span>}
      </div>

      <nav className={`flex-1 overflow-y-auto py-4 ${collapsed ? "px-2" : "px-3"}`}>
        {NAV_SECTIONS.map((section) => (
          <div key={section.title} className="mb-5">
            {collapsed ? <div className="mx-2 mb-2 border-t border-line" /> : <p className="eyebrow px-2.5 pb-2 !text-[10px]">{section.title}</p>}
            {section.items.map((n) => {
              const active = isActive(pathname, n);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  title={collapsed ? n.label : undefined}
                  className={`group relative flex items-center gap-3 py-2.5 text-[14px] transition-colors ${collapsed ? "justify-center px-0" : "px-2.5"} ${
                    active ? "bg-white text-ink" : "text-ink-soft hover:bg-white/60 hover:text-ink"
                  }`}
                >
                  {active && <span className="absolute inset-y-1 left-0 w-0.5 bg-acid" />}
                  <PixelIcon name={n.icon} size={15} className={active ? "text-acid" : "text-muted group-hover:text-ink"} />
                  {!collapsed && <span className="flex-1">{n.label}</span>}
                  {n.href === "/alarms" && showCounter && unacked > 0 && (
                    <span
                      className={`px-1.5 font-mono text-[10px] font-semibold text-white ${collapsed ? "absolute right-0.5 top-0.5" : ""} ${criticalActive > 0 ? "animate-pulse bg-red-600" : "bg-amber-500"}`}
                      title={`${unacked} unacknowledged alarm${unacked > 1 ? "s" : ""}`}
                    >
                      {unacked}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <button
        type="button"
        onClick={toggle}
        className="flex items-center justify-center gap-2 border-t border-line py-2 text-[12px] text-muted hover:text-ink"
        title={collapsed ? "Expand the menu" : "Collapse the menu"}
        aria-label={collapsed ? "Expand the menu" : "Collapse the menu"}
      >
        <span className="font-mono">{collapsed ? "»" : "«"}</span>
        {!collapsed && "Collapse menu"}
      </button>

      {/* Settings: always the last entry, apart from the operational pages. */}
      <div className={`border-t border-line py-2 ${collapsed ? "px-2" : "px-3"}`}>
        <Link
          href="/account"
          aria-current={isActive(pathname, { href: "/account" }) ? "page" : undefined}
          title={collapsed ? `Settings · twin ${live ? "live" : "offline"}` : undefined}
          className={`group relative flex items-center gap-3 py-2.5 text-[14px] transition-colors ${collapsed ? "justify-center px-0" : "px-2.5"} ${
            isActive(pathname, { href: "/account" }) ? "bg-white text-ink" : "text-ink-soft hover:bg-white/60 hover:text-ink"
          }`}
        >
          {isActive(pathname, { href: "/account" }) && <span className="absolute inset-y-1 left-0 w-0.5 bg-acid" />}
          <span className="relative">
            <PixelIcon name="settings" size={15} className={isActive(pathname, { href: "/account" }) ? "text-acid" : "text-muted group-hover:text-ink"} />
            <span className={`absolute -bottom-1 -right-1 size-1.5 border border-paper ${live ? "bg-emerald-500" : "bg-slate-400"}`} />
          </span>
          {!collapsed && (
            <>
              <span className="flex-1">Settings</span>
              <span className="font-mono text-[10px] text-muted">{live ? "twin live" : "twin offline"}</span>
            </>
          )}
        </Link>
      </div>
    </aside>
  );
}
