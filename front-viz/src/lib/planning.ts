// Planification de production : types et appels de l'API /api/v1/planning du jumeau.
// On décrit la production voulue dans une conversation ; l'agent d'optimisation (ou, en attendant,
// l'assistant de démonstration) raisonne, lance des simulations et propose un réglage machine.
// Le moteur calcule tous les chiffres.

import { twinApi } from "@/lib/twinClient";

export interface PlanModel {
  id: string;
  label: string;
  value_eur: number;
  work_content: Record<string, number>;
  note?: string;
}

export interface PlanStationLever {
  id: string;
  name: string;
  capacity_vph: number;
  min: number;
  max: number;
  parameter: string;
  nominal: number;
  unit: string;
  inverse?: boolean;
  limit?: string;
}

export interface Lever {
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  default: number;
}

export interface PlanCatalog {
  models: PlanModel[];
  stations: PlanStationLever[];
  levers: { rate_increase_pct: Lever; overtime_min: Lever; station_speed_pct: { label: string; unit: string; default: number; step: number } };
  calendar: { shift_min: number; shifts_per_day: number; break_offset_min: number; break_duration_min: number; max_days: number };
  costs: Record<string, number>;
  quality: { base_first_pass_yield_pct: number; loss_pt_per_speed_pct: number };
  base_rate_vph: number;
  note: string;
}

export interface OrderLine {
  model: string;
  qty: number;
}

export interface PlanOrder {
  lines: OrderLine[];
  days: number;
  shifts_per_day: number;
}

export interface PlanParams {
  rate_increase_pct: number;
  overtime_min: number;
  station_speed_pct: Record<string, number>;
}

export interface PlanStationResult {
  id: string;
  name: string;
  mix_factor: number;
  speed_pct: number;
  parameter: string;
  parameter_unit: string;
  parameter_value: number;
  effective_capacity_vph: number;
  utilization_pct: number;
  starved_min: number;
  blocked_min: number;
  down_min: number;
  damage_peak: number;
}

export interface PlanResult {
  id: string;
  label: string | null;
  order: Omit<PlanOrder, "lines"> & { total_qty: number; shifts: number; available_min: number; lines: (OrderLine & { label: string })[] };
  params: PlanParams;
  feasible: boolean;
  on_time_without_overtime: boolean;
  completed: boolean;
  completion_min: number | null;
  completion: { day: number; shift: number; minute_in_shift: number; text: string } | null;
  available_min: number;
  produced_veh: number;
  produced_by_model: Record<string, number>;
  shortfall_veh: number;
  line_rate_vph: number;
  line_capacity_vph: number;
  bottleneck: string;
  bottleneck_note: string;
  stations: PlanStationResult[];
  breakdowns: { station: string; min: number; text: string }[];
  first_pass_yield_pct: number;
  rework_veh: number;
  value_eur: number;
  costs_eur: { overtime: number; late_penalty: number; rework: number; repairs: number };
  overtime_used_min: number;
  total_cost_eur: number;
  risk: "low" | "medium" | "high" | "failure";
  risk_label: string;
}

export interface PlanOptimization {
  study_id: string;
  method: string;
  method_label: string;
  evaluated: number;
  required_rate_vph: number;
  best_id: string | null;
  candidates: PlanResult[];
  note: string;
}

export interface PlanStudy {
  id: string;
  kind: "evaluate" | "optimize";
  at_min: number;
  by: string;
  best_id: string | null;
  order: PlanResult["order"];
  results: Pick<PlanResult, "id" | "label" | "feasible" | "completion_min" | "produced_veh" | "shortfall_veh" | "total_cost_eur" | "risk" | "risk_label" | "params" | "bottleneck">[];
}

/** Résultat résumé (étapes de raisonnement, variantes). */
export type PlanCompact = Pick<
  PlanResult,
  | "id"
  | "label"
  | "feasible"
  | "completion_min"
  | "produced_veh"
  | "shortfall_veh"
  | "total_cost_eur"
  | "risk"
  | "risk_label"
  | "params"
  | "bottleneck"
  | "on_time_without_overtime"
  | "completion"
  | "overtime_used_min"
  | "first_pass_yield_pct"
  | "line_rate_vph"
  | "breakdowns"
>;

export interface ChatStep {
  kind: "understand" | "analysis" | "simulation" | "search" | "decision" | "note";
  title: string;
  text: string;
  at: string;
  result?: Partial<PlanCompact> & { evaluated?: number; top?: PlanCompact[] };
}

export interface ChatMessage {
  id: string;
  at: string;
  role: "user" | "assistant";
  author: "human" | "agent" | "builtin";
  text: string;
  steps?: ChatStep[];
  proposal?: PlanResult | null;
  alternatives?: PlanCompact[];
  study_id?: string | null;
  done?: boolean;
}

export type AssistantMode = "agent" | "builtin";
export type ThreadStatus = "waiting" | "working" | "answered";

export interface ChatThread {
  id: string;
  title: string;
  status: ThreadStatus;
  handler: AssistantMode | null;
  created_at: string;
  updated_at: string;
  order: PlanResult["order"] | null;
  messages: ChatMessage[];
}

export interface ChatThreadSummary extends Omit<ChatThread, "messages"> {
  status_label: string;
  messages: number;
  last_text: string;
}

export interface AssistantInfo {
  mode: AssistantMode;
  mode_label: string;
  agent_timeout_s: number;
}

export const planningApi = {
  catalog: () => twinApi<{ catalog: PlanCatalog }>("/planning/catalog").then((r) => r.catalog),
  studies: () => twinApi<{ studies: PlanStudy[] }>("/planning/studies").then((r) => r.studies),
  threads: () => twinApi<AssistantInfo & { threads: ChatThreadSummary[] }>("/planning/threads"),
  thread: (id: string) => twinApi<AssistantInfo & { thread: ChatThread }>(`/planning/threads/${encodeURIComponent(id)}`),
  send: (text: string, token: string, threadId?: string | null) =>
    twinApi<AssistantInfo & { thread: ChatThread }>("/planning/threads", { text, thread_id: threadId ?? undefined }, token),
  fallback: (id: string, token: string) =>
    twinApi<{ thread: ChatThread }>(`/planning/threads/${encodeURIComponent(id)}/fallback`, {}, token),
  evaluate: (order: PlanOrder, params: PlanParams, token: string, label?: string) =>
    twinApi<{ study_id: string; result: PlanResult }>("/planning/evaluate", { order, params, label }, token),
  optimize: (order: PlanOrder, token: string) => twinApi<PlanOptimization>("/planning/optimize", { order }, token),
};

/** Valeur du paramètre physique d'une machine pour une vitesse en % (temps de cycle : inverse). */
export function physicalValue(s: PlanStationLever, pct: number): number {
  const v = s.inverse ? (s.nominal * 100) / pct : (s.nominal * pct) / 100;
  return Math.round(v * 100) / 100;
}

/** Contenu de travail moyen par poste pour le mix de l'ordre (même calcul que le moteur, pour l'aperçu). */
export function mixFactor(models: PlanModel[], lines: OrderLine[], station: string): number {
  const total = lines.reduce((a, l) => a + (l.qty || 0), 0);
  if (!total) return 1;
  return lines.reduce((a, l) => {
    const m = models.find((x) => x.id === l.model);
    return a + ((l.qty || 0) / total) * (m?.work_content[station] ?? 1);
  }, 0);
}
