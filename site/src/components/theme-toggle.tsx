"use client";

import { useSyncExternalStore } from "react";

// Light / dark switch: a class on <html>, remembered in localStorage (applied before paint in app/layout.tsx).
const subscribe = (cb: () => void) => {
  window.addEventListener("of-theme", cb);
  return () => window.removeEventListener("of-theme", cb);
};
const isDark = () => document.documentElement.classList.contains("dark");

const SUN = [[3,0],[3,1],[0,3],[1,3],[6,3],[7,3],[3,6],[3,7],[2,2],[3,2],[4,2],[2,3],[3,3],[4,3],[2,4],[3,4],[4,4],[1,1],[5,1],[1,5],[5,5]];
const MOON = [[3,0],[4,0],[5,0],[2,1],[3,1],[1,2],[2,2],[1,3],[2,3],[1,4],[2,4],[1,5],[2,5],[3,5],[2,6],[3,6],[4,6],[5,6],[3,7],[4,7]];

export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);
  const toggle = () => {
    const next = !isDark();
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("of.theme", next ? "dark" : "light");
    window.dispatchEvent(new Event("of-theme"));
  };
  return (
    <button type="button" onClick={toggle} aria-label={dark ? "Light theme" : "Dark theme"} className="grid size-9 place-items-center border border-line text-muted transition-colors hover:text-ink">
      <svg width="14" height="14" viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden>
        {(dark ? SUN : MOON).map(([x, y]) => (
          <rect key={`${x}${y}`} x={x} y={y} width={1} height={1} fill="currentColor" />
        ))}
      </svg>
    </button>
  );
}
