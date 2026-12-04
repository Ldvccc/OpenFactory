// Catalogue des équipements affichés en 3D, alignés sur `stations[].machines` de l'API v1.
// Positions relatives au centre du poste (x le long de la ligne, z en profondeur).
// Le statut d'une machine est le pire statut de ses variables, tel que calculé par le jumeau.

import { LiveTwinState, LiveVariable } from "./twinClient";

export type MachineStatus = "normal" | "warning" | "critical" | "unknown";

export interface MachineSpec {
  station: string;
  id: string; // identifiant machine de l'API v1 (ex. "robots", "cooling", "plc")
  name: string; // libellé par défaut (remplacé par celui du jumeau quand il est connecté)
  type: string; // type d'équipement
  pos: [number, number, number]; // position de l'étiquette / cible caméra, relative au poste
  factorynet?: "aursad"; // enregistrement réel de référence disponible (rejoué, jamais présenté comme live)
}

export const MACHINES: MachineSpec[] = [
  { station: "stamp", id: "press", name: "Ligne de presses", type: "Presse hydraulique", pos: [0, 4.6, 0] },
  { station: "stamp", id: "coil", name: "Dérouleur de bobines", type: "Manutention de bobines", pos: [-3, 2.2, 2.2] },
  { station: "stamp", id: "die", name: "Outils", type: "Outillage d'emboutissage", pos: [2.6, 2.1, 2.5] },
  { station: "stamp", id: "plc", name: "Automate du poste", type: "Automate et armoire électrique", pos: [3.3, 2.4, -2.9] },

  { station: "weld", id: "robots", name: "Robots de soudage par points (x4)", type: "Robot articulé 6 axes", pos: [1.6, 3.2, 1.6], factorynet: "aursad" },
  { station: "weld", id: "gun", name: "Pinces de soudage", type: "Pince de soudage par points", pos: [-3.1, 2, -2.3] },
  { station: "weld", id: "cooling", name: "Circuit d'eau de refroidissement", type: "Groupe de refroidissement", pos: [3.1, 2.2, -2.7] },
  { station: "weld", id: "plc", name: "Automate du poste", type: "Automate et armoire électrique", pos: [-3.3, 2.4, 2.9] },

  { station: "paint", id: "ecoat", name: "Bain de cataphorèse", type: "Bain d'immersion électrophorétique", pos: [-2.4, 2, 0.9] },
  { station: "paint", id: "booth", name: "Cabines de peinture", type: "Cabine de peinture robotisée", pos: [0.8, 3.4, 0] },
  { station: "paint", id: "oven", name: "Four de laque et vernis", type: "Four de cuisson", pos: [0, 2.8, -2.7] },
  { station: "paint", id: "plc", name: "Automate du poste", type: "Automate et armoire électrique", pos: [3.3, 2.4, 2.9] },

  { station: "trim", id: "assembly", name: "Postes d'assemblage", type: "Poste d'assemblage (cockpit, vitrage)", pos: [0, 3.2, 0] },
  { station: "trim", id: "seats", name: "Approvisionnement sièges", type: "Stockage bord de ligne", pos: [-2.5, 2.2, 2.5] },
  { station: "trim", id: "agv", name: "AGV d'approvisionnement", type: "Véhicule à guidage automatique", pos: [1.2, 1.4, 2.1] },
  { station: "trim", id: "plc", name: "Automate du poste", type: "Automate et armoire électrique", pos: [3.3, 2.4, -2.9] },

  { station: "marry", id: "lift", name: "Élévateur", type: "Élévateur hydraulique", pos: [0, 3.4, 0] },
  { station: "marry", id: "screwdrivers", name: "Visseuses", type: "Visseuse industrielle multibroche", pos: [1.7, 2, 1.8], factorynet: "aursad" },
  { station: "marry", id: "carriers", name: "AGV porteurs", type: "AGV porteur", pos: [-1.2, 1.3, -2] },
  { station: "marry", id: "engines", name: "Approvisionnement groupes motopropulseurs", type: "Stockage GMP", pos: [-2.7, 1.9, 2.5] },
  { station: "marry", id: "plc", name: "Automate du poste", type: "Automate et armoire électrique", pos: [3.3, 2.4, -2.9] },

  { station: "qc", id: "geometry", name: "Contrôle géométrique", type: "Portique de mesure", pos: [-1.6, 3.6, 0] },
  { station: "qc", id: "rollers", name: "Banc à rouleaux", type: "Banc d'essai à rouleaux", pos: [1.5, 1.4, 0.9] },
  { station: "qc", id: "leak", name: "Test d'étanchéité", type: "Cabine d'aspersion", pos: [0.6, 3, -2.6] },
  { station: "qc", id: "rework", name: "Retouches", type: "Zone de retouches", pos: [-2.4, 1.8, 2.6] },
  { station: "qc", id: "plc", name: "Automate du poste", type: "Automate et armoire électrique", pos: [3.3, 2.4, 2.9] },
];

export function machineSpec(station: string, id: string): MachineSpec | undefined {
  return MACHINES.find((m) => m.station === station && m.id === id);
}

export function machinesOf(station: string): MachineSpec[] {
  return MACHINES.filter((m) => m.station === station);
}

/** Variables d'une machine (liste et ordre donnés par le jumeau). Vide en mode démo. */
export function machineVariables(state: LiveTwinState | null, station: string, machine: string): LiveVariable[] {
  const ids = state?.stations[station]?.machines?.find((m) => m.id === machine)?.variables ?? [];
  return ids.map((id) => state?.variables?.[id]).filter((v): v is LiveVariable => !!v);
}

export function machineLabel(state: LiveTwinState | null, spec: MachineSpec): string {
  return state?.stations[spec.station]?.machines?.find((m) => m.id === spec.id)?.label ?? spec.name;
}

const RANK: Record<MachineStatus, number> = { unknown: 0, normal: 1, warning: 2, critical: 3 };

/** Pire statut parmi les variables de la machine (signaux de cycle exclus : ils battent, ce n'est pas un défaut). */
export function machineStatus(state: LiveTwinState | null, station: string, machine: string): MachineStatus {
  const vars = machineVariables(state, station, machine).filter((v) => !v.signal);
  if (vars.length === 0) return "unknown";
  return vars.reduce<MachineStatus>((worst, v) => (RANK[v.status] > RANK[worst] ? v.status : worst), "normal");
}

export const MACHINE_STATUS_COLOR: Record<MachineStatus, string> = {
  normal: "#16a34a",
  warning: "#ea8c00",
  critical: "#dc2626",
  unknown: "#94a3b8",
};

export const MACHINE_STATUS_LABEL: Record<MachineStatus, string> = {
  normal: "Normal",
  warning: "Alerte",
  critical: "Critique",
  unknown: "N/A",
};

/** Machine désignée par une alarme ouverte (via les variables de l'alarme), sinon null. */
export function alarmedMachine(state: LiveTwinState | null, station: string): string | null {
  const alarm = state?.alarms?.find((a) => a.status !== "resolved" && a.station === station);
  if (!alarm) return null;
  for (const m of state?.stations[station]?.machines ?? []) {
    if (m.id !== "plc" && alarm.variables.some((v) => m.variables.includes(v))) return m.id;
  }
  return null;
}
