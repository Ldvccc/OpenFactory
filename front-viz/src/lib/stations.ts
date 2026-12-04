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
    name: "Stamping",
    equipment: "Coil uncoiling, press line, dies",
    capacityVph: 75,
    bufferInitial: 80,
    bufferMax: 120,
    tor: [
      { id: "stamp.lube_ok", label: "Lubrication pressure OK", normal: "true", gravite: "critical", securite: true, modifiable: false },
      { id: "stamp.part_present", label: "Part present under press", normal: "true", gravite: "warning", securite: false, modifiable: false },
    ],
    variables: [
      { id: "stamp.vibration", label: "Main bearing vibration", unit: "mm/s", nominal: "2.5", alerte: "> 4.5", critique: "> 7.1", type: "C", priority: 1 },
      { id: "stamp.tonnage", label: "Press force", unit: "t", nominal: "1,000", alerte: "> 1,100", critique: "> 1,200", type: "C", priority: 1 },
      { id: "stamp.strokes", label: "Stroke rate", unit: "strokes/min", nominal: "12", alerte: "< 10", critique: "< 7", type: "R", priority: 1 },
      { id: "stamp.cushion_bar", label: "Die cushion pressure", unit: "bar", nominal: "100", alerte: "< 90", critique: "< 80", type: "C", priority: 2 },
      { id: "stamp.counterbal_bar", label: "Counterbalance pressure", unit: "bar", nominal: "6", alerte: "< 5.4", critique: "< 4.8", type: "C", priority: 2 },
      { id: "stamp.oil_temp", label: "Oil temperature", unit: "°C", nominal: "45", alerte: "> 60", critique: "> 70", type: "C", priority: 2 },
      { id: "stamp.die_wear", label: "Die wear", unit: "%", nominal: "30", alerte: "> 75", critique: "> 90", type: "K", priority: 2 },
      { id: "stamp.coil_stock", label: "Steel coil stock", unit: "h", nominal: "8", alerte: "< 3", critique: "< 1", type: "C", priority: 2 },
    ],
  },
  {
    id: "weld",
    order: 2,
    name: "Body in white",
    equipment: "Spot welding robots, guns, water circuit",
    capacityVph: 66,
    bufferInitial: 12,
    bufferMax: 30,
    isHeadline: true,
    tor: [
      { id: "weld.flow_ok", label: "Water flow switch OK", normal: "true", gravite: "warning", securite: false, modifiable: false },
      { id: "weld.pump_on", label: "Cooling pump running", normal: "true", gravite: "critical", securite: false, modifiable: true },
      { id: "weld.clamps_closed", label: "Holding clamps closed", normal: "true", gravite: "warning", securite: false, modifiable: false },
    ],
    variables: [
      { id: "weld.tip_temp", label: "Gun temperature", unit: "°C", nominal: "45", alerte: "> 70", critique: "> 85", type: "C", priority: 1 },
      { id: "weld.water_flow", label: "Cooling water flow", unit: "L/min", nominal: "8", alerte: "< 5", critique: "< 3", type: "C", priority: 1 },
      { id: "weld.current", label: "Welding current", unit: "kA", nominal: "10", alerte: "deviation > 5 %", critique: "deviation > 10 %", type: "C", priority: 1 },
      { id: "weld.bad_spots", label: "Non-conforming weld rate", unit: "%", nominal: "0.5", alerte: "> 2", critique: "> 4", type: "K", priority: 1 },
      { id: "weld.robot_speed", label: "Robot speed", unit: "%", nominal: "100", alerte: "-", critique: "-", type: "R", priority: 1 },
      { id: "weld.water_in_temp", label: "Inlet water temperature", unit: "°C", nominal: "20", alerte: "> 27", critique: "> 32", type: "C", priority: 2 },
      { id: "weld.force", label: "Electrode force", unit: "kN", nominal: "4", alerte: "deviation > 8 %", critique: "deviation > 15 %", type: "C", priority: 2 },
      { id: "weld.tip_points", label: "Welds since tip dressing", unit: "points", nominal: "40", alerte: "> 150", critique: "> 200", type: "K", priority: 2 },
      { id: "weld.motor_current", label: "Robot motor current", unit: "A", nominal: "12", alerte: "> 15", critique: "> 18", type: "C", priority: 2 },
    ],
  },
  {
    id: "paint",
    order: 3,
    name: "Paint",
    equipment: "E-coat bath, booths, ovens",
    capacityVph: 63,
    bufferInitial: 15,
    bufferMax: 40,
    tor: [
      { id: "paint.fan_on", label: "Ventilation running", normal: "true", gravite: "critical", securite: false, modifiable: true },
      { id: "paint.fire_alarm", label: "Fire detection", normal: "false", gravite: "critical", securite: true, modifiable: false },
    ],
    variables: [
      { id: "paint.booth_temp", label: "Booth temperature", unit: "°C", nominal: "23", alerte: "> 26", critique: "> 28", type: "C", priority: 1 },
      { id: "paint.humidity", label: "Booth humidity", unit: "%", nominal: "62", alerte: "> 70", critique: "> 75", type: "C", priority: 1 },
      { id: "paint.defect_rate", label: "Defect rate", unit: "%", nominal: "2", alerte: "> 5", critique: "> 8", type: "K", priority: 1 },
      { id: "paint.hvac_setpoint", label: "Ventilation setpoint", unit: "%", nominal: "70", alerte: "-", critique: "-", type: "R", priority: 1 },
      { id: "paint.downdraft", label: "Downdraft air speed", unit: "m/s", nominal: "0.40", alerte: "< 0.32", critique: "< 0.25", type: "C", priority: 2 },
      { id: "paint.filter_dp", label: "Filter clogging", unit: "Pa", nominal: "120", alerte: "> 220", critique: "> 300", type: "C", priority: 2 },
      { id: "paint.ecoat_temp", label: "E-coat bath temperature", unit: "°C", nominal: "32", alerte: "> 34", critique: "> 36", type: "C", priority: 2 },
      { id: "paint.oven_temp", label: "Oven temperature", unit: "°C", nominal: "165", alerte: "deviation > 5", critique: "deviation > 10", type: "C", priority: 2 },
    ],
  },
  {
    id: "trim",
    order: 4,
    name: "Trim",
    equipment: "Harnesses, cockpit, glazing, seats, AGV",
    capacityVph: 62,
    bufferInitial: 2,
    bufferMax: 8,
    tor: [
      { id: "trim.agv_obstacle", label: "Obstacle detected by AGV", normal: "false", gravite: "warning", securite: false, modifiable: true },
    ],
    variables: [
      { id: "trim.seat_stock", label: "Lineside seat stock", unit: "min", nominal: "45", alerte: "< 15", critique: "< 5", type: "C", priority: 1 },
      { id: "trim.agv_state", label: "Supply AGV state", unit: "-", nominal: "in service", alerte: "slow", critique: "down", type: "C", priority: 1 },
      { id: "trim.delivery_delay", label: "Seat delivery delay", unit: "min", nominal: "0", alerte: "> 10", critique: "> 25", type: "C", priority: 1 },
      { id: "trim.sequence", label: "Vehicle sequence", unit: "-", nominal: "plan", alerte: "-", critique: "-", type: "R", priority: 1 },
      { id: "trim.agv_battery", label: "AGV battery", unit: "%", nominal: "80", alerte: "< 30", critique: "< 15", type: "C", priority: 2 },
      { id: "trim.pick_errors", label: "Picking errors (pick-to-light)", unit: "/h", nominal: "1", alerte: "> 4", critique: "> 8", type: "C", priority: 2 },
      { id: "trim.staffing", label: "Operators present / planned", unit: "%", nominal: "100", alerte: "< 92", critique: "< 85", type: "C", priority: 2 },
    ],
  },
  {
    id: "marry",
    order: 5,
    name: "Marriage",
    equipment: "Carrier AGVs, lift, nutrunners",
    capacityVph: 60,
    isBottleneck: true,
    bufferInitial: 1,
    bufferMax: 5,
    tor: [
      { id: "marry.body_in_position", label: "Body in position", normal: "true", gravite: "warning", securite: false, modifiable: false },
      { id: "marry.torque_ok", label: "Tightening OK", normal: "true", gravite: "warning", securite: false, modifiable: false },
    ],
    variables: [
      { id: "marry.cycle_time", label: "Cycle time", unit: "s", nominal: "60", alerte: "> 66", critique: "> 75", type: "K", priority: 1 },
      { id: "marry.torque_dev", label: "Tightening torque deviation", unit: "%", nominal: "1", alerte: "> 5", critique: "> 10", type: "C", priority: 1 },
      { id: "marry.align_dev", label: "Alignment deviation", unit: "mm", nominal: "0.3", alerte: "> 0.8", critique: "> 1.2", type: "C", priority: 2 },
      { id: "marry.hydraulic", label: "Lift hydraulic pressure", unit: "bar", nominal: "160", alerte: "< 145", critique: "< 130", type: "C", priority: 2 },
      { id: "marry.agv_battery", label: "Carrier AGV battery", unit: "%", nominal: "75", alerte: "< 30", critique: "< 15", type: "C", priority: 2 },
      { id: "marry.engine_stock", label: "Powertrain stock", unit: "min", nominal: "60", alerte: "< 25", critique: "< 10", type: "C", priority: 2 },
    ],
  },
  {
    id: "qc",
    order: 6,
    name: "Quality control",
    equipment: "Geometry, roller bench, leak test, rework",
    capacityVph: 66,
    bufferInitial: null,
    bufferMax: null,
    tor: [
      { id: "qc.leak_test_ok", label: "Last leak test passed", normal: "true", gravite: "warning", securite: false, modifiable: false },
    ],
    variables: [
      { id: "qc.first_pass", label: "First pass yield", unit: "%", nominal: "96", alerte: "< 92", critique: "< 88", type: "K", priority: 1 },
      { id: "qc.rework_queue", label: "Rework queue", unit: "veh", nominal: "4", alerte: "> 10", critique: "> 20", type: "K", priority: 1 },
      { id: "qc.inspection_level", label: "Inspection level", unit: "-", nominal: "normal", alerte: "-", critique: "reinforced", type: "R", priority: 1 },
      { id: "qc.leak_fail", label: "Leak test failures", unit: "%", nominal: "0.8", alerte: "> 2", critique: "> 4", type: "C", priority: 2 },
      { id: "qc.roller_fail", label: "Roller bench failures", unit: "%", nominal: "0.5", alerte: "> 1.5", critique: "> 3", type: "C", priority: 2 },
      { id: "qc.geometry_dev", label: "Body geometry deviation", unit: "mm", nominal: "0.5", alerte: "> 1.0", critique: "> 1.5", type: "C", priority: 2 },
    ],
  },
];

// Variables TOR communes aux 6 postes (préfixe dynamique selon le poste)
export const COMMON_TOR: Omit<TorVariable, "id">[] = [
  { label: "Emergency stop not triggered", normal: "true", gravite: "critical", securite: true, modifiable: false },
  { label: "Guards and doors closed", normal: "true", gravite: "critical", securite: true, modifiable: false },
  { label: "Station running", normal: "true", gravite: "warning", securite: false, modifiable: false },
  { label: "PLC fault", normal: "false", gravite: "warning", securite: false, modifiable: false },
];

export const NOMINAL_RATE_VPH = 60;
export const DOWNTIME_COST_PER_MIN = 3000; // €/min, au prorata en mode dégradé
export const SHIFT_TARGET_CARS = 480; // sur 8h
