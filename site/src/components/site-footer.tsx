"use client";

import Link from "next/link";
import { useT } from "@/lib/i18n";
import { GITHUB_URL } from "./site-header";

export function SiteFooter() {
  const t = useT();
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-4 px-6 py-6 text-[0.8rem] text-muted">
        <span>© 2026 OpenFactory · Claw Hack Shenzhen</span>
        <span className="font-mono text-[0.64rem] tracking-[0.14em] uppercase">
          {t({ fr: "Jumeau numérique × agents OpenClaw", en: "Digital twin × OpenClaw agents", zh: "数字孪生 × OpenClaw 智能体" })}
        </span>
        <span className="flex gap-5">
          <Link href="/docs" className="hover:text-ink">Docs</Link>
          <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="hover:text-ink">GitHub</a>
          <Link href="/contact" className="hover:text-ink">{t({ fr: "Contact", en: "Contact", zh: "联系" })}</Link>
        </span>
      </div>
    </footer>
  );
}
