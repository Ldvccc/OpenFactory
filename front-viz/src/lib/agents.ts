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
  A: { name: "MERCURY · Procurement Manager", short: "MERCURY", role: "Prices, suppliers and supply (of-market)", color: "#0f766e" },
  B: { name: "TITAN · Operations Manager", short: "TITAN", role: "Machines, stations and flows (of-machines)", color: "#c2410c" },
  C: { name: "ATLAS · Plant Manager", short: "ATLAS", role: "Runs the plant, decides, alerts the hardware (of-chief)", color: "#1c1de6" },
  twin: { name: "Twin (simulator)", short: "Twin", role: "Detection, calculations, execution", color: "#475569" },
  human: { name: "Human (on-call)", short: "Human", role: "Approves or rejects", color: "#0c0c10" },
  hardware: { name: "Hardware (badges, andon)", short: "Hardware", role: "Field instructions", color: "#7c3aed" },
  system: { name: "System", short: "System", role: "", color: "#94a3b8" },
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
  Diagnosis: "B",
  Monitoring: "B",
  Simulation: "C",
  Recommendation: "C",
  Notification: "C",
  Escalation: "C",
  Message: "C",
};

const ALERT_TYPES = new Set(["alarm_raised", "alarm_worsened", "breakdown", "interlock", "guardrail_triggered", "safety_stop"]);
const WARN_TYPES = new Set(["early_warning", "approval_requested", "escalation", "escalate", "clock_auto_resumed", "wake_error"]);
const OK_TYPES = new Set(["alarm_resolved", "action_approved", "interlock_cleared", "capacity_restored", "station_restarted", "scenario_resolved"]);

const TWIN_TITLE: Record<string, string> = {
  early_warning: "Early warning",
  alarm_raised: "Alarm",
  alarm_worsened: "Alarm escalated",
  alarm_resolved: "Alarm back to normal",
  alarm_acknowledged: "Alarm acknowledged",
  breakdown: "Breakdown",
  interlock: "Interlock",
  approval_requested: "Approval requested",
  action_approved: "Action approved",
  action_rejected: "Action rejected",
  action_executed: "Action executed",
  action_scheduled: "Action scheduled",
  cost: "Cost incurred",
  digest: "Watch point",
  escalation: "Escalation",
  guardrail_triggered: "Guardrail",
  scenario_injected: "Scenario injected",
  fault_injected: "Fault injected",
  fault_repaired: "Fault repaired",
  demo: "Demo",
  reset: "Reset",
  clock: "Clock",
};

export function twinEventToItem(e: TwinEvent, order: number): TimelineItem {
  const receivedAt = typeof e.receivedAt === "number" ? e.receivedAt : 0;
  const base = { key: `tw-${e.id}`, time: `t = ${e.t} min`, receivedAt, order, source: "simulation" as const, text: e.text ?? "" };
  if (e.type === "agent_log") {
    if (e.agent === "astreinte") {
      return { ...base, actor: "human", to: "C", deduced: false, title: "Message from the on-call operator", tone: "info" };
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
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleTimeString("en-GB");
}

export function opsEventToItem(e: OpsEvent, order: number): TimelineItem | null {
  const receivedAt = typeof e.receivedAt === "number" ? (e.receivedAt as number) : 0;
  const base = { key: `ops-${e.id}`, time: hhmmss(e.created_at), receivedAt, order, source: "ops" as const, deduced: false };
  const s = (k: string) => (e[k] == null ? "" : String(e[k]));
  switch (e.type) {
    // Champs émis par agents/ops/server.py : task_sent {task, badge, priority}, task_ack {task},
    // task_done {task, by, machine?, cause_confirmee?}.
    case "task_sent":
      return { ...base, actor: "C", to: "hardware", title: "Instruction sent", text: `${s("task")} → badge ${s("badge")} · priority ${s("priority") || "N/A"}`, tone: "warn" };
    case "task_ack":
      return { ...base, actor: "hardware", to: null, title: "Instruction received (ack)", text: s("task"), tone: "info" };
    case "task_done":
      return { ...base, actor: "hardware", to: "C", title: "Instruction done", text: `${s("task")}${s("machine") ? ` · ${s("machine")}` : ""}${s("by") ? ` · by ${s("by")}` : ""}${s("cause_confirmee") ? ` · cause: ${s("cause_confirmee")}` : ""}`, tone: "ok" };
    case "market_price":
      return { ...base, actor: "A", to: null, title: "Market price", text: `${s("material")} ${s("value")} (${s("trend") || "trend N/A"})`, tone: "info" };
    case "memory_written":
      return { ...base, actor: "system", to: null, title: "Agent memory", text: `${s("agent")} · ${s("kind")}`, tone: "info" };
    default:
      return null;
  }
}

/** Scénario d'illustration affiché UNIQUEMENT en mode démo (jumeau non connecté). */
export const ILLUSTRATIVE_TIMELINE: Omit<TimelineItem, "receivedAt" | "order">[] = [
  { key: "il-1", actor: "B", to: null, deduced: false, title: "Anomaly detected", text: "Robot R2 motor current above the warning threshold.", time: "example", tone: "warn", source: "illustrative" },
  { key: "il-2", actor: "B", to: "C", deduced: false, title: "Handover", text: "Anomaly data passed to the supervisor.", time: "example", tone: "info", source: "illustrative" },
  { key: "il-3", actor: "twin", to: "C", deduced: false, title: "Consequences computed", text: "The simulator prices options A/B/C (cost, vehicles lost).", time: "example", tone: "info", source: "illustrative" },
  { key: "il-4", actor: "C", to: "human", deduced: false, title: "Recommendation", text: "Option B recommended, human approval requested.", time: "example", tone: "warn", source: "illustrative" },
  { key: "il-5", actor: "C", to: "hardware", deduced: false, title: "Hardware alert", text: "Instruction sent to the maintenance badge.", time: "example", tone: "warn", source: "illustrative" },
];
