"use client";

// Fiche individuelle d'une machine : identité, statut, indicateurs pertinents (variables que le
// jumeau expose pour cette machine), historique des mesures, anomalies, prévisions et impact.
// Les KPI affichés sont ceux réellement disponibles : rien n'est ajouté pour « remplir » la fiche.

import { useEffect, useMemo, useState } from "react";
import { fetchHistory, LiveTwinState, LiveVariable } from "@/lib/twinClient";
import {
  MACHINE_STATUS_COLOR,
  MACHINE_STATUS_LABEL,
  machineLabel,
  machineSpec,
  machineStatus,
  machineVariables,
} from "@/lib/machines";
import { STATIONS } from "@/lib/stations";
import { formatEuro } from "@/lib/status";
import { formatThreshold, formatValue, numericThresholds, VAR_STATUS_CLASS, VAR_STATUS_LABEL } from "@/lib/format";
import SourceBadge from "./SourceBadge";
import TimeSeriesChart from "./TimeSeriesChart";
import FactoryNetReference from "./FactoryNetReference";
import { IconAlert, IconChart, IconX } from "./icons";

interface Props {
  state: LiveTwinState | null;
  stationId: string;
  machineId: string;
  onBack: () => void;
  onClose: () => void;
}

const STATUS_RANK: Record<string, number> = { critical: 0, warning: 1, normal: 2, unknown: 3 };
const MAX_TILES = 6;
const MAX_CHARTS = 3;

export default function MachinePanel({ state, stationId, machineId, onBack, onClose }: Props) {
  const spec = machineSpec(stationId, machineId);
  const station = STATIONS.find((s) => s.id === stationId);
  const vars = machineVariables(state, stationId, machineId);
  const status = machineStatus(state, stationId, machineId);
  const live = state?.stations[stationId];
  const isLive = state?.source === "live";

  // Indicateurs : variables analogiques, anomalies d'abord, puis priorité du jumeau (P1 avant P2).
  const analog = useMemo(
    () =>
      vars
        .filter((v) => v.type === "analog")
        .sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || prio(a) - prio(b)),
    [vars],
  );
  const tiles = analog.slice(0, MAX_TILES);
  const chartVars = analog.slice(0, MAX_CHARTS);
  const signals = vars.filter((v) => v.type !== "analog");

  const alarms = (state?.alarms ?? []).filter((a) => a.variables.some((id) => vars.some((v) => v.id === id)));
  const forecasts = (state?.forecasts ?? []).filter((f) => vars.some((v) => v.id === f.variable));
  const openAlarm = alarms.find((a) => a.status !== "resolved");

  if (!spec || !station) return null;

  return (
    <div className="flex flex-col gap-4 text-sm">
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <button type="button" onClick={onBack} className="font-mono text-[10px] uppercase tracking-wide text-[#c4f03b] hover:underline">
            ← {station.order}. {station.name}
          </button>
          <h2 className="mt-0.5 text-lg font-semibold leading-tight text-slate-900">{machineLabel(state, spec)}</h2>
          <p className="text-xs text-slate-500">
            {spec.type} · <span className="font-mono">{stationId}.{machineId}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 border border-slate-200 p-1 text-slate-500 hover:bg-slate-50"
          aria-label="Fermer la fiche machine"
        >
          <IconX />
        </button>
      </header>

      <div className="flex items-center justify-between border px-3 py-2" style={{ borderColor: MACHINE_STATUS_COLOR[status] }}>
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: MACHINE_STATUS_COLOR[status] }} />
          <span className="font-semibold text-slate-900">{MACHINE_STATUS_LABEL[status]}</span>
          <span className="text-xs text-slate-500">
            {status === "unknown"
              ? isLive
                ? "aucune variable exposée pour cet équipement"
                : "jumeau non connecté"
              : "pire statut des variables de l'équipement"}
          </span>
        </div>
        <SourceBadge source={status === "unknown" ? "na" : "simulation"} />
      </div>

      {!isLive && (
        <p className="border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          Mode démo : les mesures de cet équipement sont N/A tant que le jumeau n&apos;est pas connecté.
        </p>
      )}

      {tiles.length > 0 && (
        <Section title="Indicateurs" right={<SourceBadge source="simulation" />}>
          <div className="grid grid-cols-2 gap-2">
            {tiles.map((v) => (
              <Tile key={v.id} v={v} />
            ))}
          </div>
        </Section>
      )}

      {chartVars.length > 0 && (
        <Section title="Historique des mesures (60 dernières minutes simulées)" right={<SourceBadge source="simulation" />}>
          <div className="space-y-3">
            {chartVars.map((v) => (
              <HistoryChart key={v.id} v={v} minute={state?.t ?? 0} />
            ))}
          </div>
        </Section>
      )}

      {signals.length > 0 && (
        <Section title="États et signaux" right={<SourceBadge source="simulation" />}>
          <table className="w-full text-[11px]">
            <tbody>
              {signals.map((v) => (
                <tr key={v.id} className="border-t border-slate-100" title={v.id}>
                  <td className="py-0.5 pr-1 font-mono text-slate-400">{v.tag}</td>
                  <td className="py-0.5 text-slate-700">
                    {v.label}
                    {v.safety && <span className="ml-1 font-mono text-[9px] uppercase text-red-600">sécurité</span>}
                  </td>
                  <td className={`py-0.5 text-right tabular-nums ${VAR_STATUS_CLASS[v.status]}`}>{formatValue(v)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      <Section title="Anomalies détectées">
        {alarms.length === 0 && forecasts.length === 0 ? (
          <p className="text-xs text-slate-500">
            {isLive ? "Aucune alarme ni pré-alerte du jumeau sur les variables de cet équipement." : "N/A en mode démo."}
          </p>
        ) : (
          <ul className="space-y-1.5">
            {alarms.map((a) => (
              <li
                key={a.id}
                className={`border px-3 py-2 text-xs ${a.status === "resolved" ? "border-slate-200" : a.severity === "critical" ? "border-red-300 bg-red-50" : "border-amber-300 bg-amber-50"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1 font-semibold text-slate-900">
                    <IconAlert className="size-3.5" /> {a.title}
                  </span>
                  <SourceBadge source="simulation" />
                </div>
                <div className="text-slate-600">
                  {a.id} · {a.severity} · levée à t = {a.raisedAt} min
                  {a.resolvedAt != null ? ` · résolue à t = ${a.resolvedAt}` : " · ouverte"}
                  {a.ownerRole ? ` · ${a.ownerRole}` : ""}
                </div>
                <div className="font-mono text-[10px] text-slate-400">{a.variables.join(", ")}</div>
              </li>
            ))}
            {forecasts.map((f) => (
              <li key={`${f.variable}-${f.at_min}`} className="border border-blue-200 bg-blue-50 px-3 py-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-blue-900">Pré-alerte : seuil {f.level} dans ~{f.eta_min} min</span>
                  <SourceBadge source="calculated" />
                </div>
                <p className="text-slate-700">{f.text}</p>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Impact sur la production" right={<SourceBadge source={isLive ? "calculated" : "na"} />}>
        {live && isLive ? (
          <dl className="grid grid-cols-2 gap-2 text-xs">
            <Kv label="Débit du poste" value={`${Math.round(live.throughputVph)} / ${Math.round(live.capacityVph ?? station.capacityVph)} véh/h`} />
            <Kv label="Santé du poste" value={live.healthPct != null ? `${Math.round(live.healthPct)} %` : "N/A"} />
            <Kv label="Disponibilité" value={live.availabilityPct != null ? `${Math.round(live.availabilityPct)} %` : "N/A"} />
            <Kv label="Charge" value={live.loadPct != null ? `${Math.round(live.loadPct)} %` : "N/A"} />
            {openAlarm && <Kv label="Pertes depuis l'incident (ligne)" value={formatEuro(state?.kpis.lossSinceOpenIncident ?? 0)} strong />}
            {live.downReason && <Kv label="Arrêt" value={live.downReason} strong />}
          </dl>
        ) : (
          <p className="text-xs text-slate-500">N/A : impact calculé par le jumeau uniquement.</p>
        )}
      </Section>

      {spec.factorynet && (
        <Section title="Référence réelle (FactoryNet)" right={<SourceBadge source="factorynet" />}>
          <FactoryNetReference subset={spec.factorynet} />
        </Section>
      )}
    </div>
  );
}

function prio(v: LiveVariable): number {
  return (v as LiveVariable & { prio?: number }).prio ?? 2;
}

function Tile({ v }: { v: LiveVariable }) {
  const color = v.status === "critical" ? "#dc2626" : v.status === "warning" ? "#ea8c00" : "#e2e8f0";
  return (
    <div className="border border-slate-200 bg-white px-2.5 py-1.5" style={{ borderLeft: `3px solid ${color}` }} title={v.id}>
      <div className="flex items-center justify-between gap-1">
        <span className="truncate text-[10px] uppercase tracking-wide text-slate-500">{v.label}</span>
        <span className="font-mono text-[9px] text-slate-400">{v.tag}</span>
      </div>
      <div className={`text-base tabular-nums ${VAR_STATUS_CLASS[v.status]}`}>{formatValue(v)}</div>
      <div className="flex justify-between text-[10px] text-slate-400">
        <span>{VAR_STATUS_LABEL[v.status]}</span>
        <span>{formatThreshold(v)}</span>
      </div>
    </div>
  );
}

/** Courbe d'une variable : `GET /history/{variable}`, rafraîchie à chaque nouvelle minute simulée. */
function HistoryChart({ v, minute }: { v: LiveVariable; minute: number }) {
  const [points, setPoints] = useState<{ x: number; y: number }[] | null>(null);
  useEffect(() => {
    let active = true;
    fetchHistory(v.id, 60).then((h) => {
      if (!active) return;
      setPoints(
        h
          ? h.points.filter((p) => typeof p.value === "number").map((p) => ({ x: p.min, y: p.value as number }))
          : [],
      );
    });
    return () => {
      active = false;
    };
  }, [v.id, minute]);
  const { warn, crit } = numericThresholds(v);
  return (
    <div>
      <div className="mb-0.5 flex items-center justify-between text-[11px]">
        <span className="flex items-center gap-1 text-slate-700">
          <IconChart className="size-3.5 text-slate-400" />
          {v.label}
        </span>
        <span className="font-mono text-[10px] text-slate-400">{v.tag}</span>
      </div>
      {points == null ? (
        <div className="h-16 animate-pulse bg-slate-100" />
      ) : points.length === 0 ? (
        <p className="text-[11px] text-slate-400">Historique N/A</p>
      ) : (
        <TimeSeriesChart series={[{ label: v.label, color: "#c4f03b", points }]} unit={v.unit} warn={warn} crit={crit} />
      )}
    </div>
  );
}

function Section({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <h3 className="font-mono text-[10px] uppercase tracking-wider text-slate-500">{title}</h3>
        {right}
      </div>
      {children}
    </section>
  );
}

function Kv({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="border border-slate-200 bg-slate-50 px-2 py-1">
      <dt className="text-[10px] uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className={`tabular-nums ${strong ? "font-semibold text-red-700" : "text-slate-900"}`}>{value}</dd>
    </div>
  );
}
