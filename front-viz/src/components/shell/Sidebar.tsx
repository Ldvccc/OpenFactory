"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useTwinData } from "@/lib/TwinProvider";
import { COMPANY, isActive, NAV_SECTIONS } from "./nav";
import { LogoMark, PixelIcon } from "./Pixel";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3002";
const COLLAPSE_KEY = "of.sidebar.collapsed";

type User = { name: string; email: string };

export default function Sidebar() {
  const pathname = usePathname();
  const { state, raw } = useTwinData();
  const live = state?.source === "live";
  const unacked: number = raw?.alarm_counts?.unacknowledged ?? 0;
  const criticalActive: number = raw?.alarm_counts?.critical_active ?? 0;
  const [collapsed, setCollapsed] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let saved = false;
    try {
      saved = localStorage.getItem(COLLAPSE_KEY) === "1";
    } catch {}
    if (saved) setTimeout(() => setCollapsed(true), 0);
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => j.ok && setUser(j.user))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => menuRef.current && !menuRef.current.contains(e.target as Node) && setMenu(false);
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [menu]);

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
    } catch {}
  };

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload after logout
    window.location.href = "/login";
  };

  const initials = (user?.name ?? "?").slice(0, 2).toUpperCase();

  return (
    <aside className={`hidden shrink-0 flex-col border-r border-line bg-paper transition-[width] md:flex ${collapsed ? "w-[60px]" : "w-[232px]"}`}>
      <div className={`flex h-14 items-center border-b border-line ${collapsed ? "justify-center" : "gap-2.5 px-5"}`}>
        <Link href="/chat" className="flex items-center gap-2.5" title="OpenFactory">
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
                  {n.href === "/alarms" && unacked > 0 && (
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

      {/* Account: click = Parameters, Documentation, API, sign out */}
      <div ref={menuRef} className="relative border-t border-line">
        {menu && (
          <div className="absolute bottom-full left-2 z-50 mb-1 w-56 border border-line bg-paper py-1 shadow-2xl">
            {user && (
              <p className="border-b border-line px-3 py-2 text-[12px] text-muted">
                Signed in as <b className="text-ink">{user.name}</b>
                <span className="block truncate">{user.email}</span>
              </p>
            )}
            <MenuLink href="/account" icon="console" label="Parameters" onPick={() => setMenu(false)} />
            <MenuLink href={`${SITE_URL}/docs`} icon="book" label="Documentation" external onPick={() => setMenu(false)} />
            <MenuLink href="/account#api" icon="plug" label="API & MCP" onPick={() => setMenu(false)} />
            <button type="button" onClick={logout} className="flex w-full items-center gap-2.5 border-t border-line px-3 py-2 text-left text-[13px] text-red-700 hover:bg-white">
              <PixelIcon name="exit" size={12} /> Sign out
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={() => setMenu((m) => !m)}
          aria-expanded={menu}
          className={`flex w-full items-center gap-3 py-3 text-left hover:bg-white/60 ${collapsed ? "justify-center px-0" : "px-4"}`}
          title={user ? `${user.name} · account` : "Account"}
        >
          <span className="relative grid size-8 shrink-0 place-items-center bg-acid font-mono text-[11px] font-semibold text-on-acid">
            {initials}
            <span className={`absolute -bottom-0.5 -right-0.5 size-2 border border-paper ${live ? "bg-emerald-500" : "bg-slate-400"}`} title={live ? "Twin live" : "Twin offline"} />
          </span>
          {!collapsed && (
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-[13px] font-medium">{user?.name ?? "Account"}</span>
              <span className="block truncate font-mono text-[10px] text-muted">{user?.email ?? (live ? "twin live" : "twin offline")}</span>
            </span>
          )}
        </button>
      </div>
    </aside>
  );
}

function MenuLink({ href, icon, label, external, onPick }: { href: string; icon: "console" | "book" | "plug"; label: string; external?: boolean; onPick: () => void }) {
  const cls = "flex items-center gap-2.5 px-3 py-2 text-[13px] text-ink-soft hover:bg-white hover:text-ink";
  return external ? (
    <a href={href} target="_blank" rel="noreferrer" className={cls} onClick={onPick}>
      <PixelIcon name={icon} size={12} /> {label} <span className="ml-auto font-mono text-[10px] text-muted">↗</span>
    </a>
  ) : (
    <Link href={href} className={cls} onClick={onPick}>
      <PixelIcon name={icon} size={12} /> {label}
    </Link>
  );
}
