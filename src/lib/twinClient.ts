// Client de connexion au jumeau (backend FastAPI de Ludo) avec repli en mode démo locale
// tant que le contrat à 6 postes (factory_state.json, §9 du dossier v3) n'est pas exposé.

import { STATIONS, StationStatus } from "./stations";

export interface LiveStationState {
  status: StationStatus;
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

export interface LiveTwinState {
  t: number; // minute simulée
  paused: boolean;
  source: "live" | "demo";
  stations: Record<string, LiveStationState>;
  kpis: LiveKpis;
}

const TWIN_URL = process.env.NEXT_PUBLIC_TWIN_URL ?? "http://127.0.0.1:8000";

// Mapping provisoire : noms de postes du starter (5) -> slugs cible (6, dossier v3).
// À retirer dès que Ludo expose les 6 postes nommément dans /state.
const STARTER_TO_V3: Record<string, string> = {
  magasin: "stamp", // approximation : le starter n'a pas d'emboutissage dédié
  ferrage: "weld",
  peinture: "paint",
  montage: "trim", // le starter fusionne habillage + mariage sous "montage"
  controle: "qc",
};

function demoState(tSeed: number): LiveTwinState {
  // Génère un état plausible et stable (pas aléatoire à chaque appel) pour prévisualiser l'UI
  // sans backend branché. Les valeurs suivent le scénario phare du dossier v3 (ferrage).
  const t = tSeed;
  const stations: Record<string, LiveStationState> = {};
  STATIONS.forEach((s) => {
    const isWeld = s.id === "weld";
    const status: StationStatus = isWeld && t > 10 ? (t > 40 ? "down" : "warning") : "ok";
    stations[s.id] = {
      status,
      queue: s.bufferInitial,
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
        defectRate: raw.kpis?.defect_rate ?? 0,
        totalCost: raw.kpis?.total_cost ?? 0,
        lossSinceOpenIncident: raw.kpis?.loss_since_open_incident ?? 0,
        oeePct: raw.kpis?.oee_pct ?? 85,
      },
    };
  } catch {
    // Backend indisponible : mode démo local pour continuer à travailler l'UI.
    const seed = Math.floor(Date.now() / 1000) % 90;
    return demoState(seed);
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
