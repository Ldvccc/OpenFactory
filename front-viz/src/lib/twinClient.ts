// Client du jumeau numérique : lit l'API v1 du backend (conteneur `twin`, shared/API.md) et la
// convertit dans les types d'interface du front. Repli en mode démo locale si le jumeau ne répond pas.
//
// Sources côté backend :
//   GET  /api/v1/state?view=all        état complet (postes, KPI, variables, alarmes, actions, options A/B/C)
//   GET  /api/v1/events?since=<seq>    journal (alarmes, pré-alertes, décisions, traces de l'agent…)
//   POST /api/v1/actions/{id}/approve  validation humaine (jeton humain, en-tête Authorization)
//   POST /api/v1/actions/{id}/reject   refus humain

import { STATIONS, StationStatus } from "./stations";

export interface LiveVariable {
  id: string;
  tag: string;
  machine: string;
  label: string;
  type: "analog" | "enum" | "tor";
  value: number | string | boolean | null;
  unit: string | null;
  status: "normal" | "warning" | "critical" | "unknown";
  direction?: string | null;
  warn?: number | string | null;
  crit?: number | string | null;
  values?: Record<string, string>;
  signal?: boolean;
  safety?: boolean;
  dataset?: string | null; // signal réel rejoué (jeu de données public)
}

export interface EquipmentRef {
  reference: string;
  specs: { label: string; value: string; unit: string }[];
  sources: { label: string; url: string }[];
  data?: string;
}

export interface TwinDataset {
  id: string;
  label: string;
  short: string;
  license: string;
  citation: string;
  url: string;
  note: string;
  station: string;
  machine: string;
  available: boolean;
  current_sequence: string;
  position: number;
  sequences: Record<string, { label: string; cycles: number; signature?: string | null }>;
}

export interface LiveMachine {
  id: string;
  label: string;
  variables: string[];
  equipment?: EquipmentRef;
  fault?: { effect: string; label?: string; capacity_pct?: number; default_mode?: string; modes?: Record<string, string> };
}

export interface LiveStationState {
  status: StationStatus;
  rawStatus: string; // état de l'automate du poste (marche, famine, casse, verrouillage…)
  sourceStation: string | null; // identifiant du poste côté jumeau, null en mode démo
  queue: number | null; // file d'entrée du poste (tampon venant du poste amont), null pour le premier poste
  bufferMax: number | null;
  throughputVph: number; // débit réel du poste (mesuré par le jumeau)
  andon?: string; // couleur de la colonne lumineuse (green, orange, red, blue)
  healthPct?: number;
  loadPct?: number;
  machines?: LiveMachine[];
  interlock?: { kind: string; labels: string[] } | null;
  blockedBy?: string | null; // poste arrêté en aval qui bloque celui-ci
  starvedBy?: string | null; // poste arrêté en amont qui l'affame
  faultId?: string | null; // panne injectée en cours sur ce poste
  capacityVph?: number; // capacité nominale du poste (jumeau)
  availabilityPct?: number;
  downReason?: string | null;
  lastMaintenanceH?: number;
}

export interface TwinFault {
  id: string;
  station: string;
  station_name: string;
  machine: string | null;
  machine_label: string;
  effect: "stop" | "degraded" | "data";
  mode_label?: string;
  dataset_short?: string;
  capacity_pct: number | null;
  detail?: string | null;
  started_at_min: number;
  until_min: number | null;
  status: "active" | "repaired";
  repaired_at_min: number | null;
}

export interface TwinImpact {
  station: string;
  effect: "blocked" | "starved" | "limited";
  cause_station: string;
  eta_min: number;
  at_min: number;
  already: boolean;
  buffer_veh?: number;
  buffer_max?: number;
  text: string;
}

export interface LiveKpis {
  throughputPerHour: number;
  nominalPerHour: number;
  carsOk: number;
  carsRejected: number;
  delayVsPlanCars: number;
  defectRate: number;
  totalCost: number;
  lossSinceOpenIncident: number;
  oeePct: number;
}

export type IncidentType = "process" | "breakdown" | "interlock" | "request" | string;

export interface TwinIncident {
  id: string;
  type: IncidentType;
  status: "open" | "mitigating" | "resolved" | string;
  t_open: number;
  t_closed: number | null;
  details: Record<string, unknown> & { station?: string; robot?: string; part?: string; title?: string };
}

export interface TwinDecisionOption {
  action: string;
  projected?: Record<string, unknown> | null;
}

export interface TwinDecision {
  id: string;
  incident: string;
  agent: string;
  options: TwinDecisionOption[];
  chosen: string;
  rationale: string;
  risk: "low" | "high" | string;
  status: "pending_approval" | "applied_auto" | "approved" | "rejected" | string;
  t: number;
}

export interface TwinAction {
  label: string;
  risk: "low" | "high" | string;
  cost: number;
  fixes: string;
  [key: string]: unknown;
}

export type ActionCatalogue = Record<string, TwinAction>;

export interface TwinEvent {
  id: number;
  t: number;
  type: string;
  agent?: string;
  step?: string;
  text?: string;
  [key: string]: unknown;
}

export interface LiveClock {
  speed: number;
  paused: boolean;
  pauseReason: string | null; // "auto" : l'agent analyse (pause automatique), "manual" : pause posée
  pauseEvent: string | null;
  autoResumeInS: number | null;
  onBreak: boolean;
  nextBreakInMin: number | null;
}

export interface LiveTwinState {
  t: number; // minute simulée
  paused: boolean; // usine à l'arrêt (pause équipe ou pause manuelle) : postes affichés en gris
  source: "live" | "demo";
  stations: Record<string, LiveStationState>;
  kpis: LiveKpis;
  incidents: TwinIncident[];
  decisions: TwinDecision[];
  robots: Record<string, string> | null;
  stock: Record<string, number> | null;
  pendingDeliveries: { part: string; qty: number; at: number }[];
  montageBlockedBy: string | null;
  // Données propres au jumeau v1 (absentes en mode démo).
  clock?: LiveClock;
  variables?: Record<string, LiveVariable>;
  forecasts?: { variable: string; station: string; level: string; eta_min: number; at_min: number; text: string }[];
  scenario?: { id: string | null; active: boolean; label?: string | null };
  faults?: TwinFault[];
  impacts?: TwinImpact[];
  datasets?: TwinDataset[];
  // Raisonnement de l'agent tel que stocké par le jumeau (POST /agent/trace, /agent/diagnosis).
  agent?: LiveAgentState;
  alarms?: LiveAlarm[];
  pendingAction?: LivePendingAction | null;
  context?: { escalationRole?: string | null; escalationLevel?: number; onCall?: { role?: string; channel?: string } | null };
  kpisRaw?: { lostValueEur: number; cumulatedCostEur: number; deltaVeh: number; vehiclesLost: number; extraCostsEur: number; oeePct: number };
}

export interface LiveAgentState {
  step: string | null;
  diagnosis: { root_cause: string; confidence: number; evidence: string[]; at_min: number } | null;
  recommendation: string | null;
  trace: { min: number; step: string; text: string }[];
}

export interface LiveAlarm {
  id: string;
  key: string;
  station: string | null;
  severity: string;
  title: string;
  variables: string[];
  status: string;
  raisedAt: number;
  resolvedAt: number | null;
  ownerRole: string | null;
  escalated: boolean;
}

export interface LivePendingAction {
  id: string;
  optionId: string | null;
  label: string;
  status: string;
  createdAt: number;
  rationale: string | null;
  totalCostEur: number | null;
  vehiclesLost: number | null;
}

// Par défaut, même origine : Next.js relaie /api/v1 vers le jumeau (next.config.ts), un seul lien.
// NEXT_PUBLIC_TWIN_URL permet encore de viser directement un jumeau (ex. http://127.0.0.1:8080).
const TWIN_URL = (process.env.NEXT_PUBLIC_TWIN_URL ?? "").replace(/\/$/, "");
export const API = `${TWIN_URL}/api/v1`;
const STATION_IDS = new Set(STATIONS.map((s) => s.id));

/** Poste concerné par un incident (`details.station` renvoyé par le jumeau). */
export function incidentStationId(inc: TwinIncident): string | null {
  const s = inc.details?.station;
  return typeof s === "string" && STATION_IDS.has(s) ? s : null;
}

// ------------------------------------------------------------------ mode démo (jumeau injoignable)
function demoState(tSeed: number): LiveTwinState {
  // État plausible et stable pour prévisualiser l'UI sans backend (scénario phare du dossier v3).
  const t = tSeed;
  const stations: Record<string, LiveStationState> = {};
  // Files d'ENTRÉE (même sémantique que le jumeau) : tampon initial du poste amont. Ferrage arrêté
  // => les tôles s'accumulent avant lui et l'aval se vide.
  const weldStop = t > 40 ? t - 40 : 0;
  STATIONS.forEach((s, i) => {
    const isWeld = s.id === "weld";
    const status: StationStatus = isWeld && t > 10 ? (t > 40 ? "down" : "warning") : "ok";
    const upstream = STATIONS[i - 1];
    let queue = upstream?.bufferInitial ?? null;
    if (queue != null && s.id === "weld") queue = Math.min(upstream.bufferMax ?? queue, queue + weldStop);
    if (queue != null && s.id === "paint") queue = Math.max(0, queue - weldStop);
    stations[s.id] = {
      status,
      rawStatus: status,
      sourceStation: null,
      queue,
      bufferMax: s.bufferMax,
      throughputVph: isWeld && t > 10 ? Math.max(0, s.capacityVph * (t > 40 ? 0 : 0.68)) : s.capacityVph,
    };
  });
  return {
    t,
    paused: false,
    source: "demo",
    stations,
    kpis: {
      throughputPerHour: 60,
      nominalPerHour: 60,
      carsOk: Math.round((t / 60) * 58),
      carsRejected: Math.round((t / 60) * 1.2),
      delayVsPlanCars: t > 10 ? Math.round((t - 10) * 0.25) : 0,
      defectRate: t > 10 ? 1.6 : 0.5,
      totalCost: t > 10 ? Math.round((t - 10) * 133) : 0,
      lossSinceOpenIncident: t > 10 ? Math.round((t - 10) * 133) : 0,
      oeePct: t > 10 ? 78 : 85,
    },
    incidents: [],
    decisions: [],
    robots: null,
    stock: null,
    pendingDeliveries: [],
    montageBlockedBy: null,
  };
}

// ------------------------------------------------------------------ conversion de l'état v1
/* eslint-disable @typescript-eslint/no-explicit-any */
type Raw = any;

function stationStatus(st: Raw): StationStatus {
  // statut v1 : normal | warning | critical | stopped (+ raison : breakdown, repair, interlock…)
  if (st.status === "critical") return st.reason === "breakdown" ? "down" : "critical";
  if (st.status === "stopped") return "down"; // arrêt (réparation, maintenance, arrêt demandé)
  if (st.status === "warning") return "warning";
  // Poste sain mais arrêté par la ligne : bloqué par l'aval ou en famine à cause de l'amont.
  if (st.blocked_by || st.starved_by) return "warning";
  return "ok";
}

/** Type d'incident à partir de la clé d'alarme du jumeau (ex. "weld:process" -> "process"). */
function incidentKind(key: string): IncidentType {
  return key.split(":")[1] ?? key;
}

function toIncidents(raw: Raw): TwinIncident[] {
  const stations: Raw[] = raw.stations ?? [];
  const alarms: TwinIncident[] = (raw.alarms ?? []).map((a: Raw) => {
    const st = stations.find((s) => s.id === a.station);
    // Alarme ouverte sur un poste en réparation / maintenance : action corrective en cours.
    const mitigating = a.status === "open" && st && (st.down_reason === "repair" || st.down_reason === "maintenance");
    return {
      id: a.id,
      type: incidentKind(a.key),
      status: a.status === "resolved" ? "resolved" : mitigating ? "mitigating" : "open",
      t_open: a.raised_at_min,
      t_closed: a.resolved_at_min ?? null,
      details: { station: a.station ?? undefined, title: a.title, severity: a.severity, variables: a.variables },
    };
  });
  // Pré-alertes du moteur (prévisions) sur un poste sans alarme ouverte : l'incident est anticipé.
  const minute = raw.clock?.sim_minute ?? 0;
  const forecasts: Raw[] = raw.forecasts ?? [];
  const anticipated: TwinIncident[] = [];
  for (const sid of [...new Set(forecasts.map((f) => f.station as string))]) {
    if (alarms.some((a) => a.status !== "resolved" && a.details.station === sid)) continue;
    const first = forecasts.find((f) => f.station === sid);
    anticipated.push({
      id: `prev-${sid}`,
      type: "forecast",
      status: "open",
      t_open: minute,
      t_closed: null,
      details: { station: sid, title: first?.text, variables: forecasts.filter((f) => f.station === sid).map((f) => f.variable) },
    });
  }
  return [...alarms, ...anticipated];
}

/** Risque calculé par le moteur : low | medium | high | failure (casse certaine). */
function riskLevel(risk: string | undefined): string {
  return risk ?? "low";
}

function decisionStatus(status: string): string {
  switch (status) {
    case "pending":
      return "pending_approval";
    case "executed":
      return "applied_auto";
    default:
      return status; // approved | rejected | superseded
  }
}

function toDecisions(raw: Raw, incidents: TwinIncident[]): TwinDecision[] {
  const options: Raw[] = raw.agent?.options ?? [];
  return (raw.actions ?? []).map((a: Raw) => {
    const station = a.actions?.find((x: Raw) => x.station)?.station ?? null;
    const related =
      [...incidents].reverse().find((i) => i.t_open <= a.created_at_min && i.details.station === station) ??
      [...incidents].reverse().find((i) => i.t_open <= a.created_at_min && i.type !== "request") ??
      incidents[incidents.length - 1];
    const fromOptions = options.some((o) => o.id === a.option_id);
    const shown: TwinDecisionOption[] = (fromOptions ? options : [{ ...a.simulation, id: a.option_id, label: a.label }]).map(
      (o: Raw) => ({
        action: o.id,
        projected: {
          cost_added: o.total_cost_eur,
          cars_ok_gained: o.delta_veh,
          "véh. perdus": o.vehicles_lost,
          risque: o.risk_label ?? o.risk,
        },
      }),
    );
    return {
      id: a.id,
      incident: related?.id ?? "",
      agent: "openclaw",
      options: shown,
      chosen: a.option_id,
      rationale: a.rationale ?? "",
      risk: riskLevel(a.simulation?.risk),
      status: decisionStatus(a.status),
      t: a.created_at_min,
    };
  });
}

function toState(raw: Raw): LiveTwinState {
  const buffers: Raw[] = raw.buffers ?? [];
  const vars: Record<string, LiveVariable> = {};
  for (const v of raw.variables ?? []) vars[v.id] = v;

  const stations: Record<string, LiveStationState> = {};
  for (const st of raw.stations ?? []) {
    // Convention du front (lib/flow.ts) : `queue` = file d'ENTRÉE du poste, c'est-à-dire le tampon
    // venant du poste amont. Le tampon de sortie du poste i se lit sur la file d'entrée du poste i+1.
    const inBuf = buffers.find((b) => b.to === st.id);
    stations[st.id] = {
      status: stationStatus(st),
      rawStatus: st.plc_state ?? st.status,
      sourceStation: st.id,
      queue: inBuf ? inBuf.level_veh : null,
      bufferMax: inBuf ? inBuf.max_veh : null,
      throughputVph: st.throughput_vph ?? 0,
      andon: st.andon,
      healthPct: st.health_pct,
      loadPct: st.load_pct,
      machines: st.machines,
      interlock: st.interlock ?? null,
      blockedBy: st.blocked_by ?? null,
      starvedBy: st.starved_by ?? null,
      faultId: st.fault_id ?? null,
      capacityVph: st.capacity_vph,
      availabilityPct: st.availability_pct,
      downReason: st.down_reason ?? null,
      lastMaintenanceH: st.last_maintenance_h,
    };
  }

  const weld = (raw.stations ?? []).find((s: Raw) => s.id === "weld");
  const robotsState = weld?.down_reason === "breakdown" ? "down" : weld?.status === "warning" ? "degraded" : "ok";
  const k = raw.kpis ?? {};
  const c = raw.clock ?? {};
  const incidents = toIncidents(raw);
  const firstPass = vars["qc.first_pass"]?.value;

  return {
    t: c.sim_minute ?? 0,
    // Pause équipe ou pause manuelle : usine arrêtée. La pause automatique (agent qui analyse) laisse
    // voir l'état réel des postes, signalé par `clock.pauseReason`.
    paused: !!c.on_break || (!!c.paused && c.pause_reason !== "auto"),
    source: "live",
    stations,
    kpis: {
      throughputPerHour: k.throughput_vph ?? 0,
      nominalPerHour: k.target_rate_vph ?? 60,
      carsOk: k.vehicles_produced ?? 0,
      carsRejected: 0, // le jumeau ne compte pas de rebuts : rien n'est inventé
      delayVsPlanCars: -(k.delta_veh ?? 0),
      defectRate: typeof firstPass === "number" ? 100 - firstPass : 0,
      totalCost: k.cumulated_cost_eur ?? 0,
      lossSinceOpenIncident: k.lost_value_eur ?? 0,
      oeePct: k.oee_pct ?? 0,
    },
    incidents,
    decisions: toDecisions(raw, incidents),
    robots: weld ? { R1: robotsState, R2: robotsState, R3: robotsState, R4: robotsState } : null,
    stock: null,
    pendingDeliveries: [],
    montageBlockedBy: null,
    clock: {
      speed: c.speed ?? 60,
      paused: !!c.paused,
      pauseReason: c.pause_reason ?? null,
      pauseEvent: c.pause_event ?? null,
      autoResumeInS: c.auto_resume_in_s ?? null,
      onBreak: !!c.on_break,
      nextBreakInMin: c.next_break_in_min ?? null,
    },
    variables: vars,
    forecasts: raw.forecasts ?? [],
    scenario: raw.scenario,
    faults: raw.faults ?? [],
    impacts: raw.impacts ?? [],
    datasets: raw.datasets ?? [],
    agent: raw.agent
      ? {
          step: raw.agent.step ?? null,
          diagnosis: raw.agent.diagnosis ?? null,
          recommendation: raw.agent.recommendation ?? null,
          trace: raw.agent.trace ?? [],
        }
      : undefined,
    alarms: (raw.alarms ?? []).map((a: Raw) => ({
      id: a.id,
      key: a.key,
      station: a.station ?? null,
      severity: a.severity,
      title: a.title,
      variables: a.variables ?? [],
      status: a.status,
      raisedAt: a.raised_at_min,
      resolvedAt: a.resolved_at_min ?? null,
      ownerRole: a.owner_role ?? null,
      escalated: !!a.escalated,
    })),
    pendingAction: raw.pending_action
      ? {
          id: raw.pending_action.id,
          optionId: raw.pending_action.option_id ?? null,
          label: raw.pending_action.label,
          status: raw.pending_action.status,
          createdAt: raw.pending_action.created_at_min,
          rationale: raw.pending_action.rationale ?? null,
          totalCostEur: raw.pending_action.simulation?.total_cost_eur ?? null,
          vehiclesLost: raw.pending_action.simulation?.vehicles_lost ?? null,
        }
      : null,
    context: raw.context
      ? {
          escalationRole: raw.context.escalation_role ?? null,
          escalationLevel: raw.context.escalation_level ?? 0,
          onCall: raw.context.on_call ?? null,
        }
      : undefined,
    kpisRaw: {
      lostValueEur: k.lost_value_eur ?? 0,
      cumulatedCostEur: k.cumulated_cost_eur ?? 0,
      deltaVeh: k.delta_veh ?? 0,
      vehiclesLost: k.vehicles_lost ?? 0,
      extraCostsEur: k.extra_costs_eur ?? 0,
      oeePct: k.oee_pct ?? 0,
    },
  };
}

let lastOptions: Raw[] = [];

export async function fetchTwinState(): Promise<LiveTwinState> {
  try {
    const res = await fetch(`${API}/state?view=all`, { cache: "no-store", signal: AbortSignal.timeout(2500) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = await res.json();
    lastOptions = body.state?.agent?.options ?? [];
    return toState(body.state);
  } catch {
    // Jumeau indisponible : mode démo local pour continuer à travailler l'UI.
    const seed = Math.floor(Date.now() / 1000) % 90;
    return demoState(seed);
  }
}

/** Catalogue des options comparées par le moteur (A/B/C) : libellé, risque, coût engagé. */
export async function fetchActions(): Promise<ActionCatalogue | null> {
  try {
    const res = await fetch(`${API}/state`, { cache: "no-store", signal: AbortSignal.timeout(2500) });
    if (!res.ok) return null;
    const body = await res.json();
    const options: Raw[] = body.state?.agent?.options ?? lastOptions;
    const scenario = body.state?.scenario?.id ?? "";
    const catalogue: ActionCatalogue = {};
    for (const o of options) {
      catalogue[o.id] = { label: o.label, risk: riskLevel(o.risk), cost: o.extra_cost_eur ?? 0, fixes: scenario };
    }
    return Object.keys(catalogue).length ? catalogue : null;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ historique d'une variable
export interface HistoryPoint {
  min: number;
  value: number | string | boolean | null;
}

/** 60 dernières minutes simulées d'une variable (`GET /api/v1/history/{variable}`), null si indisponible. */
export async function fetchHistory(variable: string, last = 60): Promise<{ unit: string | null; points: HistoryPoint[] } | null> {
  try {
    const res = await fetch(`${API}/history/${encodeURIComponent(variable)}?last=${last}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const body = await res.json();
    return { unit: body.unit ?? null, points: body.history ?? [] };
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ journal
const AGENT_STEP: Record<string, string> = {
  observe: "Observation",
  diagnose: "Diagnostic",
  simulate: "Simulation",
  recommend: "Recommandation",
  notify: "Notification",
  monitor: "Surveillance",
  escalate: "Escalade",
};

function toEvent(e: Raw): TwinEvent {
  const base: TwinEvent = { ...e, id: e.seq, t: e.min, type: e.type, text: e.text };
  if (e.type === "agent_trace" || e.type === "agent_diagnosis") {
    return { ...base, type: "agent_log", agent: "openclaw", step: AGENT_STEP[e.step] ?? e.step };
  }
  if (e.type === "chat") {
    return { ...base, type: "agent_log", agent: e.author === "human" ? "astreinte" : "openclaw", step: "Message" };
  }
  return base;
}

/** Événements de numéro > `since` (`GET /api/v1/events`), null si le jumeau ne répond pas. */
export async function fetchEvents(since: number): Promise<TwinEvent[] | null> {
  try {
    const res = await fetch(`${API}/events?since=${since}&limit=500`, {
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const body = await res.json();
    return (body.events ?? []).map(toEvent);
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ décision humaine
const TOKEN_KEY = "openfactory.humanToken";

/** Jeton humain mémorisé pour la session (partagé entre le synoptique et la page backend). */
export function storedHumanToken(): string {
  try {
    return typeof window === "undefined" ? "" : window.sessionStorage.getItem(TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}

export function storeHumanToken(token: string): void {
  try {
    if (token) window.sessionStorage.setItem(TOKEN_KEY, token);
    else window.sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    /* stockage indisponible */
  }
}

/** Appel à l'API du jumeau. Lève une erreur avec le message français renvoyé par le moteur. */
export async function twinApi<T = Record<string, unknown>>(path: string, body?: unknown, token?: string): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(60000),
  });
  const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
  if (!res.ok || data.ok === false) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data as T;
}

/** Jeton humain de l'astreinte : demandé une fois, gardé pour la session du navigateur, jamais dans le code. */
function humanToken(forceAsk = false): string | null {
  if (typeof window === "undefined") return null;
  let token: string | null = null;
  try {
    token = forceAsk ? null : window.sessionStorage.getItem(TOKEN_KEY);
  } catch {
    token = null;
  }
  if (!token) {
    token = window.prompt("Jeton humain (astreinte) pour valider ou refuser :")?.trim() || null;
    if (token) {
      try {
        window.sessionStorage.setItem(TOKEN_KEY, token);
      } catch {
        /* stockage indisponible : le jeton sera redemandé */
      }
    }
  }
  return token;
}

/** Validation ou refus humain d'une action en attente (`POST /api/v1/actions/{id}/approve|reject`). */
export async function answerDecision(
  decisionId: string,
  answer: "approve" | "reject",
): Promise<{ ok: true } | { ok: false; error: string }> {
  const send = async (token: string) =>
    fetch(`${API}/actions/${encodeURIComponent(decisionId)}/${answer}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(answer === "reject" ? { reason: "Refusé depuis l'écran superviseur" } : {}),
      signal: AbortSignal.timeout(5000),
    });
  try {
    let token = humanToken();
    if (!token) return { ok: false, error: "jeton humain requis" };
    let res = await send(token);
    if (res.status === 401 || res.status === 403) {
      token = humanToken(true); // jeton refusé : on le redemande une fois
      if (!token) return { ok: false, error: "jeton humain refusé" };
      res = await send(token);
    }
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      return { ok: false, error: body?.error ?? `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "jumeau injoignable" };
  }
}
