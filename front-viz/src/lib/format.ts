// Formatage commun des variables du jumeau (fiche poste, fiche machine, agent B).

import { LiveVariable } from "./twinClient";

export function formatValue(v: LiveVariable): string {
  if (v.value == null) return "N/A";
  if (v.type === "tor") return v.value ? "1 (vrai)" : "0 (faux)";
  if (v.type === "enum") return v.values?.[String(v.value)] ?? String(v.value);
  const n = typeof v.value === "number" ? v.value.toLocaleString("en-GB", { maximumFractionDigits: 2 }) : String(v.value);
  return v.unit && v.unit !== "-" ? `${n} ${v.unit}` : n;
}

export function formatThreshold(v: LiveVariable): string {
  if (v.type === "tor") return v.signal ? "cycle" : v.safety ? "safety" : "";
  if (!v.direction || v.direction === "enum") return v.direction === "enum" ? `${v.warn ?? ""} / ${v.crit ?? ""}` : "";
  const sym: Record<string, string> = { above: ">", below: "<", deviation_pct: "deviation % >", deviation_abs: "deviation >" };
  return `${sym[v.direction] ?? v.direction} ${v.warn ?? "–"} / ${v.crit ?? "–"}`;
}

/** Seuils numériques absolus (pour tracer les lignes d'alerte sur un graphique), sinon null. */
export function numericThresholds(v: LiveVariable): { warn: number | null; crit: number | null } {
  if (v.direction !== "above" && v.direction !== "below") return { warn: null, crit: null };
  const n = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : null);
  return { warn: n(v.warn), crit: n(v.crit) };
}

export const VAR_STATUS_CLASS: Record<string, string> = {
  normal: "text-slate-900",
  warning: "text-amber-700 font-semibold",
  critical: "text-red-600 font-semibold",
  unknown: "text-slate-400",
};

export const VAR_STATUS_LABEL: Record<string, string> = {
  normal: "Normal",
  warning: "Warning",
  critical: "Critique",
  unknown: "N/A",
};
