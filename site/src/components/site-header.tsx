"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/lib/i18n";
import { ArrowUpRight } from "./icons";
import { LangSwitch } from "./lang-switch";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";

export const GITHUB_URL = "https://github.com/Ldvccc/OpenFactory";

export function SiteHeader() {
  const t = useT();
  const path = usePathname();
  const links = [
    { href: "/docs", label: t({ fr: "Docs", en: "Docs", zh: "文档" }) },
    { href: "/team", label: t({ fr: "Équipe", en: "Team", zh: "团队" }) },
    { href: GITHUB_URL, label: "GitHub", external: true },
  ];
  return (
    <header className="relative z-40 border-b border-line bg-canvas/80 backdrop-blur">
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
          <ThemeToggle />
          <Link href="/signin" className="group flex items-center gap-1.5 bg-acid px-4 py-2.5 font-medium text-white transition-colors hover:bg-acid/85">
            {t({ fr: "Se connecter", en: "Sign in", zh: "登录" })} <ArrowUpRight className="size-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Link>
        </div>
      </nav>
    </header>
  );
}
