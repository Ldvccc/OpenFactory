"use client";

import { createContext, useCallback, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react";

// English by default, French and Chinese on demand. Kept in localStorage (same key as the website,
// so a visitor who picked French there lands in French here). No routing change.
export const LANGS = [
  { id: "en", short: "EN", label: "English" },
  { id: "fr", short: "FR", label: "Français" },
  { id: "zh", short: "中文", label: "中文" },
] as const;
export type Lang = (typeof LANGS)[number]["id"];
export type Text = { en: string; fr: string; zh: string };

const KEY = "of.lang";
const EVENT = "of-lang";

function read(): Lang {
  const v = typeof window === "undefined" ? null : localStorage.getItem(KEY);
  return v === "fr" || v === "zh" ? v : "en";
}
function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

const LangContext = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: "en", setLang: () => {} });

export function LangProvider({ children }: { children: ReactNode }) {
  const lang = useSyncExternalStore(subscribe, read, () => "en" as Lang);
  const setLang = useCallback((l: Lang) => {
    localStorage.setItem(KEY, l);
    window.dispatchEvent(new Event(EVENT));
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang === "zh" ? "zh-CN" : lang;
  }, [lang]);
  return <LangContext.Provider value={{ lang, setLang }}>{children}</LangContext.Provider>;
}

export const useLang = () => useContext(LangContext);

/** Pick the string for the current language: t({ en, fr, zh }). */
export function useT() {
  const { lang } = useLang();
  return useCallback(<T,>(v: { en: T; fr: T; zh: T }) => v[lang], [lang]);
}
