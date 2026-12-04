"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useTwinData } from "@/lib/TwinProvider";
import { ALL_NAV } from "./nav";
import { PixelIcon } from "./Pixel";
import ThemeToggle from "./ThemeToggle";
import LangSwitch from "./LangSwitch";
import { useT } from "@/lib/i18n";

export default function TopBar() {
  const pathname = usePathname();
  const router = useRouter();
  const t = useT();
  const { state } = useTwinData();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const q = query.trim().toLowerCase();
  const results = q ? ALL_NAV.filter((n) => `${n.label.en} ${n.label.fr} ${n.label.zh} ${n.hint}`.toLowerCase().includes(q)) : [];
  const current = ALL_NAV.find((n) => !n.external && pathname.startsWith(n.href.split("#")[0]));
  const c = state?.clock;
  const status = c?.onBreak ? "shift break" : c?.paused ? (c.pauseReason === "auto" ? "agent analysing" : "paused") : "running";

  const go = (href: string, external?: boolean) => {
    setQuery("");
    setOpen(false);
    ref.current?.blur();
    if (external) window.open(href, "_blank");
    else router.push(href);
  };

  return (
    <header className="flex h-14 shrink-0 items-center gap-4 border-b border-line bg-canvas px-6">
      <p className="text-[13px] text-muted">
        BID <span className="px-1 text-line">/</span>
        <span className="text-ink">{current ? t(current.label) : "Web app"}</span>
      </p>

      <div className="relative ml-auto w-full max-w-sm">
        <form
          className="flex items-center gap-2 border border-line bg-paper px-3 py-1.5 focus-within:border-ink/40"
          onSubmit={(e) => {
            e.preventDefault();
            if (results[0]) go(results[0].href, results[0].external);
          }}
        >
          <PixelIcon name="search" size={12} className="text-muted" />
          <input
            ref={ref}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onBlur={() => setTimeout(() => setOpen(false), 120)}
            placeholder="Search a page or a tool…"
            aria-label="Search"
            className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted"
          />
          <kbd className="border border-line px-1.5 font-mono text-[10px] text-muted">⌘K</kbd>
        </form>
        {open && results.length > 0 && (
          <ul className="absolute inset-x-0 top-full z-50 mt-1 border border-line bg-paper py-1 shadow-2xl">
            {results.map((r) => (
              <li key={r.href}>
                <button
                  type="button"
                  onMouseDown={() => go(r.href, r.external)}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] hover:bg-white"
                >
                  <PixelIcon name={r.icon} size={12} className="text-muted" />
                  {t(r.label)}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {state && (
        <p className="hidden items-center gap-2 font-mono text-[11px] text-muted lg:flex">
          <span className={`size-1.5 ${c?.paused ? "bg-amber-500" : "bg-acid"}`} />
          T+{String(state.t).padStart(3, "0")} min · ×{c?.speed ?? 1} · {status}
        </p>
      )}
      <LangSwitch />
      <ThemeToggle />
    </header>
  );
}
