"use client";

// Équipements des six postes (géométrie procédurale, matériaux industriels).
// L'état ne colore plus les machines : voyant par machine, colonne andon par poste, anneau
// pulsant sur la machine désignée par une alarme. Vitesse d'animation = statut du jumeau
// (1 normal, 0,5 ralenti, 0 arrêt / panne / non mesuré), comme au Palier 2.

import { ReactNode, useRef } from "react";
import { ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { MACHINE_STATUS_COLOR, MachineStatus } from "@/lib/machines";
import { usePhase, useTick } from "./animation";
import { hazardMaterial, MAT } from "./materials";

const TAU = Math.PI * 2;
const SELECT = "#1c1de6";

export interface StationMachinesProps {
  stationId: string;
  activity: number; // 0..1, d'après le statut du poste
  andon: string; // green | orange | red | blue | gray
  statuses: Record<string, MachineStatus>; // statut par machine (variables du jumeau)
  alarmed: string | null; // machine désignée par l'alarme ouverte
  selected: string | null; // machine sélectionnée
  onSelect: (machineId: string) => void;
  onHover: (key: string | null) => void;
  only?: string | null; // n'afficher qu'une machine (vignettes de la vue Backend)
}

export function StationMachines(p: StationMachinesProps) {
  switch (p.stationId) {
    case "stamp":
      return <Stamp {...p} />;
    case "weld":
      return <Weld {...p} />;
    case "paint":
      return <Paint {...p} />;
    case "trim":
      return <Trim {...p} />;
    case "marry":
      return <Marry {...p} />;
    case "qc":
      return <Qc {...p} />;
    default:
      return null;
  }
}

// =================================================================== outils

function B({ args, pos, rot, m = MAT.machineGrey }: {
  args: [number, number, number];
  pos?: [number, number, number];
  rot?: [number, number, number];
  m?: THREE.Material;
}) {
  return (
    <mesh position={pos} rotation={rot} material={m}>
      <boxGeometry args={args} />
    </mesh>
  );
}

function C({ r, h, pos, rot, m = MAT.machineGrey, seg = 16, r2 }: {
  r: number;
  h: number;
  pos?: [number, number, number];
  rot?: [number, number, number];
  m?: THREE.Material;
  seg?: number;
  r2?: number;
}) {
  return (
    <mesh position={pos} rotation={rot} material={m}>
      <cylinderGeometry args={[r, r2 ?? r, h, seg]} />
    </mesh>
  );
}

/**
 * Enveloppe d'une machine : clic (fiche machine), survol (nom), voyant d'état, anneau de sélection
 * et anneau d'alarme pulsant.
 */
function Machine({ id, p, at, lamp, ring = 1.2, children }: {
  id: string;
  p: StationMachinesProps;
  at: [number, number, number];
  lamp: [number, number, number]; // position du voyant, relative à `at`
  ring?: number;
  children: ReactNode;
}) {
  const status = p.statuses[id] ?? "unknown";
  const color = MACHINE_STATUS_COLOR[status];
  const alarmed = p.alarmed === id;
  const lampMat = useRef<THREE.MeshStandardMaterial>(null);
  const alarmRing = useRef<THREE.MeshBasicMaterial>(null);
  useTick((t) => {
    const pulse = 0.5 + 0.5 * Math.sin(t * 5);
    if (lampMat.current) lampMat.current.emissiveIntensity = alarmed ? 0.6 + 1.6 * pulse : status === "unknown" ? 0.1 : 0.9;
    if (alarmRing.current) alarmRing.current.opacity = alarmed ? 0.25 + 0.55 * pulse : 0;
  });
  if (p.only && p.only !== id) return null;
  return (
    <group
      position={at}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        p.onSelect(id);
      }}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        p.onHover(`${p.stationId}.${id}`);
      }}
      onPointerOut={() => p.onHover(null)}
    >
      {children}
      {/* Voyant d'état de la machine */}
      <group position={lamp}>
        <C r={0.05} h={0.18} pos={[0, -0.12, 0]} m={MAT.darkSteel} seg={8} />
        <mesh>
          <sphereGeometry args={[0.09, 12, 10]} />
          <meshStandardMaterial ref={lampMat} color={color} emissive={color} emissiveIntensity={0.9} />
        </mesh>
      </group>
      <mesh rotation-x={-Math.PI / 2} position-y={0.02} userData={{ noCast: true }}>
        <ringGeometry args={[ring, ring + 0.14, 40]} />
        <meshBasicMaterial ref={alarmRing} color={MACHINE_STATUS_COLOR.critical} transparent opacity={0} depthWrite={false} />
      </mesh>
      {p.selected === id && (
        <mesh rotation-x={-Math.PI / 2} position-y={0.025} userData={{ noCast: true }}>
          <ringGeometry args={[ring + 0.2, ring + 0.32, 40]} />
          <meshBasicMaterial color={SELECT} />
        </mesh>
      )}
    </group>
  );
}

const ANDON_COLORS: Record<string, string> = { red: "#dc2626", orange: "#ea8c00", green: "#16a34a", blue: "#2563eb" };

/** Armoire électrique de l'automate, surmontée de la colonne lumineuse andon du poste. */
function PlcCabinet({ p, at }: { p: StationMachinesProps; at: [number, number, number] }) {
  return (
    <Machine id="plc" p={p} at={at} lamp={[0.3, 2.15, 0.33]} ring={0.75}>
      <B args={[1.1, 2, 0.6]} pos={[0, 1, 0]} m={MAT.machineGrey} />
      <B args={[0.5, 1.6, 0.02]} pos={[-0.26, 1.05, 0.31]} m={MAT.machineWhite} />
      <B args={[0.5, 1.6, 0.02]} pos={[0.27, 1.05, 0.31]} m={MAT.machineWhite} />
      <B args={[0.22, 0.14, 0.02]} pos={[-0.26, 1.6, 0.33]} m={MAT.screen} />
      <AndonTower andon={p.andon} y={2} />
    </Machine>
  );
}

function AndonTower({ andon, y }: { andon: string; y: number }) {
  const order = ["red", "orange", "green", "blue"];
  return (
    <group position={[-0.3, y, 0]}>
      <C r={0.03} h={0.2} pos={[0, 0.1, 0]} m={MAT.darkSteel} seg={8} />
      {order.map((c, i) => {
        const lit = andon === c;
        return (
          <mesh key={c} position-y={0.3 + i * 0.16}>
            <cylinderGeometry args={[0.07, 0.07, 0.14, 14]} />
            <meshStandardMaterial
              color={lit ? ANDON_COLORS[c] : "#3b3f46"}
              emissive={ANDON_COLORS[c]}
              emissiveIntensity={lit ? 1.4 : 0}
              transparent
              opacity={lit ? 1 : 0.85}
            />
          </mesh>
        );
      })}
    </group>
  );
}

/** Barrière grillagée de cellule robotisée (poteaux jaunes, panneaux translucides). */
function Fence({ from, to }: { from: [number, number]; to: [number, number] }) {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const len = Math.hypot(dx, dz);
  const angle = Math.atan2(dz, dx);
  const posts = Math.max(2, Math.round(len / 1.4) + 1);
  return (
    <group position={[from[0], 0, from[1]]} rotation-y={-angle}>
      <mesh position={[len / 2, 1.05, 0]} material={MAT.fence} userData={{ noCast: true }}>
        <planeGeometry args={[len, 1.7]} />
      </mesh>
      {Array.from({ length: posts }, (_, i) => (
        <B key={i} args={[0.06, 2, 0.06]} pos={[(i * len) / (posts - 1), 1, 0]} m={MAT.yellow} />
      ))}
      <B args={[len, 0.05, 0.05]} pos={[len / 2, 1.95, 0]} m={MAT.yellow} />
    </group>
  );
}

// ============================================================ emboutissage

function Stamp(p: StationMachinesProps) {
  const phase = usePhase(p.activity * 0.6);
  const ram = useRef<THREE.Group>(null);
  const coil = useRef<THREE.Mesh>(null);
  useTick(() => {
    const a = phase.current * TAU;
    if (ram.current) ram.current.position.y = 2.25 + 0.55 * Math.pow(0.5 + 0.5 * Math.cos(a), 0.6);
    if (coil.current) coil.current.rotation.y = -phase.current * 2.5;
  });
  return (
    <group>
      <Machine id="press" p={p} at={[0, 0, 0]} lamp={[1.95, 3.9, 0.9]} ring={2.3}>
        {/* Bâti : table, montants, traverse supérieure */}
        <B args={[3.4, 0.9, 2.2]} pos={[0, 0.45, 0]} m={MAT.darkSteel} />
        <B args={[3, 0.25, 1.9]} pos={[0, 1.02, 0]} m={MAT.steel} />
        {[-1.45, 1.45].map((x) => (
          <B key={x} args={[0.55, 3.5, 1.1]} pos={[x, 2.4, 0]} m={MAT.blue} />
        ))}
        <B args={[3.6, 1.1, 1.7]} pos={[0, 4.3, 0]} m={MAT.blue} />
        <B args={[1.2, 0.35, 0.3]} pos={[0, 4.3, 0.86]} m={MAT.machineWhite} />
        {/* Coulisseau mobile et vérins */}
        <group ref={ram} position-y={2.6}>
          <B args={[2.4, 0.5, 1.5]} m={MAT.machineGrey} />
          {[-0.6, 0.6].map((x) => (
            <C key={x} r={0.11} h={1.4} pos={[x, 0.9, 0]} m={MAT.steel} />
          ))}
        </group>
        {/* Pièce de carrosserie sur la matrice */}
        <B args={[1.6, 0.06, 1.1]} pos={[0, 1.18, 0]} m={MAT.coil} />
        <B args={[3.4, 0.12, 0.1]} pos={[0, 0.06, 1.35]} m={hazardMaterial(3.4)} />
      </Machine>

      <Machine id="coil" p={p} at={[-3, 0, 2.2]} lamp={[0.6, 1.9, 0.5]} ring={0.95}>
        <B args={[1.1, 0.5, 1.2]} pos={[0, 0.25, 0]} m={MAT.darkSteel} />
        <B args={[0.12, 1.4, 1]} pos={[-0.5, 0.95, 0]} m={MAT.blue} />
        <mesh ref={coil} position={[0.05, 1.15, 0]} rotation-z={Math.PI / 2} material={MAT.coil}>
          <cylinderGeometry args={[0.62, 0.62, 0.75, 28]} />
        </mesh>
        {/* Bande de tôle qui part vers la presse */}
        <B args={[1.4, 0.02, 0.6]} pos={[0.9, 0.9, -0.7]} rot={[0, 0.6, -0.25]} m={MAT.coil} />
      </Machine>

      <Machine id="die" p={p} at={[2.6, 0, 2.5]} lamp={[0.55, 1.65, 0.4]} ring={0.85}>
        {/* Chariot de changement d'outils avec deux matrices */}
        <B args={[1.3, 0.35, 1]} pos={[0, 0.3, 0]} m={MAT.blue} />
        {[0.12, 0.66].map((y, i) => (
          <B key={y} args={[1.1, 0.42, 0.8]} pos={[0, 0.68 + y, 0]} m={i ? MAT.steel : MAT.darkSteel} />
        ))}
      </Machine>

      <PlcCabinet p={p} at={[3.3, 0, -2.9]} />
    </group>
  );
}

// ================================================================ ferrage

function Weld(p: StationMachinesProps) {
  const running = p.activity > 0;
  return (
    <group>
      {!p.only && (
        <>
          {/* Cellule protégée : barrières sur trois côtés, accès convoyeur ouvert */}
          <Fence from={[-2.7, -2.7]} to={[2.7, -2.7]} />
          <Fence from={[-2.7, 2.7]} to={[-0.9, 2.7]} />
          <Fence from={[0.9, 2.7]} to={[2.7, 2.7]} />
          <Fence from={[-2.7, -2.7]} to={[-2.7, -0.9]} />
          <Fence from={[-2.7, 0.9]} to={[-2.7, 2.7]} />
          <Fence from={[2.7, -2.7]} to={[2.7, -0.9]} />
          <Fence from={[2.7, 0.9]} to={[2.7, 2.7]} />

          {/* Gabarit et caisse en blanc en cours de soudage */}
          <B args={[2.6, 0.6, 1.4]} pos={[0, 0.3, 0]} m={MAT.darkSteel} />
          <B args={[2.2, 0.55, 1.1]} pos={[0, 0.95, 0]} m={MAT.coil} />
          <B args={[1.2, 0.45, 1.02]} pos={[-0.15, 1.45, 0]} m={MAT.coil} />
        </>
      )}

      <Machine id="robots" p={p} at={[0, 0, 0]} lamp={[0, 3.3, 0]} ring={2.4}>
        {[
          [-1.35, 1.55, 1],
          [1.35, 1.55, 1],
          [-1.35, -1.55, -1],
          [1.35, -1.55, -1],
        ].map(([x, z, side], i) => (
          <WeldRobot key={i} x={x} z={z} side={side} speed={running ? 0.7 : 0} offset={i * 0.9} />
        ))}
      </Machine>

      <Machine id="gun" p={p} at={[-3.25, 0, -2.3]} lamp={[0.3, 1.5, 0.3]} ring={0.6}>
        {/* Poste de rodage des électrodes et pince de rechange */}
        <C r={0.25} h={1} pos={[0, 0.5, 0]} m={MAT.darkSteel} />
        <B args={[0.6, 0.3, 0.5]} pos={[0, 1.15, 0]} m={MAT.blue} />
        <WeldGun pos={[0, 1.45, 0]} />
      </Machine>

      <Machine id="cooling" p={p} at={[3.15, 0, -2.6]} lamp={[0.5, 1.6, 0.4]} ring={0.85}>
        {/* Groupe froid + tuyauteries vers la cellule */}
        <B args={[1.1, 1.4, 0.8]} pos={[0, 0.7, 0]} m={MAT.machineWhite} />
        <B args={[0.9, 0.04, 0.6]} pos={[0, 1.42, 0]} m={MAT.darkSteel} />
        <C r={0.07} h={2.2} pos={[-1.2, 0.35, 0]} rot={[0, 0, Math.PI / 2]} m={MAT.blue} />
        <C r={0.07} h={2.2} pos={[-1.2, 0.55, 0.2]} rot={[0, 0, Math.PI / 2]} m={MAT.blue} />
      </Machine>

      <PlcCabinet p={p} at={[-3.3, 0, 2.9]} />
    </group>
  );
}

function WeldGun({ pos }: { pos: [number, number, number] }) {
  return (
    <group position={pos}>
      <B args={[0.18, 0.4, 0.14]} pos={[0, 0.1, 0]} m={MAT.darkSteel} />
      <B args={[0.06, 0.06, 0.38]} pos={[0, 0.28, 0.14]} m={MAT.steel} />
      <B args={[0.06, 0.06, 0.38]} pos={[0, -0.08, 0.14]} m={MAT.steel} />
    </group>
  );
}

/** Robot 6 axes : socle, tourelle, bras, avant-bras, poignet et pince de soudage. */
function WeldRobot({ x, z, side, speed, offset }: { x: number; z: number; side: number; speed: number; offset: number }) {
  const phase = usePhase(speed);
  const turret = useRef<THREE.Group>(null);
  const lower = useRef<THREE.Group>(null);
  const upper = useRef<THREE.Group>(null);
  const spark = useRef<THREE.MeshStandardMaterial>(null);
  useTick(() => {
    const a = phase.current * TAU + offset;
    if (turret.current) turret.current.rotation.y = (side > 0 ? Math.PI : 0) + 0.55 * Math.sin(a * 0.5);
    if (lower.current) lower.current.rotation.x = 0.35 + 0.2 * Math.sin(a);
    if (upper.current) upper.current.rotation.x = 1.2 + 0.3 * Math.sin(a + 1);
    if (spark.current) spark.current.emissiveIntensity = speed > 0 && Math.sin(a * 3) > 0.7 ? 2.5 : 0;
  });
  return (
    <group position={[x, 0, z]}>
      <C r={0.38} h={0.3} pos={[0, 0.15, 0]} m={MAT.graphite} />
      <group ref={turret} position-y={0.3}>
        <C r={0.3} h={0.45} pos={[0, 0.22, 0]} m={MAT.machineWhite} />
        <group ref={lower} position-y={0.45}>
          <B args={[0.24, 1.15, 0.28]} pos={[0, 0.55, 0]} m={MAT.machineWhite} />
          <group ref={upper} position-y={1.1}>
            <C r={0.15} h={0.32} rot={[0, 0, Math.PI / 2]} m={MAT.machineGrey} />
            <B args={[0.2, 0.95, 0.22]} pos={[0, 0.48, 0]} m={MAT.machineWhite} />
            <WeldGun pos={[0, 1.05, 0]} />
            <mesh position={[0, 1.02, 0.34]}>
              <sphereGeometry args={[0.06, 8, 8]} />
              <meshStandardMaterial ref={spark} color="#fde68a" emissive="#fbbf24" emissiveIntensity={0} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}

// =============================================================== peinture

function Paint(p: StationMachinesProps) {
  const phase = usePhase(p.activity * 0.4);
  const bath = useRef<THREE.MeshStandardMaterial>(null);
  useTick(() => {
    if (bath.current) bath.current.emissiveIntensity = 0.15 + 0.08 * Math.sin(phase.current * TAU);
  });
  return (
    <group>
      <Machine id="ecoat" p={p} at={[-2.4, 0, 0]} lamp={[0.8, 1.35, 0.9]} ring={1.25}>
        {/* Cuve d'immersion de cataphorèse */}
        <B args={[2.2, 1, 1.6]} pos={[0, 0.5, 0]} m={MAT.machineGrey} />
        <mesh position={[0, 1.0, 0]}>
          <boxGeometry args={[1.9, 0.03, 1.35]} />
          <meshStandardMaterial ref={bath} color="#3b4a5c" emissive="#2d4b73" emissiveIntensity={0.15} roughness={0.15} />
        </mesh>
        <B args={[2.4, 0.08, 0.08]} pos={[0, 2.3, 0]} m={MAT.darkSteel} />
        {[-1.15, 1.15].map((x) => (
          <B key={x} args={[0.08, 2.3, 0.08]} pos={[x, 1.15, 0.7]} m={MAT.darkSteel} />
        ))}
      </Machine>

      <Machine id="booth" p={p} at={[0.9, 0, 0]} lamp={[1.6, 3.1, 1.25]} ring={1.6}>
        {/* Cabine vitrée : structure, parois translucides, toit filtrant, extraction */}
        <B args={[3.2, 2.6, 2.4]} pos={[0, 1.3, 0]} m={MAT.glass} />
        {[-1.6, 1.6].map((x) =>
          [-1.2, 1.2].map((zz) => <B key={`${x}${zz}`} args={[0.1, 2.6, 0.1]} pos={[x, 1.3, zz]} m={MAT.machineWhite} />),
        )}
        <B args={[3.4, 0.35, 2.6]} pos={[0, 2.75, 0]} m={MAT.machineWhite} />
        <C r={0.32} h={1.4} pos={[-0.9, 3.55, -0.6]} m={MAT.steel} />
        <C r={0.32} h={1.4} pos={[0.9, 3.55, -0.6]} m={MAT.steel} />
        <B args={[2.9, 0.08, 2.2]} pos={[0, 0.04, 0]} m={MAT.graphite} />
        <PaintRobot x={-0.7} z={0.7} speed={p.activity * 0.5} offset={0} />
        <PaintRobot x={0.7} z={-0.7} speed={p.activity * 0.5} offset={Math.PI} />
        <B args={[1.9, 0.5, 0.95]} pos={[0, 0.65, 0]} m={MAT.blue} />
      </Machine>

      <Machine id="oven" p={p} at={[0, 0, -2.75]} lamp={[3, 1.85, 0.6]} ring={1}>
        {/* Four tunnel long, isolé, avec brûleurs */}
        <B args={[6.6, 1.6, 1.1]} pos={[0, 0.8, 0]} m={MAT.machineWhite} />
        <B args={[6.7, 0.1, 1.2]} pos={[0, 1.62, 0]} m={MAT.steel} />
        {[-2.2, 0, 2.2].map((x) => (
          <C key={x} r={0.16} h={0.8} pos={[x, 2.05, 0]} m={MAT.steel} />
        ))}
      </Machine>

      <PlcCabinet p={p} at={[3.3, 0, 2.9]} />
    </group>
  );
}

function PaintRobot({ x, z, speed, offset }: { x: number; z: number; speed: number; offset: number }) {
  const phase = usePhase(speed);
  const head = useRef<THREE.Group>(null);
  useTick(() => {
    const a = phase.current * TAU + offset;
    if (head.current) {
      head.current.rotation.y = 1.1 * Math.sin(a);
      head.current.rotation.z = 0.3 * Math.sin(a * 2);
    }
  });
  return (
    <group position={[x, 0.1, z]}>
      <C r={0.18} h={1.1} r2={0.24} pos={[0, 0.55, 0]} m={MAT.machineWhite} />
      <group ref={head} position-y={1.15}>
        <C r={0.09} h={0.85} pos={[0.38, 0, 0]} rot={[0, 0, Math.PI / 2]} m={MAT.machineWhite} />
        <mesh position={[0.82, 0, 0]} material={MAT.darkSteel}>
          <coneGeometry args={[0.1, 0.22, 10]} />
        </mesh>
      </group>
    </group>
  );
}

// ============================================================== habillage

function Trim(p: StationMachinesProps) {
  const phase = usePhase(p.activity * 0.25);
  const agv = useRef<THREE.Group>(null);
  const trolley = useRef<THREE.Group>(null);
  useTick(() => {
    const a = phase.current * TAU;
    if (agv.current) {
      agv.current.position.x = 1.8 * Math.sin(a);
      agv.current.rotation.y = Math.cos(a) >= 0 ? 0 : Math.PI;
    }
    if (trolley.current) trolley.current.position.x = 1.5 * Math.sin(a * 2);
  });
  return (
    <group>
      <Machine id="assembly" p={p} at={[0, 0, 0]} lamp={[2.15, 2.75, 0.6]} ring={2}>
        {/* Plateforme d'assemblage, véhicule peint, portique et manipulateur de cockpit */}
        <B args={[4.4, 0.45, 1.8]} pos={[0, 0.22, 0]} m={MAT.machineGrey} />
        <B args={[1.9, 0.5, 0.95]} pos={[0, 0.72, 0]} m={MAT.blue} />
        <B args={[1.05, 0.4, 0.9]} pos={[-0.15, 1.15, 0]} m={MAT.glass} />
        {[-2.1, 2.1].map((x) => (
          <B key={x} args={[0.14, 2.6, 0.14]} pos={[x, 1.3, -0.8]} m={MAT.darkSteel} />
        ))}
        <B args={[4.4, 0.16, 0.16]} pos={[0, 2.6, -0.8]} m={MAT.darkSteel} />
        <group ref={trolley} position={[0, 2.6, -0.8]}>
          <B args={[0.3, 0.5, 0.3]} pos={[0, -0.3, 0]} m={MAT.blue} />
          <C r={0.04} h={0.6} pos={[0, -0.8, 0.3]} m={MAT.steel} />
          {/* Cockpit (planche de bord) porté par le manipulateur */}
          <B args={[0.9, 0.22, 0.3]} pos={[0, -1.1, 0.4]} m={MAT.graphite} />
        </group>
        {/* Rack de vitrages */}
        <group position={[1.6, 0, -1.4]}>
          <B args={[0.9, 0.1, 0.5]} pos={[0, 0.05, 0]} m={MAT.darkSteel} />
          {[0, 0.12, 0.24].map((dz) => (
            <B key={dz} args={[0.8, 0.6, 0.02]} pos={[0, 0.45, -0.12 + dz]} rot={[0.15, 0, 0]} m={MAT.glass} />
          ))}
        </group>
      </Machine>

      <Machine id="seats" p={p} at={[-2.5, 0, 2.5]} lamp={[0.7, 1.75, 0.5]} ring={0.95}>
        <B args={[1.4, 0.1, 1]} pos={[0, 0.05, 0]} m={MAT.wood} />
        {[-0.35, 0.35].map((x) =>
          [0, 0.75].map((y) => <Seat key={`${x}${y}`} pos={[x, 0.1 + y, 0]} />),
        )}
      </Machine>

      <Machine id="agv" p={p} at={[0, 0, 2.2]} lamp={[0, 0.9, 0]} ring={0.6}>
        <group ref={agv}>
          <B args={[1, 0.28, 0.66]} pos={[0, 0.2, 0]} m={MAT.machineWhite} />
          <B args={[1.02, 0.06, 0.68]} pos={[0, 0.34, 0]} m={MAT.blue} />
          <B args={[0.6, 0.35, 0.5]} pos={[0, 0.55, 0]} m={MAT.machineGrey} />
          <B args={[0.06, 0.1, 0.4]} pos={[0.51, 0.24, 0]} m={MAT.yellow} />
        </group>
      </Machine>

      <PlcCabinet p={p} at={[3.3, 0, -2.9]} />
    </group>
  );
}

function Seat({ pos }: { pos: [number, number, number] }) {
  return (
    <group position={pos}>
      <B args={[0.45, 0.12, 0.45]} pos={[0, 0.06, 0]} m={MAT.graphite} />
      <B args={[0.45, 0.5, 0.1]} pos={[0, 0.35, -0.2]} m={MAT.graphite} />
    </group>
  );
}

// ================================================= mariage châssis-moteur

function Marry(p: StationMachinesProps) {
  const phase = usePhase(p.activity * 0.35);
  const lift = useRef<THREE.Group>(null);
  const screws = useRef<THREE.Group>(null);
  const carrier = useRef<THREE.Group>(null);
  useTick(() => {
    const a = phase.current * TAU;
    if (lift.current) lift.current.position.y = 1.85 + 0.35 * Math.sin(a);
    if (screws.current) {
      screws.current.children.forEach((c) => (c.rotation.y = phase.current * 25));
      screws.current.position.y = 0.15 * Math.max(0, Math.sin(a + Math.PI / 2));
    }
    if (carrier.current) carrier.current.position.x = 1.4 * Math.sin(a * 0.5);
  });
  return (
    <group>
      <Machine id="lift" p={p} at={[0, 0, 0]} lamp={[1.75, 3.1, 1.2]} ring={1.9}>
        {[
          [-1.5, -1],
          [1.5, -1],
          [-1.5, 1],
          [1.5, 1],
        ].map(([x, z]) => (
          <B key={`${x}${z}`} args={[0.22, 3, 0.22]} pos={[x, 1.5, z]} m={MAT.blue} />
        ))}
        <B args={[3.3, 0.14, 0.14]} pos={[0, 3, -1]} m={MAT.blue} />
        <B args={[3.3, 0.14, 0.14]} pos={[0, 3, 1]} m={MAT.blue} />
        <group ref={lift} position-y={1.85}>
          {/* Caisse peinte suspendue au-dessus du châssis */}
          <B args={[2.1, 0.55, 1.05]} m={MAT.blue} />
          <B args={[1.1, 0.42, 0.98]} pos={[-0.15, 0.45, 0]} m={MAT.glass} />
          <B args={[2.6, 0.08, 1.4]} pos={[0, -0.32, 0]} m={MAT.darkSteel} />
        </group>
        {/* Groupe motopropulseur sur son support */}
        <B args={[2.2, 0.35, 1]} pos={[0, 0.2, 0]} m={MAT.darkSteel} />
        <Engine pos={[0.2, 0.4, 0]} />
      </Machine>

      <Machine id="screwdrivers" p={p} at={[1.7, 0, 1.8]} lamp={[0.6, 1.6, 0.3]} ring={0.75}>
        <B args={[1.2, 0.1, 0.5]} pos={[0, 1.7, 0]} m={MAT.darkSteel} />
        <group ref={screws}>
          {[-0.35, 0.35].map((x) => (
            <group key={x} position={[x, 0.6, 0]}>
              <C r={0.1} h={0.9} m={MAT.machineWhite} />
              <C r={0.04} h={0.3} pos={[0, -0.6, 0]} m={MAT.steel} />
              <B args={[0.06, 0.12, 0.06]} pos={[0.12, 0.3, 0]} m={MAT.yellow} />
            </group>
          ))}
        </group>
      </Machine>

      <Machine id="carriers" p={p} at={[0, 0, -2.1]} lamp={[-1.8, 0.9, 0]} ring={0.7}>
        <group ref={carrier}>
          <B args={[1.6, 0.3, 0.9]} pos={[0, 0.2, 0]} m={MAT.machineWhite} />
          <B args={[1.62, 0.06, 0.92]} pos={[0, 0.36, 0]} m={MAT.blue} />
          <Engine pos={[0, 0.4, 0]} />
        </group>
      </Machine>

      <Machine id="engines" p={p} at={[-2.7, 0, 2.5]} lamp={[0.8, 1.6, 0.5]} ring={0.95}>
        {[-0.45, 0.45].map((x) => (
          <group key={x} position={[x, 0, 0]}>
            <B args={[0.8, 0.12, 0.8]} pos={[0, 0.06, 0]} m={MAT.wood} />
            <Engine pos={[0, 0.12, 0]} />
          </group>
        ))}
      </Machine>

      <PlcCabinet p={p} at={[3.3, 0, -2.9]} />
    </group>
  );
}

/** Groupe motopropulseur stylisé : bloc, culasse, boîte de vitesses. */
function Engine({ pos }: { pos: [number, number, number] }) {
  return (
    <group position={pos}>
      <B args={[0.6, 0.45, 0.5]} pos={[0, 0.25, 0]} m={MAT.darkSteel} />
      <B args={[0.55, 0.14, 0.45]} pos={[0, 0.54, 0]} m={MAT.steel} />
      <C r={0.2} h={0.45} pos={[0.48, 0.22, 0]} rot={[0, 0, Math.PI / 2]} m={MAT.graphite} />
    </group>
  );
}

// ======================================================== contrôle qualité

function Qc(p: StationMachinesProps) {
  const phase = usePhase(p.activity * 0.4);
  const rollers = useRef<THREE.Group>(null);
  const scan = useRef<THREE.Group>(null);
  const scanMat = useRef<THREE.MeshStandardMaterial>(null);
  useTick(() => {
    const a = phase.current * TAU;
    // Rotation autour de l'axe propre du rouleau (l'orientation fixe est portée par rotation.x).
    rollers.current?.children.forEach((c) => (c.rotation.y = phase.current * 12));
    if (scan.current) scan.current.position.x = 1.1 * Math.sin(a);
    if (scanMat.current) scanMat.current.emissiveIntensity = p.activity > 0 ? 1.2 : 0;
  });
  return (
    <group>
      <Machine id="geometry" p={p} at={[-1.6, 0, 0]} lamp={[1.4, 3.3, 1.3]} ring={1.7}>
        {/* Portique de mesure avec barre de scan */}
        {[-1.3, 1.3].map((x) => (
          <B key={x} args={[0.35, 3, 2.4]} pos={[x, 1.5, 0]} m={MAT.machineWhite} />
        ))}
        <B args={[2.95, 0.4, 2.4]} pos={[0, 3.1, 0]} m={MAT.blue} />
        <group ref={scan} position-y={2.75}>
          <mesh>
            <boxGeometry args={[0.07, 0.1, 2.2]} />
            <meshStandardMaterial ref={scanMat} color="#e0f2fe" emissive="#7dd3fc" emissiveIntensity={0} />
          </mesh>
        </group>
        <FinishedCar pos={[0, 0.05, 0]} />
      </Machine>

      <Machine id="rollers" p={p} at={[1.5, 0, 0]} lamp={[0.9, 1.1, 0.9]} ring={1.2}>
        <B args={[2, 0.35, 1.6]} pos={[0, 0.17, 0]} m={MAT.darkSteel} />
        <group ref={rollers}>
          {[-0.55, 0.55].map((x) =>
            [-0.5, 0.5].map((z) => (
              <mesh key={`${x}${z}`} position={[x, 0.38, z]} rotation-x={Math.PI / 2} material={MAT.steel}>
                <cylinderGeometry args={[0.14, 0.14, 0.5, 16]} />
              </mesh>
            )),
          )}
        </group>
      </Machine>

      <Machine id="leak" p={p} at={[0.6, 0, -2.6]} lamp={[1.4, 2.65, 0.6]} ring={1.1}>
        <B args={[3, 2.4, 1.1]} pos={[0, 1.2, 0]} m={MAT.glass} />
        <B args={[3.1, 0.25, 1.2]} pos={[0, 2.5, 0]} m={MAT.machineWhite} />
        {[-1, 0, 1].map((x) => (
          <C key={x} r={0.05} h={0.3} pos={[x, 2.25, 0]} m={MAT.steel} />
        ))}
      </Machine>

      <Machine id="rework" p={p} at={[-2.4, 0, 2.6]} lamp={[0.8, 1.6, 0.6]} ring={0.95}>
        <B args={[1.6, 0.05, 1.1]} pos={[0, 0.025, 0]} m={hazardMaterial(1.6)} />
        <B args={[0.5, 0.9, 0.4]} pos={[0.55, 0.45, -0.3]} m={MAT.orange} />
        <B args={[0.6, 0.06, 0.4]} pos={[-0.3, 0.9, -0.3]} m={MAT.steel} />
        <C r={0.03} h={0.9} pos={[-0.3, 0.45, -0.3]} m={MAT.steel} />
      </Machine>

      <PlcCabinet p={p} at={[3.3, 0, 2.9]} />
    </group>
  );
}

/** Véhicule terminé (dans le portique de contrôle). */
function FinishedCar({ pos }: { pos: [number, number, number] }) {
  return (
    <group position={pos}>
      <B args={[2, 0.5, 0.95]} pos={[0, 0.45, 0]} m={MAT.blue} />
      <B args={[1.05, 0.38, 0.88]} pos={[-0.15, 0.88, 0]} m={MAT.glass} />
      {[
        [0.62, 0.45],
        [0.62, -0.45],
        [-0.62, 0.45],
        [-0.62, -0.45],
      ].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, 0.2, z]} rotation-x={Math.PI / 2} material={MAT.rubber}>
          <cylinderGeometry args={[0.2, 0.2, 0.12, 16]} />
        </mesh>
      ))}
    </group>
  );
}

