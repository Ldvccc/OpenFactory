// Statut visuel d'un poste (code couleur commun 2D / 3D / panneaux).
// Vert = normal, orange = ralentissement ou alerte, rouge = panne ou anomalie,
// gris = arrêt (intervention, pause) ou donnée indisponible.

import { incidentStationId, LiveTwinState } from "./twinClient";
import { STATIONS } from "./stations";

export type VisualStatus = "ok" | "warning" | "fault" | "stopped";

export interface StationVisual {
  status: VisualStatus;
  label: string; // libellé court affiché à l'opérateur
  reason: string | null; // précision (ex. « ligne en pause », « pas de mesure du jumeau »)
}

export const VISUAL_COLOR: Record<VisualStatus, string> = {
  ok: "#16a34a",
  warning: "#ea8c00",
  fault: "#dc2626",
  stopped: "#94a3b8",
};

export const VISUAL_LEGEND: { status: VisualStatus; label: string }[] = [
  { status: "ok", label: "Normal operation" },
  { status: "warning", label: "Slowdown / warning" },
  { status: "fault", label: "Fault / anomaly" },
  { status: "stopped", label: "Stopped / unavailable" },
];

export function stationVisual(stationId: string, state: LiveTwinState | null): StationVisual {
  if (!state) return { status: "stopped", label: "Connecting…", reason: "twin state not received yet" };

  const live = state.stations[stationId];
  if (!live) {
    return { status: "stopped", label: "Not measured", reason: "the twin does not expose this station" };
  }
  if (state.paused) {
    return state.clock?.onBreak
      ? { status: "stopped", label: "Shift break", reason: "shift break: production stopped" }
      : { status: "stopped", label: "Paused", reason: "simulation paused" };
  }

  switch (live.status) {
    case "warning": {
      const name = (id: string | null | undefined) => STATIONS.find((s) => s.id === id)?.name ?? id ?? "";
      if (live.starvedBy) {
        return { status: "warning", label: "Starved", reason: `no more parts: ${name(live.starvedBy)} is stopped upstream` };
      }
      if (live.blockedBy) {
        return { status: "warning", label: "Blocked", reason: `output buffer full: ${name(live.blockedBy)} is stopped downstream` };
      }
      return {
        status: "warning",
        label: live.rawStatus === "degraded" ? "Slowed" : live.rawStatus === "starved" ? "Starved" : "Warning",
        reason: live.rawStatus === "blocked" ? "tampon aval plein" : null,
      };
    }
    case "critical":
      // Verrouillage de l'automate (signal terrain) ou défaut de sécurité : poste coupé.
      if (live.rawStatus === "safety") return { status: "fault", label: "Safety fault", reason: live.interlock?.labels.join(", ") ?? null };
      if (live.rawStatus === "interlock") return { status: "fault", label: "Interlocked", reason: live.interlock?.labels.join(", ") ?? null };
      return { status: "fault", label: "Blocked", reason: null };
    case "down": {
      // Arrêt volontaire (réparation, maintenance, arrêt décidé) ≠ panne non traitée.
      const planned: Record<string, string> = { repair: "Repair", maintenance: "Maintenance", stopped: "Stop requested" };
      if (planned[live.rawStatus]) {
        return { status: "stopped", label: planned[live.rawStatus], reason: "approved intervention in progress" };
      }
      const underIntervention = state.incidents.some(
        (i) => i.status === "mitigating" && incidentStationId(i) === stationId,
      );
      return underIntervention
        ? { status: "stopped", label: "Stopped (intervention)", reason: "corrective action in progress" }
        : { status: "fault", label: "Down", reason: live.rawStatus === "breakdown" ? "machine breakdown" : null };
    }
    default:
      return { status: "ok", label: "Normal", reason: null };
  }
}

export const INCIDENT_LABEL: Record<string, string> = {
  // Types d'alarme du jumeau v1
  process: "Process drift",
  breakdown: "Machine breakdown",
  interlock: "PLC interlock",
  request: "Rate request",
  forecast: "Early warning (forecast)",
  // Anciens types (starter)
  robot_failure: "Robot failure",
  stock_out: "Stock-out",
  quality_drift: "Quality drift",
};

export const INCIDENT_STATUS_LABEL: Record<string, string> = {
  open: "Open",
  mitigating: "Action in progress",
  resolved: "Resolved",
};

export const DECISION_STATUS_LABEL: Record<string, string> = {
  pending_approval: "Awaiting approval",
  applied_auto: "Applied automatically (low risk)",
  approved: "Approved",
  rejected: "Rejected",
  superseded: "Superseded by a new proposal",
};

export const RISK_LABEL: Record<string, string> = { low: "Low", medium: "Medium (monitor)", high: "High", failure: "Breakdown certain" };

export function formatEuro(n: number): string {
  return `€${Math.round(n).toLocaleString("en-GB")}`;
}
