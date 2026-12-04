// Statut visuel d'un poste (code couleur commun 2D / 3D / panneaux).
// Vert = normal, orange = ralentissement ou alerte, rouge = panne ou anomalie,
// gris = arrêt (intervention, pause) ou donnée indisponible.

import { incidentStationId, LiveTwinState } from "./twinClient";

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
  { status: "ok", label: "Fonctionnement normal" },
  { status: "warning", label: "Ralentissement / alerte" },
  { status: "fault", label: "Panne / anomalie" },
  { status: "stopped", label: "Arrêt / indisponible" },
];

export function stationVisual(stationId: string, state: LiveTwinState | null): StationVisual {
  if (!state) return { status: "stopped", label: "Connexion…", reason: "état du jumeau pas encore reçu" };

  const live = state.stations[stationId];
  if (!live) {
    return { status: "stopped", label: "Non mesuré", reason: "le jumeau n'expose pas ce poste" };
  }
  if (state.paused) return { status: "stopped", label: "Pause", reason: "simulation en pause" };

  switch (live.status) {
    case "warning":
      return {
        status: "warning",
        label: live.rawStatus === "degraded" ? "Ralenti" : "Alerte",
        reason: null,
      };
    case "critical":
      return { status: "fault", label: "Bloqué", reason: null };
    case "down": {
      // Arrêt volontaire (réparation / recalibrage décidé) ≠ panne non traitée.
      const underIntervention = state.incidents.some(
        (i) => i.status === "mitigating" && incidentStationId(i) === stationId,
      );
      return underIntervention
        ? { status: "stopped", label: "Arrêt (intervention)", reason: "action corrective en cours" }
        : { status: "fault", label: "En panne", reason: null };
    }
    default:
      return { status: "ok", label: "Normal", reason: null };
  }
}

export const INCIDENT_LABEL: Record<string, string> = {
  robot_failure: "Panne robot",
  stock_out: "Rupture de stock",
  quality_drift: "Dérive qualité",
};

export const INCIDENT_STATUS_LABEL: Record<string, string> = {
  open: "Ouvert",
  mitigating: "Action en cours",
  resolved: "Résolu",
};

export const DECISION_STATUS_LABEL: Record<string, string> = {
  pending_approval: "En attente de validation",
  applied_auto: "Appliquée automatiquement (risque faible)",
  approved: "Validée",
  rejected: "Refusée",
};

export const RISK_LABEL: Record<string, string> = { low: "Faible", high: "Élevé" };

export function formatEuro(n: number): string {
  return `${Math.round(n).toLocaleString("fr-FR")} €`;
}
