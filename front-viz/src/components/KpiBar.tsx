"use client";

import { ReactNode } from "react";
import { LiveTwinState } from "@/lib/twinClient";
import { formatEuro } from "@/lib/status";
import SourceBadge from "./SourceBadge";
import { IconAlert, IconCar, IconClock, IconEuro, IconGauge, IconTarget } from "./icons";

export default function KpiBar({ state }: { state: LiveTwinState | null }) {
  const k = state?.kpis;
  const live = state?.source === "live";
  const loss = k?.lossSinceOpenIncident ?? 0;
  const lossHigh = loss > 0;
  const belowNominal = k ? k.throughputPerHour < k.nominalPerHour : false;
  const delay = k?.delayVsPlanCars ?? 0;

  return (
    <div className="flex flex-col gap-1">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-[repeat(5,minmax(0,1fr))_minmax(0,1.5fr)]">
        <Kpi
          icon={<IconGauge />}
          label="Cadence / nominal"
          value={`${k ? Math.round(k.throughputPerHour) : "–"} / ${k?.nominalPerHour ?? 60}`}
          unit="véh/h"
          tone={belowNominal ? "warn" : "ok"}
        />
        <Kpi icon={<IconCar />} label="Véhicules produits" value={`${Math.round(k?.carsOk ?? 0)}`} unit="conformes" />
        <Kpi
          icon={<IconClock />}
          label="Retard vs plan"
          value={`${delay > 0 ? delay.toFixed(Number.isInteger(delay) ? 0 : 1) : 0}`}
          unit="véh"
          tone={delay > 0 ? "warn" : "ok"}
        />
        <Kpi icon={<IconAlert />} label="Taux de défauts" value={`${k?.defectRate?.toFixed(1) ?? "0.0"}`} unit="%" />
        <Kpi icon={<IconTarget />} label="TRS (OEE)" value={k && live ? `${Math.round(k.oeePct)}` : "N/A"} unit={k && live ? "%" : ""} />
        <div
          className={`flex items-center justify-between gap-3 border px-4 py-2 ${
            lossHigh ? "border-red-300 bg-red-50 ring-2 ring-red-200" : "border-slate-200 bg-white"
          }`}
          aria-live="polite"
        >
          <div className="flex items-center gap-3">
            <span className={`flex size-9 items-center justify-center ${lossHigh ? "bg-red-600 text-white" : "bg-slate-100 text-slate-400"}`}>
              <IconEuro className="size-5" />
            </span>
            <div>
              <div className={`font-mono text-[10px] font-semibold uppercase tracking-wider ${lossHigh ? "text-red-700" : "text-slate-500"}`}>
                Pertes depuis l&apos;incident
              </div>
              <div className={`text-3xl font-bold leading-tight tabular-nums ${lossHigh ? "text-red-600" : "text-slate-400"}`}>
                {formatEuro(loss)}
              </div>
            </div>
          </div>
          {lossHigh && (
            <span className="shrink-0 bg-red-600 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-white">Incident ouvert</span>
          )}
        </div>
      </div>
      <p className="flex items-center gap-1.5 text-[10px] text-slate-500">
        <SourceBadge source={live ? "calculated" : "demo"} />
        {live
          ? "KPI calculés par le jumeau à partir de la simulation en cours — valeurs monétaires fictives (config de démo)."
          : "Mode démo : KPI générés localement par le front, aucun jumeau connecté — ne pas présenter comme des mesures."}
      </p>
    </div>
  );
}

function Kpi({ icon, label, value, unit, tone }: { icon: ReactNode; label: string; value: string; unit?: string; tone?: "ok" | "warn" }) {
  return (
    <div className="flex items-center gap-3 border border-slate-200 bg-white px-3 py-2">
      <span className={`flex size-8 shrink-0 items-center justify-center ${tone === "warn" ? "bg-amber-50 text-amber-700" : "bg-[#1c1de6]/8 text-[#1c1de6]"}`}>
        {icon}
      </span>
      <div className="min-w-0">
        <div className="truncate font-mono text-[10px] uppercase tracking-wider text-slate-500">{label}</div>
        <div className="flex items-baseline gap-1.5">
          <span className={`text-xl font-semibold tabular-nums ${tone === "warn" ? "text-amber-700" : "text-slate-900"}`}>{value}</span>
          {unit && <span className="truncate text-xs text-slate-500">{unit}</span>}
        </div>
      </div>
    </div>
  );
}
