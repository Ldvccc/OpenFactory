// Référentiel des 6 postes — Dossier de démo v3 (hackathon OpenClaw, Open Factory)
// Valeurs de démo uniquement (voir PDF). Ne pas présenter comme des chiffres réels d'industrie.

export type VarType = "C" | "R" | "K"; // capteur / réglable / calculée
export type VarPriority = 1 | 2;

export interface StationVariable {
  id: string; // identifiant technique, ex "weld.tip_temp"
  label: string;
  unit: string;
  nominal: string;
  alerte: string;
  critique: string;
  type: VarType;
  priority: VarPriority;
}

export interface TorVariable {
  id: string;
  label: string;
  normal: string;
  gravite: "warning" | "critical";
  securite: boolean;
  modifiable: boolean;
}

export type StationStatus = "ok" | "warning" | "critical" | "down";

export interface StationDef {
  id: string; // slug utilisé côté front (stamp, weld, paint, trim, marry, qc)
  order: number;
  name: string;
  equipment: string;
  capacityVph: number;
  isBottleneck?: boolean;
  bufferInitial: number | null; // null = sortie usine (poste 6)
  bufferMax: number | null;
  variables: StationVariable[];
  tor: TorVariable[];
  isHeadline?: boolean; // scénario phare (ferrage)
}

export const STATIONS: StationDef[] = [
  {
    id: "stamp",
    order: 1,
    name: "Emboutissage",
    equipment: "Déroulage des bobines, ligne de presses, outils",
    capacityVph: 75,
    bufferInitial: 80,
    bufferMax: 120,
    tor: [
      { id: "stamp.lube_ok", label: "Pression de lubrification OK", normal: "true", gravite: "critical", securite: true, modifiable: false },
      { id: "stamp.part_present", label: "Pièce présente sous presse", normal: "true", gravite: "warning", securite: false, modifiable: false },
    ],
    variables: [
      { id: "stamp.vibration", label: "Vibration du palier principal", unit: "mm/s", nominal: "2,5", alerte: "> 4,5", critique: "> 7,1", type: "C", priority: 1 },
      { id: "stamp.tonnage", label: "Force de frappe", unit: "t", nominal: "1 000", alerte: "> 1 100", critique: "> 1 200", type: "C", priority: 1 },
      { id: "stamp.strokes", label: "Cadence de frappe", unit: "coups/min", nominal: "12", alerte: "< 10", critique: "< 7", type: "R", priority: 1 },
      { id: "stamp.cushion_bar", label: "Pression du coussin de presse", unit: "bar", nominal: "100", alerte: "< 90", critique: "< 80", type: "C", priority: 2 },
      { id: "stamp.counterbal_bar", label: "Pression d'équilibrage", unit: "bar", nominal: "6", alerte: "< 5,4", critique: "< 4,8", type: "C", priority: 2 },
      { id: "stamp.oil_temp", label: "Température d'huile", unit: "°C", nominal: "45", alerte: "> 60", critique: "> 70", type: "C", priority: 2 },
      { id: "stamp.die_wear", label: "Usure de l'outil", unit: "%", nominal: "30", alerte: "> 75", critique: "> 90", type: "K", priority: 2 },
      { id: "stamp.coil_stock", label: "Stock de bobines d'acier", unit: "h", nominal: "8", alerte: "< 3", critique: "< 1", type: "C", priority: 2 },
    ],
  },
  {
    id: "weld",
    order: 2,
    name: "Ferrage",
    equipment: "Robots de soudage par points, pinces, circuit d'eau",
    capacityVph: 66,
    bufferInitial: 12,
    bufferMax: 30,
    isHeadline: true,
    tor: [
      { id: "weld.flow_ok", label: "Contrôleur de débit d'eau OK", normal: "true", gravite: "warning", securite: false, modifiable: false },
      { id: "weld.pump_on", label: "Pompe de refroidissement en marche", normal: "true", gravite: "critical", securite: false, modifiable: true },
      { id: "weld.clamps_closed", label: "Brides de maintien fermées", normal: "true", gravite: "warning", securite: false, modifiable: false },
    ],
    variables: [
      { id: "weld.tip_temp", label: "Température de pince", unit: "°C", nominal: "45", alerte: "> 70", critique: "> 85", type: "C", priority: 1 },
      { id: "weld.water_flow", label: "Débit d'eau de refroidissement", unit: "L/min", nominal: "8", alerte: "< 5", critique: "< 3", type: "C", priority: 1 },
      { id: "weld.current", label: "Courant de soudage", unit: "kA", nominal: "10", alerte: "écart > 5 %", critique: "écart > 10 %", type: "C", priority: 1 },
      { id: "weld.bad_spots", label: "Taux de points non conformes", unit: "%", nominal: "0,5", alerte: "> 2", critique: "> 4", type: "K", priority: 1 },
      { id: "weld.robot_speed", label: "Vitesse des robots", unit: "%", nominal: "100", alerte: "-", critique: "-", type: "R", priority: 1 },
      { id: "weld.water_in_temp", label: "Température d'eau en entrée", unit: "°C", nominal: "20", alerte: "> 27", critique: "> 32", type: "C", priority: 2 },
      { id: "weld.force", label: "Effort aux électrodes", unit: "kN", nominal: "4", alerte: "écart > 8 %", critique: "écart > 15 %", type: "C", priority: 2 },
      { id: "weld.tip_points", label: "Points depuis le rodage d'électrode", unit: "points", nominal: "40", alerte: "> 150", critique: "> 200", type: "K", priority: 2 },
      { id: "weld.motor_current", label: "Courant moteur du robot", unit: "A", nominal: "12", alerte: "> 15", critique: "> 18", type: "C", priority: 2 },
    ],
  },
  {
    id: "paint",
    order: 3,
    name: "Peinture",
    equipment: "Bain de cataphorèse, cabines, fours",
    capacityVph: 63,
    bufferInitial: 15,
    bufferMax: 40,
    tor: [
      { id: "paint.fan_on", label: "Ventilation en marche", normal: "true", gravite: "critical", securite: false, modifiable: true },
      { id: "paint.fire_alarm", label: "Détection incendie", normal: "false", gravite: "critical", securite: true, modifiable: false },
    ],
    variables: [
      { id: "paint.booth_temp", label: "Température cabine", unit: "°C", nominal: "23", alerte: "> 26", critique: "> 28", type: "C", priority: 1 },
      { id: "paint.humidity", label: "Humidité cabine", unit: "%", nominal: "62", alerte: "> 70", critique: "> 75", type: "C", priority: 1 },
      { id: "paint.defect_rate", label: "Taux de défauts", unit: "%", nominal: "2", alerte: "> 5", critique: "> 8", type: "K", priority: 1 },
      { id: "paint.hvac_setpoint", label: "Consigne de ventilation", unit: "%", nominal: "70", alerte: "-", critique: "-", type: "R", priority: 1 },
      { id: "paint.downdraft", label: "Vitesse d'air descendant", unit: "m/s", nominal: "0,40", alerte: "< 0,32", critique: "< 0,25", type: "C", priority: 2 },
      { id: "paint.filter_dp", label: "Encrassement des filtres", unit: "Pa", nominal: "120", alerte: "> 220", critique: "> 300", type: "C", priority: 2 },
      { id: "paint.ecoat_temp", label: "Température du bain de cataphorèse", unit: "°C", nominal: "32", alerte: "> 34", critique: "> 36", type: "C", priority: 2 },
      { id: "paint.oven_temp", label: "Température du four", unit: "°C", nominal: "165", alerte: "écart > 5", critique: "écart > 10", type: "C", priority: 2 },
    ],
  },
  {
    id: "trim",
    order: 4,
    name: "Habillage",
    equipment: "Faisceaux, cockpit, vitrage, sièges, AGV",
    capacityVph: 62,
    bufferInitial: 2,
    bufferMax: 8,
    tor: [
      { id: "trim.agv_obstacle", label: "Obstacle détecté par l'AGV", normal: "false", gravite: "warning", securite: false, modifiable: true },
    ],
    variables: [
      { id: "trim.seat_stock", label: "Stock de sièges en bord de ligne", unit: "min", nominal: "45", alerte: "< 15", critique: "< 5", type: "C", priority: 1 },
      { id: "trim.agv_state", label: "État de l'AGV d'approvisionnement", unit: "-", nominal: "en service", alerte: "ralenti", critique: "en panne", type: "C", priority: 1 },
      { id: "trim.delivery_delay", label: "Retard de livraison des sièges", unit: "min", nominal: "0", alerte: "> 10", critique: "> 25", type: "C", priority: 1 },
      { id: "trim.sequence", label: "Ordre de passage des véhicules", unit: "-", nominal: "plan", alerte: "-", critique: "-", type: "R", priority: 1 },
      { id: "trim.agv_battery", label: "Batterie de l'AGV", unit: "%", nominal: "80", alerte: "< 30", critique: "< 15", type: "C", priority: 2 },
      { id: "trim.pick_errors", label: "Erreurs de prélèvement (pick-to-light)", unit: "/h", nominal: "1", alerte: "> 4", critique: "> 8", type: "C", priority: 2 },
      { id: "trim.staffing", label: "Opérateurs présents / prévus", unit: "%", nominal: "100", alerte: "< 92", critique: "< 85", type: "C", priority: 2 },
    ],
  },
  {
    id: "marry",
    order: 5,
    name: "Mariage châssis-moteur",
    equipment: "AGV porteurs, élévateur, visseuses",
    capacityVph: 60,
    isBottleneck: true,
    bufferInitial: 1,
    bufferMax: 5,
    tor: [
      { id: "marry.body_in_position", label: "Caisse en position", normal: "true", gravite: "warning", securite: false, modifiable: false },
      { id: "marry.torque_ok", label: "Serrage conforme", normal: "true", gravite: "warning", securite: false, modifiable: false },
    ],
    variables: [
      { id: "marry.cycle_time", label: "Temps de cycle", unit: "s", nominal: "60", alerte: "> 66", critique: "> 75", type: "K", priority: 1 },
      { id: "marry.torque_dev", label: "Écart de couple de serrage", unit: "%", nominal: "1", alerte: "> 5", critique: "> 10", type: "C", priority: 1 },
      { id: "marry.align_dev", label: "Écart d'alignement", unit: "mm", nominal: "0,3", alerte: "> 0,8", critique: "> 1,2", type: "C", priority: 2 },
      { id: "marry.hydraulic", label: "Pression hydraulique de l'élévateur", unit: "bar", nominal: "160", alerte: "< 145", critique: "< 130", type: "C", priority: 2 },
      { id: "marry.agv_battery", label: "Batterie des AGV porteurs", unit: "%", nominal: "75", alerte: "< 30", critique: "< 15", type: "C", priority: 2 },
      { id: "marry.engine_stock", label: "Stock de groupes motopropulseurs", unit: "min", nominal: "60", alerte: "< 25", critique: "< 10", type: "C", priority: 2 },
    ],
  },
  {
    id: "qc",
    order: 6,
    name: "Contrôle qualité",
    equipment: "Géométrie, banc à rouleaux, étanchéité, retouches",
    capacityVph: 66,
    bufferInitial: null,
    bufferMax: null,
    tor: [
      { id: "qc.leak_test_ok", label: "Dernier test d'étanchéité conforme", normal: "true", gravite: "warning", securite: false, modifiable: false },
    ],
    variables: [
      { id: "qc.first_pass", label: "Taux de conformité au premier passage", unit: "%", nominal: "96", alerte: "< 92", critique: "< 88", type: "K", priority: 1 },
      { id: "qc.rework_queue", label: "File de retouches", unit: "véh", nominal: "4", alerte: "> 10", critique: "> 20", type: "K", priority: 1 },
      { id: "qc.inspection_level", label: "Niveau de contrôle", unit: "-", nominal: "normal", alerte: "-", critique: "renforcé", type: "R", priority: 1 },
      { id: "qc.leak_fail", label: "Échecs au test d'étanchéité", unit: "%", nominal: "0,8", alerte: "> 2", critique: "> 4", type: "C", priority: 2 },
      { id: "qc.roller_fail", label: "Échecs au banc à rouleaux", unit: "%", nominal: "0,5", alerte: "> 1,5", critique: "> 3", type: "C", priority: 2 },
      { id: "qc.geometry_dev", label: "Écart géométrique de caisse", unit: "mm", nominal: "0,5", alerte: "> 1,0", critique: "> 1,5", type: "C", priority: 2 },
    ],
  },
];

// Variables TOR communes aux 6 postes (préfixe dynamique selon le poste)
export const COMMON_TOR: Omit<TorVariable, "id">[] = [
  { label: "Arrêt d'urgence non déclenché", normal: "true", gravite: "critical", securite: true, modifiable: false },
  { label: "Barrières et portes fermées", normal: "true", gravite: "critical", securite: true, modifiable: false },
  { label: "Poste en marche", normal: "true", gravite: "warning", securite: false, modifiable: false },
  { label: "Défaut automate", normal: "false", gravite: "warning", securite: false, modifiable: false },
];

export const NOMINAL_RATE_VPH = 60;
export const DOWNTIME_COST_PER_MIN = 3000; // €/min, au prorata en mode dégradé
export const SHIFT_TARGET_CARS = 480; // sur 8h
