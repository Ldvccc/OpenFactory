"use client";

import { LiveTwinState } from "@/lib/twinClient";

export default function KpiBar({ state }: { state: LiveTwinState | null }) {
  const k = state?.kpis;
  const lossHigh = (k?.lossSinceOpenIncident ?? 0) > 0;

  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
      <Kpi label="Cadence" value={`${k ? Math.round(k.throughputPerHour) : "–"} / ${k?.nominalPerHour ?? 60} véh/h`} />
      <Kpi label="Véhicules produits" value={`${k?.carsOk ?? 0}`} />
      <Kpi label="Retard vs plan" value={`${k?.delayVsPlanCars ?? 0} véh`} />
      <Kpi label="Taux de défauts" value={`${k?.defectRate?.toFixed(1) ?? "0.0"} %`} />
      <Kpi
        label="Pertes depuis l'incident"
        value={`${(k?.lossSinceOpenIncident ?? 0).toLocaleString("fr-FR")} €`}
        highlight={lossHigh}
      />
    </div>
  );
}

function Kpi({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div
      className={`rounded-xl border p-4 ${
        highlight ? "border-red-500 bg-red-950/40" : "border-slate-700 bg-slate-900/60"
      }`}
    >
      <div className="text-[11px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`text-2xl font-semibold mt-1 ${highlight ? "text-red-400" : "text-slate-100"}`}>{value}</div>
    </div>
  );
}
