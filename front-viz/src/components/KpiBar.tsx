"use client";

import { LiveTwinState } from "@/lib/twinClient";
import { formatEuro } from "@/lib/status";

export default function KpiBar({ state }: { state: LiveTwinState | null }) {
  const k = state?.kpis;
  const loss = k?.lossSinceOpenIncident ?? 0;
  const lossHigh = loss > 0;
  const belowNominal = k ? k.throughputPerHour < k.nominalPerHour : false;

  return (
    <div className="flex flex-col gap-1">
      <div className="grid grid-cols-2 md:grid-cols-[repeat(4,minmax(0,1fr))_minmax(0,1.4fr)] gap-2">
        <Kpi
          label="Cadence / nominal"
          value={`${k ? Math.round(k.throughputPerHour) : "–"} / ${k?.nominalPerHour ?? 60}`}
          unit="véh/h"
          warn={belowNominal}
        />
        <Kpi label="Véhicules produits" value={`${k?.carsOk ?? 0}`} unit={k?.carsRejected ? `${k.carsRejected} rebutés` : "conformes"} />
        <Kpi label="Retard vs plan" value={`${k?.delayVsPlanCars ?? 0}`} unit="véh" warn={(k?.delayVsPlanCars ?? 0) > 0} />
        <Kpi label="Taux de défauts" value={`${k?.defectRate?.toFixed(1) ?? "0.0"}`} unit="%" />
        <div
          className={`rounded-lg border px-4 py-2 flex items-center justify-between gap-3 ${
            lossHigh ? "border-red-300 bg-red-50 ring-2 ring-red-200" : "border-slate-200 bg-white"
          }`}
          aria-live="polite"
        >
          <div>
            <div className={`text-[11px] font-semibold uppercase tracking-wide ${lossHigh ? "text-red-700" : "text-slate-500"}`}>
              Pertes depuis l&apos;incident
            </div>
            <div className={`text-3xl font-bold tabular-nums leading-tight ${lossHigh ? "text-red-600" : "text-slate-400"}`}>
              {formatEuro(loss)}
            </div>
          </div>
          {lossHigh && (
            <span className="shrink-0 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-semibold uppercase text-white">
              Incident ouvert
            </span>
          )}
        </div>
      </div>
      <p className="text-[10px] text-slate-500">
        {state?.source === "live"
          ? "KPI calculés par le jumeau à partir de la simulation en cours — valeurs monétaires fictives (config de démo)."
          : "Mode démo : KPI générés localement par le front, aucun jumeau connecté — ne pas présenter comme des mesures."}
      </p>
    </div>
  );
}

function Kpi({ label, value, unit, warn }: { label: string; value: string; unit?: string; warn?: boolean }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
      <div className="text-[11px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className="flex items-baseline gap-1.5">
        <span className={`text-2xl font-semibold tabular-nums ${warn ? "text-amber-600" : "text-slate-900"}`}>{value}</span>
        {unit && <span className="text-xs text-slate-500">{unit}</span>}
      </div>
    </div>
  );
}
