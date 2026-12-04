"use client";

// Dispositifs physiques du hackathon : badges opérateurs (service ops) et voyant andon (jumeau).
// Lecture seule : l'écran ne simule jamais une réception ni un acquittement ; ce qui n'est pas
// exposé par le backend est affiché N/A.

import { useState } from "react";
import { OpsSnapshot, OpsTask } from "@/lib/opsClient";
import { LiveTwinState } from "@/lib/twinClient";
import { STATIONS } from "@/lib/stations";
import SourceBadge from "./SourceBadge";
import { IconChevronDown, IconRadio } from "./icons";

const PRIORITY: Record<number, { label: string; cls: string }> = {
  1: { label: "P1 urgent", cls: "bg-red-600 text-white" },
  2: { label: "P2", cls: "bg-amber-500 text-white" },
  3: { label: "P3", cls: "bg-slate-400 text-white" },
};
const ANDON_DOT: Record<string, string> = { green: "#16a34a", orange: "#ea8c00", red: "#dc2626", blue: "#c4f03b" };

export default function HardwareCard({ state, ops }: { state: LiveTwinState | null; ops: OpsSnapshot | null }) {
  const [open, setOpen] = useState(true);
  const reachable = !!ops?.reachable;
  const tasks = ops?.tasks ?? [];
  const last = tasks.at(-1) ?? null;
  const demo = state?.source !== "live" && !reachable;

  return (
    <section className="border border-slate-200 bg-white">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-2 px-3 py-2 text-left">
        <span className="flex size-7 shrink-0 items-center justify-center bg-violet-700 text-white">
          <IconRadio />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold text-slate-900">Dispositif hardware</span>
          <span className="block truncate text-[10px] text-slate-500">Badges opérateurs (écran + boutons) · voyant andon</span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-[10px] text-slate-600">
          <span className={`h-2 w-2 rounded-full ${reachable ? "bg-emerald-500" : "bg-slate-300"}`} />
          {reachable ? "service ops joignable" : "N/A"}
        </span>
        <IconChevronDown className={`size-3.5 shrink-0 text-slate-400 transition-transform ${open ? "" : "-rotate-90"}`} />
      </button>
      {open && (
        <div className="space-y-2 border-t border-slate-100 px-3 py-2 text-xs">
          {demo ? (
            <IllustrativeAlert />
          ) : !reachable ? (
            <p className="text-slate-500">
              Service ops injoignable (<code>GET /badges</code>, <code>GET /tasks</code>) : dispositifs, alertes et accusés N/A.
            </p>
          ) : (
            <>
              <LastAlert task={last} badgeName={ops?.badges.find((b) => b.id === last?.badge)?.name ?? null} />
              <div>
                <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-slate-500">Dispositifs</div>
                <ul className="space-y-0.5">
                  {ops!.badges.map((b) => {
                    const t = [...tasks].reverse().find((x) => x.badge === b.id);
                    return (
                      <li key={b.id} className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="truncate text-slate-800">
                          {b.name} <span className="font-mono text-[10px] text-slate-400">{b.id}</span>
                        </span>
                        <span className="shrink-0 text-slate-500" title="Le service ops n'expose pas d'état de connexion des badges">
                          connexion N/A · {t ? statusLabel(t) : "aucune consigne"}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </>
          )}

          {state?.source === "live" && (
            <div className="border-t border-slate-100 pt-1.5">
              <div className="mb-1 flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Voyant andon (couleur commandée)</span>
                <SourceBadge source="simulation" />
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {STATIONS.map((s) => {
                  const andon = state.stations[s.id]?.andon;
                  return (
                    <span key={s.id} className="flex items-center gap-1 text-[11px] text-slate-700">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: ANDON_DOT[andon ?? ""] ?? "#cbd5e1" }} />
                      {s.name}
                    </span>
                  );
                })}
              </div>
              <p className="mt-1 text-[10px] text-slate-400">Retour d&apos;état du voyant physique : N/A (non exposé).</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function statusLabel(t: OpsTask): string {
  return t.status === "done" ? "terminée" : t.status === "ack" ? "reçue" : "envoyée";
}

function hhmm(iso: string | null): string {
  if (!iso) return "N/A";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleTimeString("fr-FR");
}

function LastAlert({ task, badgeName }: { task: OpsTask | null; badgeName: string | null }) {
  if (!task) return <p className="text-slate-500">Aucune alerte envoyée au hardware.</p>;
  const prio = PRIORITY[task.priority ?? 0];
  return (
    <div className="border border-slate-200 p-2">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Dernière alerte envoyée</span>
        <SourceBadge source="ops" />
      </div>
      <p className="text-[12px] font-medium text-slate-900">« {task.instruction} »</p>
      <dl className="mt-1 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[11px]">
        <dt className="text-slate-500">Dispositif</dt>
        <dd className="text-right">{badgeName ?? task.badge}</dd>
        <dt className="text-slate-500">Heure d&apos;envoi</dt>
        <dd className="text-right tabular-nums">{hhmm(task.created_at)}</dd>
        <dt className="text-slate-500">Criticité</dt>
        <dd className="text-right">{prio ? <span className={`px-1 ${prio.cls}`}>{prio.label}</span> : "N/A"}</dd>
        <dt className="text-slate-500">Incident / machine</dt>
        <dd className="text-right">{task.incident_id ?? "N/A"}</dd>
        <dt className="text-slate-500">Réception</dt>
        <dd className="text-right">{task.status === "sent" ? "en attente d'accusé" : `reçue${task.ack_by ? ` (${task.ack_by})` : ""}`}</dd>
        <dt className="text-slate-500">Acquittement</dt>
        <dd className={`text-right ${task.status === "done" ? "font-semibold text-emerald-700" : ""}`}>
          {task.status === "done" ? `terminé${task.done_by ? ` par ${task.done_by}` : ""} · ${hhmm(task.updated_at)}` : "non acquitté"}
        </dd>
      </dl>
      {task.note && <p className="mt-1 text-[11px] text-slate-600">Note : {task.note}</p>}
    </div>
  );
}

/** Mode démo uniquement : exemple d'alerte, marqué comme illustratif. */
function IllustrativeAlert() {
  return (
    <div className="border border-amber-200 bg-amber-50/50 p-2">
      <div className="mb-1 flex items-center justify-between">
        <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Exemple d&apos;alerte</span>
        <SourceBadge source="illustrative" />
      </div>
      <p className="text-[12px] text-slate-800">« Robot R2 ferrage : courant moteur anormal, intervention requise. »</p>
      <p className="mt-1 text-[11px] text-slate-500">
        Badge maintenance · P1 urgent · réception et acquittement N/A (aucun service connecté).
      </p>
    </div>
  );
}
