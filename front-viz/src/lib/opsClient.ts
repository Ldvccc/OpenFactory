// Client du service ops des agents (agents/ops/server.py, contrat docs/api-agents.md).
// Lecture seule : l'écran n'accuse jamais réception et ne termine jamais une tâche à la place
// d'un badge (POST /tasks/{id}/ack|done restent réservés au hardware).

export const OPS_URL = (process.env.NEXT_PUBLIC_OPS_URL ?? "http://127.0.0.1:8001").replace(/\/$/, "");

export interface MarketPrice {
  id: number;
  material: string;
  value: number | null; // nul si aucune source ne donne de chiffre (l'agent n'invente pas)
  unit: string | null;
  currency: string | null;
  trend: "up" | "down" | "stable" | "unknown" | string | null;
  source_url: string | null;
  published: string | null;
  note: string | null;
  created_at: string;
}

export interface Badge {
  id: string;
  name: string;
  role: string;
  station: string;
}

export interface OpsTask {
  id: string; // « task-N »
  incident_id: string | null;
  badge: string;
  priority: number | null;
  instruction: string;
  decision_id: string | null;
  status: "sent" | "ack" | "done" | string;
  ack_by: string | null;
  done_by: string | null;
  note: string | null;
  created_at: string;
  updated_at: string | null;
}

export interface OpsEvent {
  id: number;
  type: string;
  created_at: string;
  [key: string]: unknown;
}

export interface OpsSnapshot {
  reachable: boolean;
  prices: MarketPrice[];
  badges: Badge[];
  tasks: OpsTask[];
}

// The ops service is optional. When it does not answer, wait before trying again instead of polling it
// every few seconds (each refused connection is logged as an error in the browser console).
const RETRY_AFTER_MS = 30_000;
let downUntil = 0;

async function get<T>(path: string): Promise<T | null> {
  if (Date.now() < downUntil) return null;
  try {
    const res = await fetch(`${OPS_URL}${path}`, { cache: "no-store", signal: AbortSignal.timeout(2000) });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    downUntil = Date.now() + RETRY_AFTER_MS;
    return null;
  }
}

/** Prix marché, badges et tâches. `reachable: false` si le service ops ne répond pas. */
export async function fetchOps(): Promise<OpsSnapshot> {
  // One request first: if the service is down, the other two are not sent at all.
  const prices = await get<MarketPrice[]>("/market/prices");
  const [badges, tasks] = await Promise.all([get<Badge[]>("/badges"), get<OpsTask[]>("/tasks")]);
  return {
    reachable: prices != null || badges != null || tasks != null,
    prices: prices ?? [],
    badges: badges ?? [],
    tasks: tasks ?? [],
  };
}

/** Événements du service ops (task_sent, task_ack, task_done, market_price, memory_written…). */
export async function fetchOpsEvents(since: number): Promise<OpsEvent[] | null> {
  return get<OpsEvent[]>(`/events?since=${since}`);
}
