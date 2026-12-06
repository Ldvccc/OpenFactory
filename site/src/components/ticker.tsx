"use client";

import { useEffect, useRef, useState } from "react";

// Number ticker (Magic UI style): eases from the previous value to the new one, so live counters roll.
export function useTicker(target: number | null | undefined, ms = 900): number | null {
  const [value, setValue] = useState<number | null>(target ?? null);
  const from = useRef<number>(0);
  useEffect(() => {
    if (target == null) return;
    // Reduced motion: jump straight to the value (still set from the animation frame, not the effect body).
    const dur = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : ms;
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - k, 3);
      setValue(a + (target - a) * eased);
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return value;
}
