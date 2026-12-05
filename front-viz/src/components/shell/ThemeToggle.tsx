"use client";

import { useSyncExternalStore } from "react";

// Light / dark switch: a class on <html>, remembered in localStorage (see the inline script in app/layout.tsx).
const subscribe = (cb: () => void) => {
  window.addEventListener("of-theme", cb);
  return () => window.removeEventListener("of-theme", cb);
};
const isDark = () => document.documentElement.classList.contains("dark");

/** Switches between light and dark (also used by the search box). */
export function toggleTheme() {
  const next = !isDark();
  document.documentElement.classList.toggle("dark", next);
  try {
    localStorage.setItem("of.theme", next ? "dark" : "light");
  } catch {}
  window.dispatchEvent(new Event("of-theme"));
}

/** Current theme, kept in sync with every toggle. */
export const useDarkTheme = () => useSyncExternalStore(subscribe, isDark, () => false);

export default function ThemeToggle() {
  const dark = useDarkTheme();
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      title={dark ? "Light theme" : "Dark theme"}
      className="grid size-8 place-items-center border border-line bg-paper text-muted hover:text-ink"
    >
      <svg width="14" height="14" viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden>
        {dark
          ? [[3,0],[3,1],[0,3],[1,3],[6,3],[7,3],[3,6],[3,7],[2,2],[3,2],[4,2],[2,3],[3,3],[4,3],[2,4],[3,4],[4,4],[1,1],[5,1],[1,5],[5,5]].map(([x, y]) => <rect key={`${x}${y}`} x={x} y={y} width={1} height={1} fill="currentColor" />)
          : [[3,0],[4,0],[5,0],[2,1],[3,1],[1,2],[2,2],[1,3],[2,3],[1,4],[2,4],[1,5],[2,5],[3,5],[2,6],[3,6],[4,6],[5,6],[3,7],[4,7]].map(([x, y]) => <rect key={`${x}${y}`} x={x} y={y} width={1} height={1} fill="currentColor" />)}
      </svg>
    </button>
  );
}
