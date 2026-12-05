"use client";

import { createContext, useCallback, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react";

// Three languages, picked with the planet switcher and kept in localStorage. No routing change:
// the server renders English (like the web app), the client switches right after hydration.
export const LANGS = [
  { id: "fr", label: "Français", short: "FR" },
  { id: "en", label: "English", short: "EN" },
  { id: "zh", label: "中文", short: "中文" },
] as const;
export type Lang = (typeof LANGS)[number]["id"];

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

export function useLang() {
  return useContext(LangContext);
}

/** Pick the string for the current language. */
export function useT() {
  const { lang } = useLang();
  return <T,>(v: { fr: T; en: T; zh: T }) => v[lang];
}
