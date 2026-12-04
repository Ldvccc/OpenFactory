"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/lib/i18n";
import { ArrowUpRight } from "./icons";
import { LangSwitch } from "./lang-switch";
import { Logo } from "./logo";

export const GITHUB_URL = "https://github.com/Ldvccc/OpenFactory";

export function SiteHeader() {
  const t = useT();
  const path = usePathname();
  const links = [
    { href: "/#product", label: t({ fr: "Produit", en: "Product", zh: "产品" }) },
    { href: "/docs", label: t({ fr: "Docs", en: "Docs", zh: "文档" }) },
    { href: GITHUB_URL, label: "GitHub", external: true },
  ];
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-canvas/85 backdrop-blur">
      <nav className="mx-auto flex h-16 max-w-[1240px] items-center gap-8 px-6">
        <Logo />
        <ul className="hidden items-center gap-6 text-[0.88rem] text-ink-soft md:flex">
          {links.map((l) => (
            <li key={l.href}>
              {l.external ? (
                <a href={l.href} target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:text-ink">
                  {l.label} <ArrowUpRight className="size-3" />
                </a>
              ) : (
                <Link href={l.href} className={`hover:text-ink ${path === l.href ? "text-ink" : ""}`}>
                  {l.label}
                </Link>
              )}
            </li>
          ))}
        </ul>
        <div className="ml-auto flex items-center gap-2 text-[0.88rem]">
          <LangSwitch />
          <Link href="/contact" className="hidden border border-line px-4 py-2.5 text-ink-soft transition-colors hover:border-ink/40 hover:text-ink sm:block">
            {t({ fr: "Parler à un ingénieur", en: "Talk to an engineer", zh: "联系工程师" })}
          </Link>
          <Link href="/signin" className="flex items-center gap-1.5 bg-acid px-4 py-2.5 font-medium text-canvas transition-colors hover:bg-acid/85">
            {t({ fr: "Ouvrir la démo", en: "Open the demo", zh: "打开演示" })} <ArrowUpRight className="size-3.5" />
          </Link>
        </div>
      </nav>
    </header>
  );
}
