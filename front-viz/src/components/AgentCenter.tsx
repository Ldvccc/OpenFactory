"use client";

// Centre de supervision des agents A / B / C. Chaque carte n'affiche que ce que les interfaces
// exposent réellement (jumeau v1, service ops) ; le reste est marqué N/A.

import { ReactNode, useState } from "react";
import { LiveTwinState } from "@/lib/twinClient";
import { OpsSnapshot } from "@/lib/opsClient";
import { ACTORS } from "@/lib/agents";
import { MACHINES, machineLabel, machineStatus, machineVariables, MACHINE_STATUS_COLOR, MACHINE_STATUS_LABEL } from "@/lib/machines";
import { formatValue } from "@/lib/format";
import { formatEuro } from "@/lib/status";
import { STATIONS } from "@/lib/stations";
import SourceBadge from "./SourceBadge";
import { IconChevronDown, IconCrown, IconHeart, IconMarket } from "./icons";

interface Props {
  state: LiveTwinState | null;
  ops: OpsSnapshot | null;
  onOpenMachine: (station: string, machine: string) => void;
}

export default function AgentCenter({ state, ops, onOpenMachine }: Props) {
  return (
    <div className="space-y-2">
      <MarketAgent ops={ops} />
      <MachineAgent state={state} onOpenMachine={onOpenMachine} />
      <SupervisorAgent state={state} ops={ops} />
    </div>
  );
}

// ------------------------------------------------------------------ carte

function AgentCard({
  actor,
  icon,
  status,
  statusTone,
  children,
  defaultOpen = false,
}: {
  actor: "A" | "B" | "C";
  icon: ReactNode;
  status: string;
  statusTone: "ok" | "warn" | "idle" | "na";
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  // Repliées par défaut : l'en-tête résume l'état, la colonne garde de la place pour la timeline.
  const [open, setOpen] = useState(defaultOpen);
  const a = ACTORS[actor];
  const tone = { ok: "bg-emerald-500", warn: "bg-amber-500", idle: "bg-slate-300", na: "bg-slate-200" }[statusTone];
  return (
    <section className="border border-slate-200 bg-white">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-2 px-3 py-2 text-left">
        <span className="flex size-7 shrink-0 items-center justify-center text-white" style={{ backgroundColor: a.color }}>
          {icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold text-slate-900">{a.name}</span>
          <span className="block truncate text-[10px] text-slate-500">{a.role}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-[10px] text-slate-600">
          <span className={`h-2 w-2 rounded-full ${tone}`} />
          {status}
        </span>
        <IconChevronDown className={`size-3.5 shrink-0 text-slate-400 transition-transform ${open ? "" : "-rotate-90"}`} />
      </button>
      {open && <div className="space-y-2 border-t border-slate-100 px-3 py-2 text-xs">{children}</div>}
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-2">
      <span className="shrink-0 text-slate-500">{label}</span>
      <span className="min-w-0 text-right text-slate-900">{children}</span>
    </div>
  );
}

// ------------------------------------------------------------- agent A

function MarketAgent({ ops }: { ops: OpsSnapshot | null }) {
  const prices = ops?.prices ?? [];
  const last = prices.map((p) => p.created_at).sort().at(-1);
  const status = !ops?.reachable ? "service ops N/A" : prices.length ? "données reçues" : "aucune donnée";
  return (
    <AgentCard actor="A" icon={<IconMarket />} status={status} statusTone={!ops?.reachable ? "na" : prices.length ? "ok" : "idle"} defaultOpen={false}>
      {!ops?.reachable ? (
        <p className="text-slate-500">
          Service ops des agents injoignable (<code>GET /market/prices</code>, port 8001) : prix, variations et alertes de marché N/A.
        </p>
      ) : prices.length === 0 ? (
        <p className="text-slate-500">Aucun prix publié par l&apos;agent marché pour l&apos;instant.</p>
      ) : (
        <>
          <table className="w-full text-[11px]">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-wide text-slate-400">
                <th className="font-normal">Matière</th>
                <th className="text-right font-normal">Prix</th>
                <th className="text-right font-normal">Tendance</th>
              </tr>
            </thead>
            <tbody>
              {prices.map((p) => (
                <tr key={p.id} className="border-t border-slate-100" title={p.note ?? undefined}>
                  <td className="py-0.5 text-slate-800">
                    {p.source_url ? (
                      <a href={p.source_url} target="_blank" rel="noreferrer" className="underline decoration-slate-300">
                        {p.material}
                      </a>
                    ) : (
                      p.material
                    )}
                  </td>
                  <td className="py-0.5 text-right tabular-nums">
                    {p.value != null ? `${p.value.toLocaleString("fr-FR")} ${p.currency ?? ""}${p.unit ? `/${p.unit}` : ""}` : "N/A"}
                  </td>
                  <td className={`py-0.5 text-right ${p.trend === "up" ? "text-red-600" : p.trend === "down" ? "text-emerald-700" : "text-slate-500"}`}>
                    {p.trend === "up" ? "▲ hausse" : p.trend === "down" ? "▼ baisse" : p.trend === "stable" ? "= stable" : "N/A"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {prices.some((p) => p.note) && <p className="text-[11px] text-slate-600">{prices.find((p) => p.note)?.note}</p>}
          <Row label="Alertes de marché">{prices.some((p) => p.trend === "up") ? "Hausse signalée" : "Aucune"}</Row>
          <Row label="Conséquences économiques">N/A (non chiffrées par le service ops)</Row>
          <Row label="Dernière actualisation">{last ? new Date(last).toLocaleString("fr-FR") : "N/A"}</Row>
          <div className="flex justify-end">
            <SourceBadge source="ops" />
          </div>
        </>
      )}
    </AgentCard>
  );
}

// ------------------------------------------------------------- agent B

function MachineAgent({ state, onOpenMachine }: { state: LiveTwinState | null; onOpenMachine: (s: string, m: string) => void }) {
  const live = state?.source === "live";
  const monitored = MACHINES.filter((m) => machineVariables(state, m.station, m.id).length > 0);
  const anomalies = monitored
    .map((m) => ({ m, status: machineStatus(state, m.station, m.id), vars: machineVariables(state, m.station, m.id).filter((v) => v.status === "warning" || v.status === "critical") }))
    .filter((x) => x.vars.length > 0)
    .sort((a, b) => (a.status === "critical" ? -1 : 0) - (b.status === "critical" ? -1 : 0));
  const forecasts = state?.forecasts ?? [];
  const diagnosis = state?.agent?.diagnosis;
  const bTraces = (state?.agent?.trace ?? []).filter((t) => ["observe", "diagnose", "monitor"].includes(t.step));
  const lastTrace = bTraces.at(-1);

  return (
    <AgentCard
      actor="B"
      icon={<IconHeart />}
      status={
        !live
          ? "N/A (démo)"
          : anomalies.length
            ? `${anomalies.length} anomalie(s)`
            : forecasts.length
              ? `${forecasts.length} pré-alerte(s)`
              : "RAS"
      }
      statusTone={!live ? "na" : anomalies.length || forecasts.length ? "warn" : "ok"}
    >
      {!live ? (
        <p className="text-slate-500">Jumeau non connecté : surveillance des machines N/A.</p>
      ) : (
        <>
          <Row label="Équipements surveillés">
            {monitored.length} <SourceBadge source="simulation" />
          </Row>
          {forecasts.length > 0 && (
            <div className="space-y-0.5">
              <div className="flex items-center justify-between text-slate-500">
                <span>Pré-alertes (prévisions du moteur)</span>
                <SourceBadge source="calculated" />
              </div>
              {forecasts.slice(0, 3).map((f) => (
                <p key={`${f.variable}-${f.at_min}`} className="border-l-2 border-amber-400 pl-1.5 text-[11px] text-slate-700">
                  {f.text}
                </p>
              ))}
            </div>
          )}
          {anomalies.length === 0 ? (
            <p className="text-slate-500">Aucune variable hors seuil sur les équipements.</p>
          ) : (
            <ul className="space-y-1">
              {anomalies.slice(0, 5).map(({ m, status, vars }) => {
                const station = STATIONS.find((s) => s.id === m.station);
                return (
                  <li key={`${m.station}.${m.id}`}>
                    <button
                      type="button"
                      onClick={() => onOpenMachine(m.station, m.id)}
                      className="w-full border border-slate-200 px-2 py-1 text-left hover:border-slate-400"
                      style={{ borderLeft: `3px solid ${MACHINE_STATUS_COLOR[status]}` }}
                    >
                      <div className="flex justify-between gap-2">
                        <span className="truncate font-medium text-slate-900">
                          {station?.name} · {machineLabel(state, m)}
                        </span>
                        <span className="shrink-0 font-semibold" style={{ color: MACHINE_STATUS_COLOR[status] }}>
                          {MACHINE_STATUS_LABEL[status]}
                        </span>
                      </div>
                      <div className="truncate text-[10px] text-slate-500">
                        {vars.map((v) => `${v.label} ${formatValue(v)}`).join(" · ")}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="border-t border-slate-100 pt-1.5">
            <div className="mb-0.5 flex items-center justify-between">
              <span className="text-slate-500">Recommandation / diagnostic reçu</span>
              <span className="text-[9px] uppercase text-slate-400" title="Le jumeau n'enregistre pas l'auteur des diagnostics">
                rôle déduit
              </span>
            </div>
            {diagnosis ? (
              <div className="bg-orange-50 px-2 py-1 text-[11px] text-slate-800">
                <b>{diagnosis.root_cause}</b> · confiance {Math.round(diagnosis.confidence * 100)} % · t = {diagnosis.at_min} min
                {diagnosis.evidence?.length > 0 && <div className="text-[10px] text-slate-500">{diagnosis.evidence.join(" ; ")}</div>}
              </div>
            ) : lastTrace ? (
              <p className="text-[11px] text-slate-700">
                t = {lastTrace.min} · {lastTrace.text}
              </p>
            ) : (
              <p className="text-slate-500">Aucun diagnostic enregistré dans le jumeau.</p>
            )}
          </div>
        </>
      )}
    </AgentCard>
  );
}

// ------------------------------------------------------------- agent C

// Valeurs de `state.agent.step` dans le jumeau (state.py, engine.py) : état ou dernière étape tracée.
const AGENT_STEP_LABEL: Record<string, string> = {
  idle: "en veille",
  awaiting_approval: "attend une validation",
  monitoring: "surveille",
  rejected: "décision refusée",
  observe: "observe",
  diagnose: "diagnostique",
  simulate: "simule",
  recommend: "recommande",
  notify: "notifie",
  escalate: "escalade",
};

function SupervisorAgent({ state, ops }: { state: LiveTwinState | null; ops: OpsSnapshot | null }) {
  const live = state?.source === "live";
  const pending = state?.pendingAction;
  const openAlarms = (state?.alarms ?? []).filter((a) => a.status !== "resolved");
  const critical = openAlarms.filter((a) => a.severity === "critical").length;
  const tasks = ops?.tasks ?? [];
  const lastTask = tasks.at(-1);
  const step = state?.agent?.step;
  const recommendation = state?.agent?.recommendation;
  const k = state?.kpisRaw;

  return (
    <AgentCard
      actor="C"
      icon={<IconCrown />}
      status={!live ? "N/A (démo)" : step ? (AGENT_STEP_LABEL[step] ?? step) : "N/A"}
      statusTone={!live ? "na" : pending?.status === "pending" ? "warn" : step ? "ok" : "idle"}
    >
      {!live ? (
        <p className="text-slate-500">Jumeau non connecté : décisions et synthèse N/A.</p>
      ) : (
        <>
          <Row label="Décision en cours">
            {pending ? (
              <span className={pending.status === "pending" ? "font-semibold text-amber-700" : ""}>
                {pending.optionId ? `Option ${pending.optionId} · ` : ""}
                {pending.label}
              </span>
            ) : (
              "Aucune"
            )}
          </Row>
          {pending?.rationale && <p className="bg-blue-50 px-2 py-1 text-[11px] text-slate-700">{pending.rationale}</p>}
          <Row label="Recommandation">{recommendation ? `Option ${recommendation}` : "N/A"}</Row>
          <Row label="Infos reçues des agents">
            {[state?.agent?.diagnosis ? "diagnostic (B)" : null, ops?.prices.length ? `${ops.prices.length} prix (A)` : null].filter(Boolean).join(", ") || "Aucune"}
          </Row>
          <Row label="Incidents ouverts">
            {openAlarms.length === 0 ? "Aucun" : `${openAlarms.length} dont ${critical} critique(s)`}
          </Row>
          {openAlarms.slice(0, 3).map((a) => (
            <div key={a.id} className="truncate text-[11px] text-slate-600">
              • {a.title} ({a.station ?? "ligne"}, t = {a.raisedAt})
              {a.escalated ? " · escaladée" : ""}
            </div>
          ))}
          <Row label="Impact production">
            {k ? (
              <span>
                {formatEuro(k.lostValueEur)} perdus · {k.deltaVeh >= 0 ? "+" : ""}
                {k.deltaVeh.toFixed(1)} véh <SourceBadge source="calculated" />
              </span>
            ) : (
              "N/A"
            )}
          </Row>
          <Row label="Alertes transmises au hardware">
            {!ops?.reachable ? "N/A (service ops)" : tasks.length ? `${tasks.length} · dernière : ${lastTask?.badge}` : "Aucune"}
          </Row>
        </>
      )}
    </AgentCard>
  );
}
