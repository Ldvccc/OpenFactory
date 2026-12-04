"use client";

import { useTwinData } from "@/lib/TwinProvider";

/** Simulated clock shown on the landscape, above the app panel. */
export default function SimClock() {
  const { state } = useTwinData();
  if (!state) return null;
  const c = state.clock;
  const status = c?.onBreak ? "PAUSE ÉQUIPE" : c?.paused ? (c.pauseReason === "auto" ? "AGENT EN ANALYSE" : "EN PAUSE") : "EN MARCHE";
  return (
    <p className="font-pixel text-[11px] tracking-wider text-white/85 [text-shadow:0_1px_0_rgb(0_0_0/0.5)]">
      SIM T+{String(state.t).padStart(3, "0")} MIN · ×{c?.speed ?? 1} · {status}
    </p>
  );
}
