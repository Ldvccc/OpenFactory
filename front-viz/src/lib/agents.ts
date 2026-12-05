// Agents de l'architecture (docs/architecture.md) et attribution des événements dans la timeline.
//
// Le jumeau ne stocke pas l'identité de l'agent qui écrit une trace (POST /agent/trace n'a pas de
// champ auteur). Les traces sont donc rattachées à un rôle d'après leur étape, et marquées
// « rôle déduit ». Aucun échange inter-agents n'est inventé : un destinataire n'est indiqué que
// lorsque l'événement le précise (validation humaine, consigne envoyée à un badge…).

import type { OpsEvent } from "./opsClient";
import type { TwinEvent } from "./twinClient";

export type Actor = "twin" | "A" | "B" | "C" | "human" | "hardware" | "system";

export const ACTORS: Record<Actor, { name: string; short: string; role: string; color: string }> = {
  A: { name: "Agent A · Market Intelligence", short: "A · Marché", role: "Prix des matières, fournisseurs (of-market)", color: "#0f766e" },
  B: { name: "Agent B · Machine Health", short: "B · Machines", role: "KPI machines, anomalies, diagnostic (of-machine)", color: "#c2410c" },
  C: { name: "Agent C · Supervisor", short: "C · Superviseur", role: "Décide, priorise, alerte le hardware (of-chief)", color: "#1c1de6" },
  twin: { name: "Jumeau (simulateur)", short: "Jumeau", role: "Détection, calculs, exécution", color: "#475569" },
  human: { name: "Humain (astreinte)", short: "Humain", role: "Valide ou refuse", color: "#0c0c10" },
  hardware: { name: "Hardware (badges, andon)", short: "Hardware", role: "Consignes terrain", color: "#7c3aed" },
  system: { name: "Système", short: "Système", role: "", color: "#94a3b8" },
};

export interface TimelineItem {
  key: string;
  actor: Actor;
  to: Actor | null; // destinataire explicite, sinon null
  deduced: boolean; // rôle déduit de l'étape (pas d'auteur dans l'API)
  title: string;
  text: string;
  time: string; // « t = 12 min » (jumeau) ou heure réelle (service ops)
  receivedAt: number;
  order: number;
  tone: "info" | "warn" | "alert" | "ok";
  source: "simulation" | "ops" | "illustrative";
}

// Étapes de trace (libellés convertis par twinClient) → rôle.
const STEP_ROLE: Record<string, Actor> = {
  Observation: "B",
  Diagnostic: "B",
  Surveillance: "B",
  Simulation: "C",
  Recommandation: "C",
  Notification: "C",
  Escalade: "C",
  Message: "C",
};

const ALERT_TYPES = new Set(["alarm_raised", "alarm_worsened", "breakdown", "interlock", "guardrail_triggered", "safety_stop"]);
const WARN_TYPES = new Set(["early_warning", "approval_requested", "escalation", "escalate", "clock_auto_resumed", "wake_error"]);
const OK_TYPES = new Set(["alarm_resolved", "action_approved", "interlock_cleared", "capacity_restored", "station_restarted", "scenario_resolved"]);

const TWIN_TITLE: Record<string, string> = {
  early_warning: "Pré-alerte",
  alarm_raised: "Alarme",
  alarm_worsened: "Aggravation",
  alarm_resolved: "Alarme résolue",
  breakdown: "Casse",
  interlock: "Verrouillage",
  approval_requested: "Validation demandée",
  action_approved: "Action validée",
  action_rejected: "Action refusée",
  action_executed: "Action exécutée",
  action_scheduled: "Action planifiée",
  cost: "Coût engagé",
  digest: "Point de veille",
  escalation: "Escalade",
  guardrail_triggered: "Garde-fou",
  scenario_injected: "Scénario injecté",
  demo: "Démo",
  reset: "Remise à zéro",
  clock: "Horloge",
};

export function twinEventToItem(e: TwinEvent, order: number): TimelineItem {
  const receivedAt = typeof e.receivedAt === "number" ? e.receivedAt : 0;
  const base = { key: `tw-${e.id}`, time: `t = ${e.t} min`, receivedAt, order, source: "simulation" as const, text: e.text ?? "" };
  if (e.type === "agent_log") {
    if (e.agent === "astreinte") {
      return { ...base, actor: "human", to: "C", deduced: false, title: "Message de l'astreinte", tone: "info" };
    }
    const actor = STEP_ROLE[e.step ?? ""] ?? "C";
    return { ...base, actor, to: null, deduced: true, title: e.step ?? "Trace", tone: "info" };
  }
  const tone = ALERT_TYPES.has(e.type) ? "alert" : WARN_TYPES.has(e.type) ? "warn" : OK_TYPES.has(e.type) ? "ok" : "info";
  const title = TWIN_TITLE[e.type] ?? e.type;
  switch (e.type) {
    case "approval_requested":
      return { ...base, actor: "C", to: "human", deduced: false, title, tone };
    case "action_approved":
    case "action_rejected":
      return { ...base, actor: "human", to: "twin", deduced: false, title, tone };
    case "scenario_injected":
    case "demo":
    case "reset":
    case "clock":
    case "sensor_forced":
      return { ...base, actor: "system", to: null, deduced: false, title, tone };
    default:
      return { ...base, actor: "twin", to: null, deduced: false, title, tone };
  }
}

function hhmmss(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleTimeString("fr-FR");
}

export function opsEventToItem(e: OpsEvent, order: number): TimelineItem | null {
  const receivedAt = typeof e.receivedAt === "number" ? (e.receivedAt as number) : 0;
  const base = { key: `ops-${e.id}`, time: hhmmss(e.created_at), receivedAt, order, source: "ops" as const, deduced: false };
  const s = (k: string) => (e[k] == null ? "" : String(e[k]));
  switch (e.type) {
    // Champs émis par agents/ops/server.py : task_sent {task, badge, priority}, task_ack {task},
    // task_done {task, by, machine?, cause_confirmee?}.
    case "task_sent":
      return { ...base, actor: "C", to: "hardware", title: "Consigne envoyée", text: `${s("task")} → badge ${s("badge")} · priorité ${s("priority") || "N/A"}`, tone: "warn" };
    case "task_ack":
      return { ...base, actor: "hardware", to: null, title: "Consigne reçue (accusé)", text: s("task"), tone: "info" };
    case "task_done":
      return { ...base, actor: "hardware", to: "C", title: "Consigne terminée", text: `${s("task")}${s("machine") ? ` · ${s("machine")}` : ""}${s("by") ? ` · par ${s("by")}` : ""}${s("cause_confirmee") ? ` · cause : ${s("cause_confirmee")}` : ""}`, tone: "ok" };
    case "market_price":
      return { ...base, actor: "A", to: null, title: "Prix marché", text: `${s("material")} ${s("value")} (${s("trend") || "tendance N/A"})`, tone: "info" };
    case "memory_written":
      return { ...base, actor: "system", to: null, title: "Mémoire des agents", text: `${s("agent")} · ${s("kind")}`, tone: "info" };
    default:
      return null;
  }
}

/** Scénario d'illustration affiché UNIQUEMENT en mode démo (jumeau non connecté). */
export const ILLUSTRATIVE_TIMELINE: Omit<TimelineItem, "receivedAt" | "order">[] = [
  { key: "il-1", actor: "B", to: null, deduced: false, title: "Anomalie détectée", text: "Courant moteur du robot R2 au-dessus du seuil d'alerte.", time: "exemple", tone: "warn", source: "illustrative" },
  { key: "il-2", actor: "B", to: "C", deduced: false, title: "Transmission", text: "Données de l'anomalie transmises au superviseur.", time: "exemple", tone: "info", source: "illustrative" },
  { key: "il-3", actor: "twin", to: "C", deduced: false, title: "Conséquences calculées", text: "Le simulateur chiffre les options A/B/C (coût, véhicules perdus).", time: "exemple", tone: "info", source: "illustrative" },
  { key: "il-4", actor: "C", to: "human", deduced: false, title: "Recommandation", text: "Option B recommandée, validation humaine demandée.", time: "exemple", tone: "warn", source: "illustrative" },
  { key: "il-5", actor: "C", to: "hardware", deduced: false, title: "Alerte hardware", text: "Consigne envoyée au badge maintenance.", time: "exemple", tone: "warn", source: "illustrative" },
];
