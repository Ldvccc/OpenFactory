"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useTwinData } from "@/lib/TwinProvider";
import { useT } from "@/lib/i18n";
import { signOut, useMe } from "@/lib/useMe";
import { ACCOUNT_NAV, NAV, type NavItem } from "./nav";
import { LogoMark, PixelIcon } from "./Pixel";

const COLLAPSE_KEY = "of.sidebar.collapsed";

export default function Sidebar() {
  const pathname = usePathname();
  const t = useT();
  const me = useMe();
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
        {NAV.flatMap((top) => [top, ...(top.children ?? []).filter((c) => c.href !== top.href).map((c) => ({ ...c, child: true }))]).map((n: NavItem & { child?: boolean }) => {
              const active = !n.external && !n.href.includes("#") && (pathname === n.href || pathname.startsWith(`${n.href}/`));
              const cls = `group relative flex items-center gap-3 py-2 transition-colors ${n.child ? "text-[12.5px]" : "mt-1 text-[13.5px]"} ${collapsed ? "justify-center px-0" : n.child ? "pl-9 pr-2.5" : "px-2.5"} ${
                active ? "bg-white text-ink" : "text-ink-soft hover:bg-white/60 hover:text-ink"
              }`;
              const label = t(n.label);
              if (collapsed && n.child) return null;
              return (
                <Link key={`${n.href}-${label}`} href={n.href} aria-current={active ? "page" : undefined} className={cls} title={collapsed ? label : undefined}>
                  {active && <span className="absolute inset-y-1 left-0 w-0.5 bg-acid" />}
                  {!n.child && <PixelIcon name={n.icon} size={14} className={active ? "text-acid" : "text-muted group-hover:text-ink"} />}
                  {!collapsed && <span className="flex-1">{label}</span>}
                  {n.href === "/alarms" && unacked > 0 && (
                    <span className={`px-1.5 font-mono text-[10px] font-semibold text-white ${collapsed ? "absolute right-0.5 top-0.5" : ""} ${criticalActive > 0 ? "animate-pulse bg-red-600" : "bg-amber-500"}`}>{unacked}</span>
                  )}
                  {n.href === "/agents" && openAlerts > 0 && !collapsed && <span className="bg-ember px-1.5 font-mono text-[10px] font-semibold text-white">{openAlerts}</span>}
                </Link>
              );
            })}
      </nav>

      <button
        type="button"
        onClick={toggle}
        className="flex items-center justify-center gap-2 border-t border-line py-2.5 text-[12px] text-muted hover:text-ink"
        title={collapsed ? t({ en: "Expand the menu", fr: "Déplier le menu", zh: "展开菜单" }) : t({ en: "Collapse the menu", fr: "Replier le menu", zh: "收起菜单" })}
        aria-label={collapsed ? "Expand the menu" : "Collapse the menu"}
      >
        <span className="font-mono">{collapsed ? "»" : "«"}</span>
        {!collapsed && t({ en: "Collapse menu", fr: "Replier le menu", zh: "收起菜单" })}
      </button>
      {!collapsed && (
      <>
      <div className="border-t border-line px-5 py-4">
        <p className="eyebrow !text-[10px]">{t({ en: "Systems", fr: "Systèmes", zh: "系统" })}</p>
        <ul className="mt-2.5 flex flex-col gap-1.5 text-[12px]">
          <SystemLine label={t({ en: "Twin", fr: "Jumeau", zh: "孪生" })} ok={live} detail={live ? "live" : "demo"} />
          <SystemLine label={t({ en: "OpenClaw agents", fr: "Agents OpenClaw", zh: "OpenClaw 智能体" })} ok={live} detail={live ? "MCP" : "offline"} />
        </ul>
      </div>
      <div className="border-t border-line px-3 py-2">
        {ACCOUNT_NAV.map((n) =>
          n.external ? (
            <a key={n.href} href={n.href} target="_blank" rel="noreferrer" className="flex items-center gap-3 px-2.5 py-1.5 text-[12.5px] text-ink-soft hover:text-ink">
              <PixelIcon name={n.icon} size={12} className="text-muted" />
              <span className="flex-1">{t(n.label)}</span>
              <span className="font-mono text-[10px] text-muted">↗</span>
            </a>
          ) : (
            <Link key={n.href} href={n.href} className="flex items-center gap-3 px-2.5 py-1.5 text-[12.5px] text-ink-soft hover:text-ink">
              <PixelIcon name={n.icon} size={12} className="text-muted" />
              {t(n.label)}
            </Link>
          ),
        )}
      </div>
      <div className="flex items-center gap-3 border-t border-line px-5 py-3.5">
        <span className="grid size-7 place-items-center border border-line bg-white font-mono text-[10px] text-acid">{me?.user?.initials ?? "··"}</span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[12.5px] font-medium">{me?.user?.name ?? "Guest"}</p>
          <p className="truncate font-mono text-[10px] text-muted">{me?.user?.email ?? `${me?.org.name ?? "BID"} · ${me?.org.site ?? ""}`}</p>
        </div>
        <button type="button" onClick={signOut} title={t({ en: "Sign out", fr: "Se déconnecter", zh: "退出登录" })} className="p-1 text-muted hover:text-ink">
          <PixelIcon name="exit" size={13} />
        </button>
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
