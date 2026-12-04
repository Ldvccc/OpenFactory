"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { TwinEvent } from "@/lib/twinClient";
import { DECISION_STATUS_LABEL, formatEuro, INCIDENT_LABEL } from "@/lib/status";

export const AGENT_STYLE: Record<string, { label: string; dot: string; bubble: string }> = {
  openclaw: { label: "Agent OpenClaw", dot: "bg-lime-500", bubble: "border-lime-200 bg-lime-50/60" },
  astreinte: { label: "Astreinte", dot: "bg-slate-700", bubble: "border-slate-300 bg-white" },
  superviseur: { label: "Superviseur", dot: "bg-indigo-500", bubble: "border-indigo-200 bg-indigo-50" },
  maintenance: { label: "Maintenance", dot: "bg-orange-500", bubble: "border-orange-200 bg-orange-50" },
  logistique: { label: "Logistique", dot: "bg-teal-500", bubble: "border-teal-200 bg-teal-50" },
  finance: { label: "Finance", dot: "bg-emerald-600", bubble: "border-emerald-200 bg-emerald-50" },
};
const DEFAULT_AGENT_STYLE = { label: "", dot: "bg-slate-500", bubble: "border-slate-200 bg-slate-50" };

const STEP_LABEL: Record<string, string> = {
  thinking: "Réflexion",
  proposal: "Proposition",
  simulation: "Simulation",
  decision: "Décision",
};

type Filter = "all" | "system" | string;

interface Props {
  events: TwinEvent[];
  connected: boolean;
}

export default function AgentJournal({ events, connected }: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);

  const agents = useMemo(() => {
    const seen = new Set<string>(Object.keys(AGENT_STYLE));
    events.forEach((e) => e.type === "agent_log" && e.agent && seen.add(e.agent));
    return [...seen];
  }, [events]);

  const visible = events.filter((e) => {
    if (filter === "all") return true;
    if (filter === "system") return e.type !== "agent_log";
    return e.type === "agent_log" && e.agent === filter;
  });

  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [visible.length, filter]);

  return (
    <section className="flex min-h-0 flex-1 flex-col rounded-xl border border-slate-200 bg-white" aria-label="Journal des agents">
      <header className="flex flex-col gap-2 border-b border-slate-100 px-4 py-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Journal des agents</h2>
          <span className="text-[10px] text-slate-400">GET /events</span>
        </div>
        <div className="flex flex-wrap gap-1">
          <Chip active={filter === "all"} onClick={() => setFilter("all")}>
            Tout
          </Chip>
          {agents.map((a) => (
            <Chip key={a} active={filter === a} onClick={() => setFilter(a)}>
              <span className={`inline-block h-2 w-2 rounded-full ${(AGENT_STYLE[a] ?? DEFAULT_AGENT_STYLE).dot}`} />
              {(AGENT_STYLE[a] ?? DEFAULT_AGENT_STYLE).label || a}
            </Chip>
          ))}
          <Chip active={filter === "system"} onClick={() => setFilter("system")}>
            Jumeau
          </Chip>
        </div>
      </header>

      <div
        ref={scrollRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
        className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-3"
      >
        {!connected ? (
          <p className="text-xs text-slate-500">Journal disponible uniquement quand le jumeau est connecté.</p>
        ) : visible.length === 0 ? (
          <p className="text-xs text-slate-500">Aucun message pour l&apos;instant.</p>
        ) : (
          visible.map((e) => (e.type === "agent_log" ? <AgentMessage key={e.id} e={e} /> : <SystemLine key={e.id} e={e} />))
        )}
      </div>
    </section>
  );
}

function AgentMessage({ e }: { e: TwinEvent }) {
  const style = AGENT_STYLE[e.agent ?? ""] ?? DEFAULT_AGENT_STYLE;
  return (
    <div className={`rounded-lg border px-3 py-2 text-xs ${style.bubble}`}>
      <div className="mb-0.5 flex items-center gap-1.5 text-[11px]">
        <span className={`h-2 w-2 rounded-full ${style.dot}`} />
        <b className="text-slate-800">{style.label || e.agent}</b>
        {e.step && <span className="rounded bg-white/70 px-1 text-[10px] text-slate-600">{STEP_LABEL[e.step] ?? e.step}</span>}
        <span className="ml-auto text-[10px] text-slate-400">t = {e.t} min</span>
      </div>
      <p className="whitespace-pre-wrap text-slate-800 leading-snug">{e.text}</p>
    </div>
  );
}

// Types d'événements du jumeau v1 mis en couleur (le texte français vient du moteur).
const RED_EVENTS = new Set(["incident", "alarm_raised", "alarm_worsened", "breakdown", "interlock", "guardrail_triggered", "safety_stop"]);
const AMBER_EVENTS = new Set(["early_warning", "approval_requested", "action_approved", "action_rejected", "escalation", "clock_auto_resumed"]);

function SystemLine({ e }: { e: TwinEvent }) {
  const tone = RED_EVENTS.has(e.type)
    ? "text-red-700"
    : AMBER_EVENTS.has(e.type) || e.type.startsWith("decision")
      ? "text-amber-700"
      : "text-slate-500";
  return (
    <div className={`flex gap-2 text-[11px] ${tone}`}>
      <span className="shrink-0 tabular-nums text-slate-400">t={e.t}</span>
      <span>{describeEvent(e)}</span>
    </div>
  );
}

function describeEvent(e: TwinEvent): string {
  const s = (k: string) => (e[k] == null ? "" : String(e[k]));
  switch (e.type) {
    case "incident":
      return `⚠ Incident ${s("incident")} : ${INCIDENT_LABEL[s("incident_type")] ?? s("incident_type")}`;
    case "incident_resolved":
      return `✓ Incident ${s("incident")} résolu`;
    case "delivery":
      return `Livraison : ${s("qty")} × ${s("part")}`;
    case "simulation":
      return `Simulation « ${s("action") || "ne rien faire"} » : ${s("cars_ok_gained")} véh., coût ${
        typeof e.cost_added === "number" ? formatEuro(e.cost_added) : s("cost_added")
      }`;
    case "decision_proposed":
      return `Décision ${s("decision")} proposée par ${s("agent")} : ${s("chosen")} (risque ${s("risk")})`;
    case "decision_approved":
      return `Décision ${s("decision")} ${DECISION_STATUS_LABEL.approved.toLowerCase()} par ${s("by")}`;
    case "decision_rejected":
      return `Décision ${s("decision")} ${DECISION_STATUS_LABEL.rejected.toLowerCase()} par ${s("by")}`;
    case "action_applied":
      return `Action appliquée : ${s("action")} (${s("incident")})`;
    case "webhook_sent":
      return `Alerte envoyée à OpenClaw (HTTP ${s("status")})`;
    case "webhook_error":
      return `Échec de l'alerte OpenClaw : ${s("error")}`;
    case "reset":
      return "Ligne remise à zéro";
    default:
      // Jumeau v1 : chaque événement porte déjà son texte en français.
      return typeof e.text === "string" && e.text ? e.text : e.type;
  }
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] ${
        active ? "border-slate-800 bg-slate-800 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
      }`}
    >
      {children}
    </button>
  );
}
