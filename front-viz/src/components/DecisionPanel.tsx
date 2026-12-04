"use client";

import { useState } from "react";
import {
  ActionCatalogue,
  answerDecision,
  incidentStationId,
  LiveTwinState,
  TwinDecision,
  TwinIncident,
} from "@/lib/twinClient";
import { STATIONS } from "@/lib/stations";
import {
  DECISION_STATUS_LABEL,
  formatEuro,
  INCIDENT_LABEL,
  INCIDENT_STATUS_LABEL,
  RISK_LABEL,
} from "@/lib/status";

const LETTERS = ["A", "B", "C", "D", "E"];

/** Décision à mettre en avant : d'abord celle qui attend un humain, sinon le dernier incident non résolu. */
export function currentFocus(state: LiveTwinState | null): { incident: TwinIncident | null; decision: TwinDecision | null } {
  if (!state) return { incident: null, decision: null };
  const pending = [...state.decisions].reverse().find((d) => d.status === "pending_approval");
  if (pending) {
    return { incident: state.incidents.find((i) => i.id === pending.incident) ?? null, decision: pending };
  }
  const incident = [...state.incidents].reverse().find((i) => i.status !== "resolved") ?? null;
  if (!incident) return { incident: null, decision: null };
  const decision = [...state.decisions].reverse().find((d) => d.incident === incident.id) ?? null;
  return { incident, decision };
}

interface Props {
  state: LiveTwinState | null;
  actions: ActionCatalogue | null;
  onFocusStation?: (stationId: string) => void;
}

export default function DecisionPanel({ state, actions, onFocusStation }: Props) {
  const { incident, decision } = currentFocus(state);
  const pending = decision?.status === "pending_approval";

  return (
    <section
      className={`rounded-xl border bg-white p-4 flex flex-col gap-3 ${
        pending ? "border-amber-400 ring-2 ring-amber-200" : "border-slate-200"
      }`}
      aria-label="Décision en cours"
    >
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900">Décision en cours</h2>
        {pending && (
          <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-semibold uppercase text-white">
            Validation humaine requise
          </span>
        )}
      </header>

      {!incident && !decision ? (
        <p className="text-xs text-slate-500">
          {state?.source === "live"
            ? "Aucun incident ouvert. Les options A/B/C s'afficheront ici dès qu'un incident sera déclaré."
            : "Mode démo : pas de jumeau connecté, donc aucune décision réelle à afficher."}
        </p>
      ) : (
        <>
          {incident && <IncidentLine incident={incident} onFocusStation={onFocusStation} />}
          {decision ? (
            <DecisionCard decision={decision} actions={actions} />
          ) : (
            incident && <CatalogueOptions incident={incident} actions={actions} />
          )}
        </>
      )}
    </section>
  );
}

function IncidentLine({ incident, onFocusStation }: { incident: TwinIncident; onFocusStation?: (id: string) => void }) {
  const stationId = incidentStationId(incident);
  const station = STATIONS.find((s) => s.id === stationId);
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs">
      <div>
        <span className="font-semibold text-red-700">{INCIDENT_LABEL[incident.type] ?? incident.type}</span>
        <span className="text-slate-600">
          {" "}· {incident.id} · ouvert à t = {incident.t_open} min · {INCIDENT_STATUS_LABEL[incident.status] ?? incident.status}
        </span>
        {incident.details?.robot && <span className="text-slate-600"> · robot {String(incident.details.robot)}</span>}
        {incident.details?.part && <span className="text-slate-600"> · pièce {String(incident.details.part)}</span>}
      </div>
      {station && onFocusStation && (
        <button
          type="button"
          onClick={() => onFocusStation(station.id)}
          className="shrink-0 rounded-md border border-red-200 bg-white px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-100"
        >
          Voir {station.name}
        </button>
      )}
    </div>
  );
}

export function DecisionCard({ decision, actions, compact }: { decision: TwinDecision; actions: ActionCatalogue | null; compact?: boolean }) {
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pending = decision.status === "pending_approval";

  const answer = async (a: "approve" | "reject") => {
    setBusy(a);
    setError(null);
    const res = await answerDecision(decision.id, a);
    if (!res.ok) setError(res.error);
    setBusy(null);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="text-[11px] text-slate-500">
        {decision.id} · proposée par l&apos;agent <b className="text-slate-700">{decision.agent}</b> à t = {decision.t} min ·{" "}
        <span className={pending ? "font-semibold text-amber-700" : "text-slate-700"}>
          {DECISION_STATUS_LABEL[decision.status] ?? decision.status}
        </span>
      </div>

      <div className={`grid gap-2 ${compact ? "grid-cols-1" : decision.options.length > 2 ? "grid-cols-3" : "grid-cols-2"}`}>
        {decision.options.map((o, i) => (
          <OptionCard
            key={`${o.action}-${i}`}
            letter={LETTERS[i] ?? String(i + 1)}
            action={o.action}
            actions={actions}
            projected={o.projected ?? null}
            recommended={o.action === decision.chosen}
          />
        ))}
      </div>

      {decision.rationale && (
        <blockquote className="border-l-2 border-blue-300 bg-blue-50/60 px-3 py-1.5 text-xs text-slate-700">
          <span className="font-semibold text-blue-800">Justification de l&apos;agent : </span>
          {decision.rationale}
        </blockquote>
      )}

      {pending && (
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy != null}
            onClick={() => answer("approve")}
            className="flex-1 rounded-lg bg-green-600 px-3 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
          >
            {busy === "approve" ? "Validation…" : "Valider la recommandation"}
          </button>
          <button
            type="button"
            disabled={busy != null}
            onClick={() => answer("reject")}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {busy === "reject" ? "Refus…" : "Refuser"}
          </button>
        </div>
      )}
      {error && <p className="text-xs text-red-600">Échec : {error}</p>}
    </div>
  );
}

function OptionCard({
  letter,
  action,
  actions,
  projected,
  recommended,
}: {
  letter: string;
  action: string;
  actions: ActionCatalogue | null;
  projected: Record<string, unknown> | null;
  recommended: boolean;
}) {
  const def = actions?.[action];
  const risk = def?.risk;
  const costAdded = num(projected?.cost_added);
  const carsGained = num(projected?.cars_ok_gained);
  const otherProjected = Object.entries(projected ?? {}).filter(
    ([k, v]) => k !== "cost_added" && k !== "cars_ok_gained" && (typeof v === "number" || typeof v === "string"),
  );

  return (
    <div
      className={`relative rounded-lg border p-2.5 text-xs ${
        recommended ? "border-blue-500 bg-blue-50 ring-1 ring-blue-300" : "border-slate-200 bg-slate-50"
      }`}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="text-base font-bold text-slate-900">Option {letter}</span>
        {recommended && (
          <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-white">Recommandée</span>
        )}
      </div>
      <p className="mt-1 text-slate-700 leading-snug">{def?.label ?? action}</p>
      <dl className="mt-2 space-y-0.5">
        <Row label="Coût action" value={def ? formatEuro(def.cost) : "—"} hint="catalogue" />
        <Row
          label="Risque"
          value={risk ? (RISK_LABEL[risk] ?? risk) : "—"}
          valueClass={risk === "high" || risk === "failure" ? "text-red-600 font-semibold" : risk === "medium" ? "text-amber-700 font-semibold" : risk === "low" ? "text-green-700 font-semibold" : undefined}
        />
        {costAdded != null && <Row label="Coût simulé" value={formatEuro(costAdded)} hint="simulé" strong />}
        {carsGained != null && <Row label="Véh. produits" value={`${carsGained}`} hint="simulé" />}
        {otherProjected.map(([k, v]) => (
          <Row key={k} label={k} value={String(v)} hint="simulé" />
        ))}
      </dl>
      {costAdded == null && <p className="mt-1 text-[10px] text-slate-400">Pas de projection fournie par les agents.</p>}
    </div>
  );
}

function CatalogueOptions({ incident, actions }: { incident: TwinIncident; actions: ActionCatalogue | null }) {
  const candidates = Object.entries(actions ?? {}).filter(([, a]) => a.fixes === incident.type);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[11px] text-slate-500">
        Les agents analysent l&apos;incident. Options possibles d&apos;après le catalogue <code>/actions</code> (pas encore
        simulées) :
      </p>
      {candidates.length === 0 ? (
        <p className="text-xs text-slate-400">Catalogue indisponible.</p>
      ) : (
        <div className={`grid gap-2 ${candidates.length > 2 ? "grid-cols-3" : "grid-cols-2"}`}>
          {candidates.map(([id], i) => (
            <OptionCard key={id} letter={LETTERS[i]} action={id} actions={actions} projected={null} recommended={false} />
          ))}
        </div>
      )}
    </div>
  );
}

function Row({
  label,
  value,
  hint,
  strong,
  valueClass,
}: {
  label: string;
  value: string;
  hint?: string;
  strong?: boolean;
  valueClass?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <dt className="whitespace-nowrap text-slate-500">
        {label}
        {hint && <span className="ml-1 text-[9px] uppercase text-slate-400">{hint}</span>}
      </dt>
      <dd className={`whitespace-nowrap tabular-nums ${valueClass ?? (strong ? "font-semibold text-slate-900" : "text-slate-800")}`}>{value}</dd>
    </div>
  );
}

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}
