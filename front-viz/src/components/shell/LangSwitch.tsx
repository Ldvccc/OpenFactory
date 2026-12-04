"use client";

import { LANGS, useLang } from "@/lib/i18n";

// EN / FR / 中文 switch, next to the theme toggle.
export default function LangSwitch() {
  const { lang, setLang } = useLang();
  return (
    <div role="group" aria-label="Language" className="flex border border-line bg-paper">
      {LANGS.map((l) => (
        <button
          key={l.id}
          type="button"
          onClick={() => setLang(l.id)}
          aria-pressed={lang === l.id}
          title={l.label}
          className={`h-8 px-2.5 font-mono text-[11px] ${lang === l.id ? "bg-acid text-on-acid" : "text-muted hover:text-ink"}`}
        >
          {l.short}
        </button>
      ))}
    </div>
  );
}
