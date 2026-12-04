"use client";

// Convoyeurs animés et pièces en circulation. Représentation visuelle des flux, pas un suivi
// individuel : le nombre de pièces affichées = file mesurée par le jumeau (plafonnée), la vitesse
// du tapis suit le statut du poste amont, les véhicules finis sortent quand `cars_ok` augmente.

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { usePhase, useTick } from "./animation";

const SLOT = 0.95; // pas entre deux pièces
const BELT_Y = 0.51; // dessus du tapis

// Géométries et matériaux partagés par toutes les pièces (une seule allocation GPU).
const GEO = {
  plate: new THREE.BoxGeometry(0.8, 0.04, 0.6),
  lower: new THREE.BoxGeometry(0.86, 0.2, 0.44),
  cabin: new THREE.BoxGeometry(0.46, 0.17, 0.4),
  wheel: new THREE.CylinderGeometry(0.1, 0.1, 0.06, 12),
  chassis: new THREE.BoxGeometry(0.9, 0.05, 0.36),
  light: new THREE.BoxGeometry(0.02, 0.05, 0.08),
  slat: new THREE.BoxGeometry(0.08, 0.03, 1.0),
};
const MAT = {
  sheet: new THREE.MeshStandardMaterial({ color: "#d1d5db", metalness: 0.7, roughness: 0.35 }),
  raw: new THREE.MeshStandardMaterial({ color: "#b6bec9", metalness: 0.65, roughness: 0.35 }),
  paint: new THREE.MeshStandardMaterial({ color: "#2563eb", metalness: 0.3, roughness: 0.35 }),
  finished: new THREE.MeshStandardMaterial({ color: "#1d4ed8", metalness: 0.35, roughness: 0.3 }),
  glass: new THREE.MeshStandardMaterial({ color: "#1e293b", metalness: 0.2, roughness: 0.1 }),
  tyre: new THREE.MeshStandardMaterial({ color: "#111827", roughness: 0.8 }),
  frame: new THREE.MeshStandardMaterial({ color: "#475569", roughness: 0.6 }),
  front: new THREE.MeshStandardMaterial({ color: "#fef9c3", emissive: "#fde047", emissiveIntensity: 0.8 }),
  rear: new THREE.MeshStandardMaterial({ color: "#fecaca", emissive: "#ef4444", emissiveIntensity: 0.8 }),
  slat: new THREE.MeshStandardMaterial({ color: "#94a3b8" }),
};

/** Étape de fabrication transportée par chaque convoyeur (index = poste amont). */
export type PartStage = "plates" | "raw" | "painted" | "trimmed" | "chassis" | "finished";
export const CONVEYOR_STAGE: PartStage[] = ["plates", "raw", "painted", "trimmed", "chassis"];
export const STAGE_LABEL: Record<PartStage, string> = {
  plates: "Tôles embouties",
  raw: "Caisses en blanc",
  painted: "Caisses peintes",
  trimmed: "Véhicules en habillage",
  chassis: "Véhicules sur châssis",
  finished: "Véhicules terminés",
};

export function beltSlots(length: number) {
  return Math.max(1, Math.floor((length - 0.3) / SLOT));
}
/** Nombre maximal de pièces dessinées sur un convoyeur (tapis + 2 rangées de stockage au sol). */
export function visibleCapacity(length: number) {
  return beltSlots(length) * 3;
}

// ------------------------------------------------------------- modèles

function PartModel({ stage }: { stage: PartStage }) {
  if (stage === "plates") {
    return (
      <group>
        {[0, 1, 2].map((i) => (
          <mesh key={i} geometry={GEO.plate} material={MAT.sheet} position={[i * 0.03, 0.03 + i * 0.05, 0]} />
        ))}
      </group>
    );
  }
  const body = stage === "raw" ? MAT.raw : stage === "finished" ? MAT.finished : MAT.paint;
  const glazed = stage === "trimmed" || stage === "chassis" || stage === "finished";
  const wheels = stage === "chassis" || stage === "finished";
  return (
    <group position-y={wheels ? 0.1 : 0}>
      {wheels && <mesh geometry={GEO.chassis} material={MAT.frame} position-y={0.02} />}
      <mesh geometry={GEO.lower} material={body} position-y={0.14} />
      <mesh geometry={GEO.cabin} material={glazed ? MAT.glass : body} position={[-0.06, 0.32, 0]} />
      {wheels &&
        [
          [0.28, 0.2],
          [0.28, -0.2],
          [-0.28, 0.2],
          [-0.28, -0.2],
        ].map(([x, z]) => (
          <mesh key={`${x}${z}`} geometry={GEO.wheel} material={MAT.tyre} position={[x, 0, z]} rotation-x={Math.PI / 2} />
        ))}
      {stage === "finished" && (
        <>
          <mesh geometry={GEO.light} material={MAT.front} position={[0.43, 0.16, 0.13]} />
          <mesh geometry={GEO.light} material={MAT.front} position={[0.43, 0.16, -0.13]} />
          <mesh geometry={GEO.light} material={MAT.rear} position={[-0.43, 0.16, 0.13]} />
          <mesh geometry={GEO.light} material={MAT.rear} position={[-0.43, 0.16, -0.13]} />
        </>
      )}
    </group>
  );
}

// ------------------------------------------------------------ convoyeur

interface ConveyorProps {
  fromX: number;
  toX: number;
  speed: number; // 0..1 (statut du poste amont)
  count: number | null; // file mesurée, null = non mesurée
  stage: PartStage;
}

export function Conveyor({ fromX, toX, speed, count, stage }: ConveyorProps) {
  const len = toX - fromX;
  const mid = (fromX + toX) / 2;
  return (
    <group position={[mid, 0, 0]}>
      <mesh position-y={0.45}>
        <boxGeometry args={[len, 0.12, 1.1]} />
        <meshStandardMaterial color="#475569" />
      </mesh>
      <BeltSlats length={len} speed={speed} />
      {[-len / 2 + 0.2, len / 2 - 0.2].map((px) => (
        <mesh key={px} position={[px, 0.2, 0]}>
          <boxGeometry args={[0.12, 0.4, 0.9]} />
          <meshStandardMaterial color="#64748b" />
        </mesh>
      ))}
      {/* Zone de stockage au sol pour les files qui débordent du tapis */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.012, -1.65]}>
        <planeGeometry args={[len, 1.6]} />
        <meshBasicMaterial color={count == null ? "#e2e8f0" : "#dbeafe"} transparent opacity={0.6} />
      </mesh>
      {count != null && <ConveyorParts length={len} count={count} stage={stage} />}
    </group>
  );
}

/** Lattes qui défilent sur le tapis, à la vitesse imposée par le poste amont. */
function BeltSlats({ length, speed }: { length: number; speed: number }) {
  const phase = usePhase(speed * 0.8);
  const group = useRef<THREE.Group>(null);
  const n = Math.max(4, Math.round(length / 0.45));
  useTick(() => {
    const g = group.current;
    if (!g) return;
    const step = length / n;
    g.children.forEach((c, i) => {
      const x = (((phase.current + i * step) % length) + length) % length;
      c.position.x = x - length / 2;
    });
  });
  return (
    <group ref={group} position-y={0.52}>
      {Array.from({ length: n }, (_, i) => (
        <mesh key={i} geometry={GEO.slat} material={MAT.slat} />
      ))}
    </group>
  );
}

interface PartsState {
  ids: number[];
  next: number;
  count: number;
  spawned: Set<number>; // pièces apparues après le premier rendu (glissent depuis l'amont)
}

/**
 * Pièces d'une file. Identifiants stables : une hausse de la file ajoute des pièces à l'amont,
 * une baisse retire celles de l'aval (consommées par le poste suivant) et les autres avancent.
 */
function ConveyorParts({ length, count, stage }: { length: number; count: number; stage: PartStage }) {
  const cap = visibleCapacity(length);
  const shown = Math.min(count, cap);
  const [parts, setParts] = useState<PartsState>(() => ({
    ids: Array.from({ length: shown }, (_, i) => i),
    next: shown,
    count: shown,
    spawned: new Set(),
  }));

  // Ajustement pendant le rendu (motif React « état dérivé d'une prop »).
  if (parts.count !== shown) {
    let ids = parts.ids;
    let next = parts.next;
    const spawned = new Set(parts.spawned);
    if (shown > parts.count) {
      const add = Array.from({ length: shown - parts.count }, () => next++);
      add.forEach((id) => spawned.add(id));
      ids = [...ids, ...add];
    } else {
      ids = ids.slice(parts.count - shown);
    }
    setParts({ ids, next, count: shown, spawned });
  }

  const slots = beltSlots(length);
  return (
    <group>
      {parts.ids.map((id, k) => {
        let target: [number, number, number];
        if (k < slots) {
          target = [length / 2 - 0.55 - k * SLOT, BELT_Y, 0];
        } else {
          const j = k - slots;
          const row = Math.floor(j / slots);
          target = [length / 2 - 0.55 - (j % slots) * SLOT, 0.02, -1.25 - row * 0.8];
        }
        return (
          <MovingPart
            key={id}
            target={target}
            from={parts.spawned.has(id) ? [-length / 2 + 0.3, BELT_Y, 0] : target}
            stage={stage}
          />
        );
      })}
    </group>
  );
}

function MovingPart({
  target,
  from,
  stage,
}: {
  target: [number, number, number];
  from: [number, number, number];
  stage: PartStage;
}) {
  const ref = useRef<THREE.Group>(null);
  const goal = useRef(new THREE.Vector3(...target));
  const [tx, ty, tz] = target;
  useEffect(() => {
    goal.current.set(tx, ty, tz);
  }, [tx, ty, tz]);
  useTick((_, dt) => {
    const g = ref.current;
    if (!g || g.position.equals(goal.current)) return;
    if (g.position.distanceToSquared(goal.current) < 1e-5) g.position.copy(goal.current);
    else g.position.lerp(goal.current, 1 - Math.exp(-dt * 3));
  });
  return (
    <group ref={ref} position={from}>
      <PartModel stage={stage} />
    </group>
  );
}

// ---------------------------------------------------------------- sortie

/**
 * Voie de sortie : un véhicule terminé apparaît chaque fois que le compteur `cars_ok` du jumeau
 * augmente, puis quitte l'usine. Aucune production n'est inventée côté front.
 */
export function ExitLane({ fromX, length, carsOk }: { fromX: number; length: number; carsOk: number | null }) {
  const [lane, setLane] = useState<{ prev: number | null; next: number; cars: number[] }>({
    prev: carsOk,
    next: 0,
    cars: [],
  });

  if (carsOk !== lane.prev) {
    const gained = carsOk != null && lane.prev != null ? carsOk - lane.prev : 0;
    const add = gained > 0 ? Array.from({ length: Math.min(gained, 3) }, (_, i) => lane.next + i) : [];
    setLane({ prev: carsOk, next: lane.next + add.length, cars: [...lane.cars, ...add].slice(-6) });
  }

  return (
    <group position={[fromX + length / 2, 0, 0]}>
      <mesh rotation-x={-Math.PI / 2} position-y={0.01}>
        <planeGeometry args={[length, 1.3]} />
        <meshStandardMaterial color="#cbd5e1" />
      </mesh>
      {Array.from({ length: Math.floor(length / 1.2) }, (_, i) => (
        <mesh key={i} rotation-x={-Math.PI / 2} position={[-length / 2 + 0.6 + i * 1.2, 0.015, 0]}>
          <planeGeometry args={[0.5, 0.06]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
      ))}
      {lane.cars.map((id, i) => (
        <ExitCar
          key={id}
          length={length}
          delay={i * 0.25}
          onDone={() => setLane((l) => ({ ...l, cars: l.cars.filter((c) => c !== id) }))}
        />
      ))}
    </group>
  );
}

function ExitCar({ length, delay, onDone }: { length: number; delay: number; onDone: () => void }) {
  const ref = useRef<THREE.Group>(null);
  const t = useRef(-delay);
  const done = useRef(false);
  useTick((_, dt) => {
    const g = ref.current;
    if (!g || done.current) return;
    t.current += dt;
    const k = Math.max(0, Math.min(1, t.current / 3.5));
    g.position.x = -length / 2 + 0.4 + k * (length - 0.4);
    g.visible = t.current >= 0;
    if (k >= 1) {
      done.current = true;
      onDone();
    }
  });
  return (
    <group ref={ref} position={[-length / 2 + 0.4, 0, 0]} visible={false}>
      <PartModel stage="finished" />
    </group>
  );
}
