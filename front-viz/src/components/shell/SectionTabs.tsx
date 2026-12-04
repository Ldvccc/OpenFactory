"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActive, SECTION_TABS } from "./nav";

/** Tabs of the current section (Supervision, Console), shown under the top bar. */
export default function SectionTabs() {
  const pathname = usePathname();
  const group = SECTION_TABS.find((g) => g.match.some((m) => pathname === m || pathname.startsWith(`${m}/`)));
  if (!group) return null;
  return (
    <nav className="flex shrink-0 gap-1 border-b border-line bg-canvas px-6" aria-label="Section">
      {group.tabs.map((t) => {
        const active = isActive(pathname, t);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-2.5 text-[13px] font-medium ${active ? "border-acid text-ink" : "border-transparent text-muted hover:text-ink"}`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
