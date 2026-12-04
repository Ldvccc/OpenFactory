"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useTwinData } from "@/lib/TwinProvider";
import { PixelIcon, type PixelIconName } from "./Pixel";

const NAV: { href: string; label: string; icon: PixelIconName; hint: string }[] = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard", hint: "vue d'ensemble kpi" },
  { href: "/console", label: "Console", icon: "console", hint: "jumeau demo horloge variables evenements" },
  { href: "/supervision", label: "Supervision", icon: "supervision", hint: "3d 2d decision usine ligne" },
  { href: "/agents", label: "Agents & Alertes", icon: "agents", hint: "openclaw alarmes badges journal" },
];

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3002";

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { state } = useTwinData();
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const q = query.trim().toLowerCase();
  const items = q ? NAV.filter((n) => `${n.label} ${n.hint}`.toLowerCase().includes(q)) : NAV;
  const live = state?.source === "live";
  const openAlerts = state?.incidents.filter((i) => i.status !== "resolved").length ?? 0;

  return (
    <aside className="flex w-[272px] shrink-0 flex-col border-r border-line/80 bg-paper/90 px-5 py-7 backdrop-blur-xl">
      <Link href="/dashboard" className="flex items-center gap-3 px-1">
        <span className="grid size-11 place-items-center rounded-2xl bg-ink text-acid shadow-[0_6px_16px_-6px_rgb(23_21_15/0.6)] ring-1 ring-white/40">
          <PixelIcon name="factory" size={22} />
        </span>
        <span className="text-[19px] font-semibold tracking-tight">
          OpenFactory<span className="text-muted/70">.app</span>
        </span>
      </Link>

      <form
        className="mt-6 flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2.5 shadow-[0_1px_2px_rgb(23_21_15/0.04)] focus-within:border-ink/30"
        onSubmit={(e) => {
          e.preventDefault();
          if (items[0]) {
            router.push(items[0].href);
            setQuery("");
            searchRef.current?.blur();
          }
        }}
      >
        <PixelIcon name="search" size={14} className="text-muted" />
        <input
          ref={searchRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher"
          aria-label="Rechercher une page"
          className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
        />
        <kbd className="rounded-md bg-paper px-1.5 py-0.5 font-mono text-[11px] text-muted">⌘</kbd>
        <kbd className="rounded-md bg-paper px-1.5 py-0.5 font-mono text-[11px] text-muted">K</kbd>
      </form>

      <div className="-mx-5 mt-6 border-t border-line/80" />

      <p className="eyebrow mt-6 px-1">Pilotage</p>
      <nav className="mt-3 flex flex-col gap-1">
        {items.map((n) => {
          const active = pathname.startsWith(n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              aria-current={active ? "page" : undefined}
              className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] transition-colors ${
                active
                  ? "bg-white font-medium text-ink shadow-[0_1px_3px_rgb(23_21_15/0.08)] ring-1 ring-line"
                  : "text-muted hover:bg-white/60 hover:text-ink"
              }`}
            >
              <PixelIcon name={n.icon} size={16} className={active ? "text-ink" : "text-muted group-hover:text-ink"} />
              <span className="flex-1">{n.label}</span>
              {n.href === "/agents" && openAlerts > 0 && (
                <span className="rounded-md bg-ember px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">{openAlerts}</span>
              )}
            </Link>
          );
        })}
        {items.length === 0 && <p className="px-3 py-2 text-sm text-muted">Aucune page.</p>}
      </nav>

      <p className="eyebrow mt-8 px-1">Systèmes</p>
      <ul className="mt-3 flex flex-col gap-2 px-1 text-[13px]">
        <SystemLine label="Jumeau numérique" ok={live} detail={live ? "en direct" : "mode démo"} />
        <SystemLine label="Agents" ok={live} detail={live ? "MCP branché" : "hors ligne"} />
      </ul>

      <div className="mt-auto flex items-center gap-3 rounded-xl border border-line bg-white/70 px-3 py-2.5">
        <span className="grid size-8 place-items-center rounded-lg bg-acid text-ink">
          <PixelIcon name="agents" size={14} />
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[13px] font-medium">Espace démo</p>
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted">Claw Hack · Shenzhen</p>
        </div>
        <a href={SITE_URL} title="Quitter vers le site" className="rounded-md p-1.5 text-muted hover:bg-paper hover:text-ink">
          <PixelIcon name="exit" size={14} />
        </a>
      </div>
    </aside>
  );
}

function SystemLine({ label, ok, detail }: { label: string; ok: boolean; detail: string }) {
  return (
    <li className="flex items-center gap-2">
      <span className={`size-2 ${ok ? "bg-acid shadow-[0_0_0_2px_rgb(196_240_59/0.25)]" : "bg-muted/50"}`} />
      <span className="flex-1 text-ink-soft">{label}</span>
      <span className="font-mono text-[11px] text-muted">{detail}</span>
    </li>
  );
}
