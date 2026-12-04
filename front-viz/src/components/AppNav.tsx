"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const PAGES = [
  { href: "/", label: "Synoptique" },
  { href: "/backend", label: "Backend" },
  { href: "/planning", label: "Planification" },
];

/** Bascule entre les pages de l'écran unique (même lien, même jumeau). */
export default function AppNav() {
  const path = usePathname();
  return (
    <nav className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5" aria-label="Pages">
      {PAGES.map((p) => {
        const active = p.href === "/" ? path === "/" : path?.startsWith(p.href);
        return (
          <Link
            key={p.href}
            href={p.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-md px-3 py-1 text-xs font-medium ${
              active ? "bg-slate-900 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {p.label}
          </Link>
        );
      })}
    </nav>
  );
}
