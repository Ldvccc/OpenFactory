"use client";

import { useEffect, useRef, useState } from "react";
import { LANGS, useLang } from "@/lib/i18n";
import { Pixel } from "./pixel";

export function LangSwitch() {
  const { lang, setLang } = useLang();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, []);

  const current = LANGS.find((l) => l.id === lang)!;
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Langue / Language / 语言"
        className="flex items-center gap-2 border border-line px-3 py-2.5 font-mono text-[0.72rem] text-ink-soft transition-colors hover:border-ink/40 hover:text-ink"
      >
        <Pixel name="planet" size={14} className="text-acid" />
        {current.short}
      </button>
      {open && (
        <ul role="listbox" className="absolute right-0 top-full z-50 mt-1 min-w-[150px] border border-line bg-paper py-1 shadow-2xl">
          {LANGS.map((l) => (
            <li key={l.id}>
              <button
                type="button"
                role="option"
                aria-selected={l.id === lang}
                onClick={() => {
                  setLang(l.id);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between px-3 py-2 text-left text-[0.85rem] hover:bg-card ${l.id === lang ? "text-ink" : "text-ink-soft"}`}
              >
                {l.label}
                <span className="font-mono text-[0.65rem] text-muted">{l.id === lang ? "●" : l.short}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
