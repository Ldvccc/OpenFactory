"use client";

// Surimpression discrète de la vue extérieure : mêmes indicateurs globaux que la barre de KPI
// (aucun nouveau chiffre), et entrée dans l'usine.

import { LiveTwinState } from "@/lib/twinClient";
import { STATIONS } from "@/lib/stations";
import { stationVisual, VISUAL_COLOR, VisualStatus } from "@/lib/status";
import SourceBadge from "./SourceBadge";
import { IconArrowRight } from "./icons";

const RANK: Record<VisualStatus, number> = { ok: 0, stopped: 1, warning: 2, fault: 3 };
const GLOBAL_LABEL: Record<VisualStatus, string> = {
  ok: "Fonctionnement normal",
  stopped: "Arrêt / indisponible",
  warning: "Ralentissement / alerte",
  fault: "Panne / anomalie",
};

export default function ExteriorOverlay({ state, onEnter }: { state: LiveTwinState | null; onEnter: () => void }) {
  const live = state?.source === "live";
  const k = state?.kpis;
  const visuals = STATIONS.map((s) => stationVisual(s.id, state).status);
  const worst = visuals.reduce<VisualStatus>((w, v) => (RANK[v] > RANK[w] ? v : w), "ok");
  const affected = visuals.filter((v) => v !== "ok").length;
  const openAlarms = live ? (state?.alarms ?? []).filter((a) => a.status !== "resolved").length : null;

  return (
    <>
      <div className="pointer-events-none absolute bottom-3 left-3 z-30 flex max-w-[calc(100%-1.5rem)] flex-wrap items-stretch gap-2">
        <Indicator label="Production" source={live ? "calculated" : "demo"}>
          {k ? `${Math.round(k.carsOk)} véh · ${Math.round(k.throughputPerHour)} / ${k.nominalPerHour} véh/h` : "N/A"}
        </Indicator>
        <Indicator label="Statut général" source={live ? "simulation" : "demo"}>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: VISUAL_COLOR[worst] }} />
            {GLOBAL_LABEL[worst]}
            {affected > 0 && <span className="text-slate-500">· {affected} poste(s)</span>}
          </span>
        </Indicator>
        <Indicator label="Alarmes actives" source={live ? "simulation" : "na"}>
          {openAlarms == null ? "N/A" : openAlarms}
        </Indicator>
      </div>

      <div className="pointer-events-none absolute right-3 top-14 z-30 sm:bottom-3 sm:top-auto">
        <button
          type="button"
          onClick={onEnter}
          className="pointer-events-auto flex items-center gap-2 bg-[#1f2a44] px-4 py-2 text-sm font-medium text-white shadow-lg transition-colors hover:bg-[#2a9d8f]"
        >
          Entrer dans l&apos;usine <IconArrowRight className="size-4" />
        </button>
      </div>
      <p className="pointer-events-none absolute right-3 top-3 z-30 hidden bg-white/80 px-2 py-1 text-[11px] text-slate-600 sm:block">
        Cliquez sur le bâtiment pour entrer · glisser pour tourner, molette pour zoomer
      </p>
    </>
  );
}

function Indicator({ label, source, children }: { label: string; source: "calculated" | "simulation" | "demo" | "na"; children: React.ReactNode }) {
  return (
    <div className="border border-slate-200 bg-white/90 px-3 py-1.5 shadow-sm backdrop-blur">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">{label}</span>
        <SourceBadge source={source} />
      </div>
      <div className="text-sm font-semibold tabular-nums text-[#1f2a44]">{children}</div>
    </div>
  );
}
