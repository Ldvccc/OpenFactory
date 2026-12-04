"use client";

import { STATIONS } from "@/lib/stations";
import {
  ActionCatalogue,
  incidentStationId,
  LiveMachine,
  LiveTwinState,
  LiveVariable,
  TwinDataset,
  TwinEvent,
} from "@/lib/twinClient";
import { EquipmentCard, RealDataBadge } from "./EquipmentCard";
import {
  formatEuro,
  INCIDENT_LABEL,
  INCIDENT_STATUS_LABEL,
  stationVisual,
  VISUAL_COLOR,
} from "@/lib/status";
import { outputBuffer } from "@/lib/flow";
import { DecisionCard } from "./DecisionPanel";
import { AGENT_STYLE } from "./AgentJournal";

interface Props {
  stationId: string | null;
  state: LiveTwinState | null;
  events?: TwinEvent[];
  actions?: ActionCatalogue | null;
  onClose?: () => void;
  onOpenMachine?: (machineId: string) => void;
}

// Origine de chaque valeur affichée, pour ne jamais confondre mesure, calcul et référence.
type Source = "jumeau" | "calculé" | "référentiel" | "démo";
const SOURCE_STYLE: Record<Source, string> = {
  jumeau: "bg-green-100 text-green-800",
  calculé: "bg-blue-100 text-blue-800",
  référentiel: "bg-slate-100 text-slate-600",
  démo: "bg-amber-100 text-amber-800",
};

export default function StationPanel({ stationId, state, events = [], actions = null, onClose, onOpenMachine }: Props) {
  if (!stationId) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
        Sélectionnez un poste pour afficher sa production, ses équipements et ses anomalies.
      </div>
    );
  }

  const station = STATIONS.find((s) => s.id === stationId);
  if (!station) return null;
  const live = state?.stations[stationId];
  const isLive = state?.source === "live";
  const liveSrc: Source = isLive ? "jumeau" : "démo";
  const visual = stationVisual(stationId, state);
  const stationFault = (state?.faults ?? []).find((f) => f.status === "active" && f.station === stationId) ?? null;
  const stationImpacts = (state?.impacts ?? []).filter((i) => i.station === stationId);

  const incidents = (state?.incidents ?? []).filter((i) => incidentStationId(i) === stationId).reverse();
  const openIncident = incidents.find((i) => i.status !== "resolved") ?? null;
  const decisions = (state?.decisions ?? []).filter((d) => incidents.some((i) => i.id === d.incident));
  const lastDecision = decisions[decisions.length - 1] ?? null;
  const focusIncident = openIncident ?? incidents[0] ?? null;
  const agentLogs = focusIncident
    ? events.filter(
        (e) =>
          e.type === "agent_log" &&
          e.t >= focusIncident.t_open &&
          (focusIncident.t_closed == null || e.t <= focusIncident.t_closed),
      )
    : [];
  const downstream = STATIONS.filter((s) => s.order > station.order);

  // Tampon de sortie = file d'entrée du poste suivant (sémantique des files du jumeau).
  const out = outputBuffer(STATIONS.indexOf(station), state);
  const fill = out.count != null && out.max ? Math.min(1, out.count / out.max) : null;

  return (
    <div className="flex flex-col gap-4 text-sm">
      <header className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-900">
              {station.order}. {station.name}
            </h2>
            {station.isBottleneck && (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-800">Goulot</span>
            )}
            {station.isHeadline && (
              <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-blue-800">
                Scénario phare
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">{station.equipment}</p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
            aria-label="Fermer le panneau du poste"
          >
            ✕
          </button>
        )}
      </header>

      <div className="rounded-lg px-3 py-2 text-white" style={{ backgroundColor: VISUAL_COLOR[visual.status] }}>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-sm font-semibold">{visual.label}</span>
          {live && isLive && <span className="text-[10px] opacity-90">statut jumeau : {live.rawStatus}</span>}
        </div>
        {visual.reason && <div className="text-xs opacity-90">{visual.reason}</div>}
      </div>

      {isLive && (stationFault || stationImpacts.length > 0) && (
        <Section title="Panne et propagation">
          {stationFault && (
            <p className="rounded-lg bg-red-50 px-3 py-1.5 text-xs text-red-800">
              Panne injectée : <b>{stationFault.machine_label}</b>
              {stationFault.effect === "degraded" ? ` · cadence limitée à ${stationFault.capacity_pct} %` : " · poste arrêté"}
              {stationFault.until_min != null ? ` jusqu'à t = ${stationFault.until_min}` : " jusqu'à réparation"}
            </p>
          )}
          {stationImpacts.map((i) => (
            <p key={i.cause_station} className="mt-1 text-xs text-amber-800">
              {i.text}
            </p>
          ))}
        </Section>
      )}

      <Section title="Production">
        <div className="grid grid-cols-2 gap-2">
          <Stat label="Capacité nominale" value={`${station.capacityVph} véh/h`} source="référentiel" />
          <Stat
            label="Cadence du poste"
            value={live ? `${Math.round(live.throughputVph)} véh/h` : "—"}
            source={live ? liveSrc : "référentiel"}
            note={isLive && live?.loadPct != null ? `charge ${Math.round(live.loadPct)} % · santé ${Math.round(live.healthPct ?? 100)} %` : undefined}
          />
          <Stat
            label="Véhicules produits"
            value={station.id === "qc" && state ? `${state.kpis.carsOk}` : "—"}
            source={station.id === "qc" && state ? liveSrc : "référentiel"}
            note={station.id === "qc" ? undefined : "non exposé par poste"}
          />
          <Stat
            label="File en entrée"
            value={live?.queue != null ? `${live.queue} véh` : "—"}
            source={live?.queue != null ? liveSrc : "référentiel"}
            note={live?.queue == null ? "non mesurée par le jumeau" : undefined}
          />
          <Stat
            label="Tampon de sortie"
            value={
              station.bufferMax
                ? `${out.count ?? "—"} / ${station.bufferMax} véh`
                : "Sortie usine"
            }
            source={out.count != null ? liveSrc : "référentiel"}
            note={station.bufferMax ? `capacité (référentiel) ; init. ${station.bufferInitial}` : undefined}
          />
          <Stat label="Taux de remplissage" value={fill != null ? `${Math.round(fill * 100)} %` : "—"} source="calculé" />
        </div>
      </Section>

      <Section title="Équipements">
        {isLive && state?.variables && live?.machines ? (
          <LiveMachines machines={live.machines} variables={state.variables} datasets={state.datasets ?? []} onOpenMachine={onOpenMachine} />
        ) : (
          <EquipmentLive stationId={station.id} state={state} />
        )}
        {!(isLive && state?.variables) && (
        <details className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
          <summary className="cursor-pointer text-xs font-medium text-slate-700">
            Variables prévues pour ce poste — seuils de conception, <b>aucune valeur mesurée</b> par l&apos;API
          </summary>
          <VarTable vars={station.variables} />
          {station.tor.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-[11px] text-slate-600">
              {station.tor.map((t) => (
                <li key={t.id} className="flex justify-between border-t border-slate-200 pt-0.5">
                  <span>{t.label}</span>
                  <span className={t.securite ? "text-red-600" : "text-slate-500"}>{t.securite ? "sécurité" : t.gravite}</span>
                </li>
              ))}
            </ul>
          )}
        </details>
        )}
      </Section>

      <Section title="Maintenance">
        {!isLive ? (
          <Empty>Historique d&apos;anomalies disponible uniquement avec le jumeau connecté.</Empty>
        ) : incidents.length === 0 ? (
          <Empty>Aucune anomalie enregistrée par le jumeau sur ce poste depuis le dernier reset.</Empty>
        ) : (
          <ul className="space-y-1.5">
            {incidents.map((i) => (
              <li
                key={i.id}
                className={`rounded-lg border px-3 py-2 text-xs ${
                  i.status === "resolved" ? "border-slate-200 bg-white" : "border-red-200 bg-red-50"
                }`}
              >
                <div className="flex justify-between">
                  <b className="text-slate-800">{INCIDENT_LABEL[i.type] ?? i.type}</b>
                  <span className={i.status === "resolved" ? "text-green-700" : "text-red-700"}>
                    {INCIDENT_STATUS_LABEL[i.status] ?? i.status}
                  </span>
                </div>
                <div className="text-slate-600">
                  {i.id} · t = {i.t_open} → {i.t_closed ?? "…"} min
                  {i.t_closed != null && ` (${i.t_closed - i.t_open} min d'impact)`}
                  {i.details?.robot ? ` · robot ${String(i.details.robot)}` : ""}
                  {i.details?.part ? ` · pièce ${String(i.details.part)}` : ""}
                </div>
              </li>
            ))}
          </ul>
        )}
        {openIncident && state && (
          <p className="mt-2 text-xs text-red-700">
            Impact production : <b>{formatEuro(state.kpis.lossSinceOpenIncident)}</b> de pertes depuis l&apos;ouverture
            (KPI ligne calculé par le jumeau).
          </p>
        )}
      </Section>

      {lastDecision && (
        <Section title="Décision en cours">
          <DecisionCard decision={lastDecision} actions={actions} compact />
        </Section>
      )}

      <Section title="Intelligence artificielle (OpenClaw)">
        {agentLogs.length === 0 ? (
          <Empty>
            {focusIncident
              ? "Aucune analyse des agents reçue pendant cet incident."
              : "Pas d'incident sur ce poste : aucune analyse OpenClaw à afficher."}
          </Empty>
        ) : (
          <ul className="space-y-1.5">
            {agentLogs.slice(-8).map((e) => {
              const style = AGENT_STYLE[e.agent ?? ""];
              return (
                <li key={e.id} className={`rounded-lg border px-3 py-1.5 text-xs ${style?.bubble ?? "border-slate-200 bg-slate-50"}`}>
                  <b className="text-slate-800">{style?.label ?? e.agent}</b>
                  <span className="text-slate-400"> · t = {e.t}</span>
                  <p className="text-slate-700">{e.text}</p>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-2 text-[11px] text-slate-500">
          Postes en aval touchés par un arrêt de ce poste (déduit de l&apos;ordre du flux) :{" "}
          {downstream.length ? downstream.map((s) => s.name).join(", ") : "aucun — sortie usine"}.
        </p>
      </Section>
    </div>
  );
}

function EquipmentLive({ stationId, state }: { stationId: string; state: LiveTwinState | null }) {
  if (state?.source !== "live") {
    return <Empty>Mode démo : aucune donnée d&apos;équipement réelle.</Empty>;
  }
  const rows: { label: string; value: string; bad?: boolean }[] = [];
  if (stationId === "weld" && state.robots) {
    Object.entries(state.robots).forEach(([r, s]) =>
      rows.push({ label: `Robot ${r}`, value: s === "ok" ? "En service" : s === "down" ? "En panne" : s, bad: s !== "ok" }),
    );
  }
  if (stationId === "stamp" && state.stock) {
    Object.entries(state.stock).forEach(([p, q]) => rows.push({ label: `Stock ${p.replace("_", " ")}`, value: `${q}` }));
    state.pendingDeliveries.forEach((d) =>
      rows.push({ label: `Livraison attendue (${d.part})`, value: `${d.qty} à t = ${d.at}` }),
    );
  }
  if (stationId === "paint") {
    rows.push({ label: "Taux de défauts peinture", value: `${state.kpis.defectRate.toFixed(1)} %`, bad: state.kpis.defectRate > 2 });
  }
  if (stationId === "trim") {
    rows.push({
      label: "Blocage par manque de pièce",
      value: state.montageBlockedBy ? state.montageBlockedBy.replace("_", " ") : "aucun",
      bad: !!state.montageBlockedBy,
    });
  }
  if (stationId === "qc") {
    rows.push({ label: "Véhicules rebutés", value: `${state.kpis.carsRejected}`, bad: state.kpis.carsRejected > 0 });
  }

  if (rows.length === 0) return <Empty>Le jumeau n&apos;expose aucune variable d&apos;équipement pour ce poste.</Empty>;
  return (
    <dl className="space-y-1">
      {rows.map((r) => (
        <div key={r.label} className="flex justify-between gap-2 text-xs">
          <dt className="text-slate-600">
            {r.label} <SourceTag source="jumeau" />
          </dt>
          <dd className={`tabular-nums font-medium ${r.bad ? "text-red-600" : "text-slate-900"}`}>{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

const VAR_STATUS_CLASS: Record<string, string> = {
  warning: "text-amber-700 font-semibold",
  critical: "text-red-600 font-semibold",
  unknown: "text-slate-400",
};

function formatValue(v: LiveVariable): string {
  if (v.value == null) return "—";
  if (v.type === "tor") return v.value ? "1 (vrai)" : "0 (faux)";
  if (v.type === "enum") return v.values?.[String(v.value)] ?? String(v.value);
  const n = typeof v.value === "number" ? v.value.toLocaleString("fr-FR", { maximumFractionDigits: 2 }) : String(v.value);
  return v.unit && v.unit !== "-" ? `${n} ${v.unit}` : n;
}

function formatThreshold(v: LiveVariable): string {
  if (v.type === "tor") return v.signal ? "cycle" : v.safety ? "sécurité" : "";
  if (!v.direction || v.direction === "enum") return v.direction === "enum" ? `${v.warn ?? ""} / ${v.crit ?? ""}` : "";
  const sym: Record<string, string> = { above: ">", below: "<", deviation_pct: "écart % >", deviation_abs: "écart >" };
  return `${sym[v.direction] ?? v.direction} ${v.warn ?? "–"} / ${v.crit ?? "–"}`;
}

/** Variables réelles du jumeau, regroupées par machine (valeur, repère ISA, seuils, statut). */
function LiveMachines({
  machines,
  variables,
  datasets,
  onOpenMachine,
}: {
  machines: LiveMachine[];
  variables: Record<string, LiveVariable>;
  datasets: TwinDataset[];
  onOpenMachine?: (machineId: string) => void;
}) {
  const dsById = Object.fromEntries(datasets.map((d) => [d.id, d]));
  return (
    <div className="space-y-2">
      {machines.map((m) => (
        <details key={m.id} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2" open={m.id !== "plc"}>
          <summary className="cursor-pointer text-xs font-medium text-slate-700">
            {m.label}
            {m.variables.some((id) => variables[id]?.status === "warning" || variables[id]?.status === "critical") && (
              <span className="ml-2 rounded bg-red-100 px-1 text-[10px] text-red-700">anomalie</span>
            )}
            {onOpenMachine && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenMachine(m.id);
                }}
                className="float-right font-mono text-[10px] uppercase text-[#1c1de6] hover:underline"
              >
                Fiche →
              </button>
            )}
          </summary>
          <div className="mt-1">
            <EquipmentCard equipment={m.equipment} dataset={m.equipment?.data ? dsById[m.equipment.data] : null} />
          </div>
          <table className="mt-1 w-full text-[11px]">
            <tbody>
              {m.variables.map((id) => {
                const v = variables[id];
                if (!v) return null;
                return (
                  <tr key={id} className="border-t border-slate-200" title={id}>
                    <td className="py-0.5 pr-1 text-slate-400 tabular-nums">{v.tag}</td>
                    <td className="py-0.5 text-slate-700">
                      {v.label} {v.dataset && dsById[v.dataset]?.available && <RealDataBadge dataset={dsById[v.dataset]} small />}
                    </td>
                    <td className={`py-0.5 text-right tabular-nums ${VAR_STATUS_CLASS[v.status] ?? "text-slate-900"}`}>
                      {formatValue(v)}
                    </td>
                    <td className="py-0.5 pl-2 text-right text-slate-400">{formatThreshold(v)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </details>
      ))}
      <p className="text-[10px] text-slate-400">
        Valeurs mesurées par le jumeau <SourceTag source="jumeau" /> ; seuils alerte / critique.
      </p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{title}</h3>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-xs text-slate-500">{children}</p>;
}

// Libellés alignés sur la taxonomie commune (Simulation, KPI calculé, Référentiel, Démo).
const SOURCE_LABEL: Record<Source, string> = { jumeau: "Simulation", calculé: "KPI calculé", référentiel: "Référentiel", démo: "Démo" };

function SourceTag({ source }: { source: Source }) {
  return <span className={`rounded px-1 text-[9px] uppercase ${SOURCE_STYLE[source]}`}>{SOURCE_LABEL[source]}</span>;
}

function Stat({ label, value, source, note }: { label: string; value: string; source: Source; note?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[10px] uppercase tracking-wide text-slate-500">{label}</span>
        <SourceTag source={source} />
      </div>
      <div className="font-semibold tabular-nums text-slate-900">{value}</div>
      {note && <div className="text-[10px] leading-tight text-slate-400">{note}</div>}
    </div>
  );
}

function VarTable({ vars }: { vars: (typeof STATIONS)[number]["variables"] }) {
  if (vars.length === 0) return null;
  return (
    <table className="mt-2 w-full text-[11px]">
      <thead>
        <tr className="text-left text-slate-500">
          <th className="pb-1 font-normal">Variable</th>
          <th className="pb-1 font-normal">Nominal</th>
          <th className="pb-1 font-normal">Alerte</th>
          <th className="pb-1 font-normal">Critique</th>
        </tr>
      </thead>
      <tbody>
        {vars.map((v) => (
          <tr key={v.id} className="border-t border-slate-200">
            <td className="py-0.5 text-slate-700">{v.label}</td>
            <td className="py-0.5 text-slate-500">
              {v.nominal} {v.unit !== "-" ? v.unit : ""}
            </td>
            <td className="py-0.5 text-amber-700">{v.alerte}</td>
            <td className="py-0.5 text-red-600">{v.critique}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
