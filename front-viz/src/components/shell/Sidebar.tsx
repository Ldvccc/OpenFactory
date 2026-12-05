"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useTwinData } from "@/lib/TwinProvider";
import { readProfile, signOut } from "@/lib/twinClient";
import { BOTTOM_NAV, isActive, TOP_NAV, type NavItem } from "./nav";
import { LogoMark, PixelIcon } from "./Pixel";

const COLLAPSE_KEY = "of.sidebar.collapsed";

export default function Sidebar() {
  const pathname = usePathname();
  const { raw } = useTwinData();
  const unacked: number = raw?.alarm_counts?.unacknowledged ?? 0;
  const criticalActive: number = raw?.alarm_counts?.critical_active ?? 0;
  const [collapsed, setCollapsed] = useState(false);
  const [name, setName] = useState("");

  useEffect(() => {
    const sync = () => {
      try {
        setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1");
      } catch {}
      setName(readProfile().name);
    };
    const first = setTimeout(sync, 0);
    // Settings or Profile changed something: apply it at once.
    window.addEventListener("of-sidebar", sync);
    window.addEventListener("of-profile", sync);
    return () => {
      clearTimeout(first);
      window.removeEventListener("of-sidebar", sync);
      window.removeEventListener("of-profile", sync);
    };
  }, []);

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
    } catch {}
  };

  const item = (n: NavItem, small = false) => {
    const active = isActive(pathname, n);
    const badge = n.href === "/supervision" && unacked > 0;
    const label = n.href === "/profile" && name ? name : n.label;
    return (
      <Link
        key={n.href}
        href={n.href}
        aria-current={active ? "page" : undefined}
        title={collapsed ? label : undefined}
        className={`group relative flex items-center gap-3 transition-colors ${small ? "py-2 text-[13px]" : "py-2.5 text-[14px]"} ${collapsed ? "justify-center px-0" : "px-2.5"} ${
          active ? "bg-white text-ink" : "text-ink-soft hover:bg-white/60 hover:text-ink"
        }`}
      >
        {active && <span className="absolute inset-y-1 left-0 w-0.5 bg-acid" />}
        <PixelIcon name={n.icon} size={small ? 13 : 15} className={active ? "text-acid" : "text-muted group-hover:text-ink"} />
        {!collapsed && <span className="flex-1 truncate">{label}</span>}
        {badge && (
          <span
            className={`px-1.5 font-mono text-[10px] font-semibold text-white ${collapsed ? "absolute right-0.5 top-0.5" : ""} ${criticalActive > 0 ? "animate-pulse bg-red-600" : "bg-amber-500"}`}
            title={`${unacked} unacknowledged alarm${unacked > 1 ? "s" : ""}`}
          >
            {unacked}
          </span>
        )}
      </Link>
    );
  };

  return (
    <aside className={`hidden shrink-0 flex-col border-r border-line bg-paper transition-[width] md:flex ${collapsed ? "w-[60px]" : "w-[220px]"}`}>
      <div className={`flex h-14 items-center border-b border-line ${collapsed ? "justify-center" : "px-5"}`}>
        <Link href="/chat" className="flex items-center gap-2.5" title="OpenFactory">
          <LogoMark size={26} />
          {!collapsed && <span className="text-[15px] font-semibold tracking-tight">OpenFactory</span>}
        </Link>
      </div>

      <nav aria-label="Main" className={`flex-1 overflow-y-auto py-4 ${collapsed ? "px-2" : "px-3"}`}>
        {TOP_NAV.map((n) => item(n))}
      </nav>

      <div className={`border-t border-line py-2 ${collapsed ? "px-2" : "px-3"}`}>
        <button
          type="button"
          onClick={toggle}
          className={`flex w-full items-center gap-3 py-2 text-[13px] text-muted hover:text-ink ${collapsed ? "justify-center" : "px-2.5"}`}
          title={collapsed ? "Expand the sidebar" : "Collapse the sidebar"}
          aria-label={collapsed ? "Expand the sidebar" : "Collapse the sidebar"}
        >
          <span className="w-[13px] text-center font-mono">{collapsed ? "»" : "«"}</span>
          {!collapsed && "Collapse sidebar"}
        </button>
        <nav aria-label="Workspace">{BOTTOM_NAV.map((n) => item(n, true))}</nav>
        <button
          type="button"
          onClick={signOut}
          className={`group flex w-full items-center gap-3 py-2 text-[13px] text-muted hover:text-red-600 ${collapsed ? "justify-center" : "px-2.5"}`}
          title={collapsed ? "Sign out" : undefined}
          aria-label="Sign out"
        >
          <PixelIcon name="exit" size={13} className="text-muted group-hover:text-red-600" />
          {!collapsed && "Sign out"}
        </button>
      </div>
    </aside>
  );
}
