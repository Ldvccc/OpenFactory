// Client de connexion au jumeau (backend FastAPI de Ludo) avec repli en mode démo locale
// tant que le contrat à 6 postes (factory_state.json, §9 du dossier v3) n'est pas exposé.

import { STATIONS, StationStatus } from "./stations";

export interface LiveStationState {
  status: StationStatus;
  rawStatus: string; // statut brut renvoyé par le jumeau (ok, degraded, alert, blocked, down)
  sourceStation: string | null; // nom du poste côté jumeau (starter à 5 postes), null en mode démo
  queue: number | null; // niveau du tampon de sortie, null pour le contrôle qualité
  bufferMax: number | null;
  throughputVph: number;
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

export type IncidentType = "robot_failure" | "stock_out" | "quality_drift";

export interface TwinIncident {
  id: string;
  type: IncidentType | string;
  status: "open" | "mitigating" | "resolved" | string;
  t_open: number;
  t_closed: number | null;
  details: Record<string, unknown> & { station?: string; robot?: string; part?: string };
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

export interface LiveTwinState {
  t: number; // minute simulée
  paused: boolean;
  source: "live" | "demo";
  stations: Record<string, LiveStationState>;
  kpis: LiveKpis;
  // Données brutes du jumeau, exposées telles quelles (vides en mode démo : rien n'est inventé).
  incidents: TwinIncident[];
  decisions: TwinDecision[];
  robots: Record<string, string> | null;
  stock: Record<string, number> | null;
  pendingDeliveries: { part: string; qty: number; at: number }[];
  montageBlockedBy: string | null;
}

const TWIN_URL = process.env.NEXT_PUBLIC_TWIN_URL ?? "http://127.0.0.1:8000";

// Mapping provisoire : noms de postes du starter (5) -> slugs cible (6, dossier v3).
// À retirer dès que Ludo expose les 6 postes nommément dans /state.
export const STARTER_TO_V3: Record<string, string> = {
  magasin: "stamp", // approximation : le starter n'a pas d'emboutissage dédié
  ferrage: "weld",
  peinture: "paint",
  montage: "trim", // le starter fusionne habillage + mariage sous "montage"
  controle: "qc",
};

export const V3_TO_STARTER: Record<string, string> = Object.fromEntries(
  Object.entries(STARTER_TO_V3).map(([starter, v3]) => [v3, starter]),
);

/** Poste v3 concerné par un incident (via `details.station` renvoyé par le jumeau). */
export function incidentStationId(inc: TwinIncident): string | null {
  const s = inc.details?.station;
  return typeof s === "string" ? (STARTER_TO_V3[s] ?? null) : null;
}

function demoState(tSeed: number): LiveTwinState {
  // Génère un état plausible et stable (pas aléatoire à chaque appel) pour prévisualiser l'UI
  // sans backend branché. Les valeurs suivent le scénario phare du dossier v3 (ferrage).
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

export async function fetchTwinState(): Promise<LiveTwinState> {
  try {
    const res = await fetch(`${TWIN_URL}/state`, { cache: "no-store", signal: AbortSignal.timeout(1500) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw = await res.json();

    const stations: Record<string, LiveStationState> = {};
    for (const [starterName, v3Id] of Object.entries(STARTER_TO_V3)) {
      const s = raw.stations?.[starterName];
      if (!s) continue;
      const def = STATIONS.find((d) => d.id === v3Id);
      stations[v3Id] = {
        status: mapStarterStatus(s.status),
        rawStatus: String(s.status),
        sourceStation: starterName,
        queue: s.queue ?? def?.bufferInitial ?? null,
        bufferMax: def?.bufferMax ?? null,
        throughputVph: raw.kpis?.throughput_per_hour ?? def?.capacityVph ?? 0,
      };
    }

    return {
      t: raw.t ?? 0,
      paused: !!raw.paused,
      source: "live",
      stations,
      kpis: {
        throughputPerHour: raw.kpis?.throughput_per_hour ?? 0,
        nominalPerHour: raw.kpis?.nominal_per_hour ?? 60,
        carsOk: raw.kpis?.cars_ok ?? 0,
        carsRejected: raw.kpis?.cars_rejected ?? 0,
        delayVsPlanCars: raw.kpis?.delay_vs_plan_cars ?? 0,
        // Le jumeau renvoie un ratio (0.02) ; le front affiche des %.
        defectRate: (raw.kpis?.defect_rate ?? 0) * 100,
        totalCost: raw.kpis?.total_cost ?? 0,
        lossSinceOpenIncident: raw.kpis?.loss_since_open_incident ?? 0,
        oeePct: raw.kpis?.oee_pct ?? 85,
      },
      incidents: Array.isArray(raw.incidents) ? raw.incidents : [],
      decisions: Array.isArray(raw.decisions) ? raw.decisions : [],
      robots: raw.robots ?? null,
      stock: raw.stock ?? null,
      pendingDeliveries: Array.isArray(raw.pending_deliveries) ? raw.pending_deliveries : [],
      montageBlockedBy: raw.montage_blocked_by ?? null,
    };
  } catch {
    // Backend indisponible : mode démo local pour continuer à travailler l'UI.
    const seed = Math.floor(Date.now() / 1000) % 90;
    return demoState(seed);
  }
}

/** Catalogue des actions (`GET /actions`) : libellé, risque, coût, type d'incident traité. */
export async function fetchActions(): Promise<ActionCatalogue | null> {
  try {
    const res = await fetch(`${TWIN_URL}/actions`, { cache: "no-store", signal: AbortSignal.timeout(1500) });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/** Événements d'id > `since` (`GET /events`), null si le jumeau ne répond pas. */
export async function fetchEvents(since: number): Promise<TwinEvent[] | null> {
  try {
    const res = await fetch(`${TWIN_URL}/events?since=${since}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/** Validation ou refus humain d'une décision en attente (`POST /decisions/{id}/approve|reject`). */
export async function answerDecision(
  decisionId: string,
  answer: "approve" | "reject",
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${TWIN_URL}/decisions/${encodeURIComponent(decisionId)}/${answer}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ by: "superviseur-ecran" }),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      return { ok: false, error: body?.detail ?? `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "jumeau injoignable" };
  }
}

function mapStarterStatus(s: string): StationStatus {
  switch (s) {
    case "ok":
      return "ok";
    case "degraded":
    case "alert":
      return "warning";
    case "blocked":
      return "critical";
    case "down":
      return "down";
    default:
      return "ok";
  }
}
