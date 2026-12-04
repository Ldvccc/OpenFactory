"use client";

import { useEffect, useState } from "react";
import FactorySynoptic from "@/components/FactorySynoptic";
import StationPanel from "@/components/StationPanel";
import KpiBar from "@/components/KpiBar";
import { fetchTwinState, LiveTwinState } from "@/lib/twinClient";

export default function Home() {
  const [state, setState] = useState<LiveTwinState | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const tick = async () => {
      const s = await fetchTwinState();
      if (active) setState(s);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  return (
    <main className="min-h-screen bg-slate-950 p-6 flex flex-col gap-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-100">Open Factory — Jumeau numérique</h1>
          <p className="text-xs text-slate-500">Hackathon OpenClaw · visualisation (Mathieu)</p>
        </div>
        <span
          className={`text-xs px-3 py-1 rounded-full ${
            state?.source === "live" ? "bg-green-900/50 text-green-400" : "bg-amber-900/50 text-amber-400"
          }`}
        >
          {state?.source === "live" ? "● Jumeau connecté" : "● Mode démo"}
        </span>
      </header>

      <KpiBar state={state} />

      <div className="grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-6">
        <div className="rounded-xl border border-slate-800 bg-slate-900/30 p-4 overflow-x-auto">
          <FactorySynoptic state={state} selectedId={selected} onSelect={setSelected} />
        </div>
        <StationPanel stationId={selected} state={state} />
      </div>
    </main>
  );
}
