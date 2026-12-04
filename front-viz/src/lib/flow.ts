// Lecture des flux entre postes à partir de /state — aucune simulation côté front.
//
// Dans le jumeau, la file `queue` d'un poste est sa file d'ENTRÉE (ex. `peinture.queue` = caisses
// sorties du ferrage qui attendent la peinture). Le convoyeur poste i → poste i+1 porte donc la file
// d'entrée du poste i+1, qui est aussi le « tampon de sortie » du poste i dans le dossier v3.

import { STATIONS } from "./stations";
import { LiveTwinState } from "./twinClient";
import { stationVisual, VisualStatus } from "./status";

/** Facteur d'activité visuelle d'après le statut renvoyé par le jumeau (le taux exact n'est pas exposé). */
export function activityOf(status: VisualStatus): number {
  return status === "ok" ? 1 : status === "warning" ? 0.5 : 0;
}

export interface OutputBuffer {
  count: number | null; // null = le jumeau ne mesure pas cette file
  max: number | null; // capacité du tampon de sortie (référentiel v3)
}

/** Tampon de sortie du poste d'index `i` = file d'entrée du poste suivant. */
export function outputBuffer(i: number, state: LiveTwinState | null): OutputBuffer {
  const station = STATIONS[i];
  const next = STATIONS[i + 1];
  if (!next) return { count: null, max: null }; // sortie usine
  const q = state?.stations[next.id]?.queue;
  return { count: typeof q === "number" ? q : null, max: station.bufferMax };
}

export interface ConveyorFlow {
  index: number; // convoyeur entre STATIONS[index] et STATIONS[index + 1]
  count: number | null;
  max: number | null;
  speed: number; // 0..1, suit le statut du poste amont
}

export function conveyorFlows(state: LiveTwinState | null): ConveyorFlow[] {
  return STATIONS.slice(0, -1).map((s, i) => {
    const buf = outputBuffer(i, state);
    return {
      index: i,
      count: buf.count,
      max: buf.max,
      speed: activityOf(stationVisual(s.id, state).status),
    };
  });
}
