"use client";

// Machines animées de chaque poste (géométrie procédurale). La vitesse d'animation vient uniquement
// du statut exposé par le jumeau : 1 = normal, 0,5 = ralenti, 0 = panne / arrêt / non mesuré.
// Les robots du ferrage s'animent individuellement selon `state.robots` (R1, R2).

import { useRef } from "react";
import { ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { VISUAL_COLOR } from "@/lib/status";
import { usePhase, useTick } from "./animation";

const NEUTRAL = "#cbd5e1";
const DARK = "#64748b";
const STEEL = "#94a3b8";
const TAU = Math.PI * 2;

export interface MachineDef {
  key: string;
  stationId: string;
  name: string;
  anchor: [number, number, number]; // position de l'étiquette, relative au poste
  robot?: string; // identifiant du simulateur quand il existe (R1, R2)
}

/** Équipements nommés de chaque poste. Seuls R1 / R2 sont des identifiants du simulateur. */
export function machinesFor(stationId: string, robots: Record<string, string> | null): MachineDef[] {
  switch (stationId) {
    case "stamp":
      return [
        { key: "stamp-press", stationId, name: "Presse d'emboutissage", anchor: [0.6, 4.3, 0.9] },
        { key: "stamp-coil", stationId, name: "Dérouleur de bobines", anchor: [-2.3, 1.9, 1.2] },
      ];
    case "weld": {
      const ids = robots ? Object.keys(robots).slice(0, 2) : ["R1", "R2"];
      return ids.map((r, i) => ({
        key: `weld-${r}`,
        stationId,
        name: `Robot de soudage ${r}`,
        anchor: [0, 2.9, i === 0 ? 1.6 : -1.6] as [number, number, number],
        robot: r,
      }));
    }
    case "paint":
      return [
        { key: "paint-booth", stationId, name: "Cabine de peinture", anchor: [-1.4, 3.1, 1.3] },
        { key: "paint-robots", stationId, name: "Robots de peinture", anchor: [1.3, 2.0, 1.4] },
      ];
    case "trim":
      return [
        { key: "trim-agv", stationId, name: "AGV d'approvisionnement", anchor: [0, 1.2, 2.1] },
        { key: "trim-manip", stationId, name: "Manipulateur de cockpit", anchor: [-1.2, 2.9, 0] },
      ];
    case "marry":
      return [
        { key: "marry-lift", stationId, name: "Élévateur de châssis", anchor: [-1.5, 2.9, 1] },
        { key: "marry-screw", stationId, name: "Visseuses industrielles", anchor: [1.4, 1.1, 1.3] },
      ];
    case "qc":
      return [
        { key: "qc-rollers", stationId, name: "Banc de contrôle à rouleaux", anchor: [0, 0.8, 1.5] },
        { key: "qc-gantry", stationId, name: "Portique de contrôle géométrique", anchor: [0, 3.6, 0] },
      ];
    default:
      return [];
  }
}

interface MachinesProps {
  stationId: string;
  color: string; // couleur d'état du poste
  activity: number; // 0..1, d'après le statut du jumeau
  robots: Record<string, string> | null;
  highlightKey: string | null; // machine désignée par un incident (pulsation)
  onHover: (key: string | null) => void;
}

export function StationMachines(p: MachinesProps) {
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

// ---------------------------------------------------------------- outils

/** Matériau qui pulse en rouge quand la machine est désignée par un incident. */
function usePulse(active: boolean) {
  const ref = useRef<THREE.MeshStandardMaterial>(null);
  useTick((t) => {
    const m = ref.current;
    if (!m) return;
    if (active) {
      m.emissive.set(VISUAL_COLOR.fault);
      m.emissiveIntensity = 0.45 + 0.45 * Math.sin(t * 5);
    } else {
      m.emissiveIntensity = 0;
    }
  });
  return ref;
}

function hoverProps(key: string, onHover: (k: string | null) => void) {
  return {
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      onHover(key);
    },
    onPointerOut: () => onHover(null),
  };
}

// ----------------------------------------------------------- emboutissage

function Stamp({ color, activity, highlightKey, onHover }: MachinesProps) {
  const phase = usePhase(activity * 0.6);
  const ram = useRef<THREE.Group>(null);
  const coil = useRef<THREE.Mesh>(null);
  const pulse = usePulse(highlightKey === "stamp-press");
  useTick(() => {
    const a = phase.current * TAU;
    // Descente rapide, remontée plus lente.
    if (ram.current) ram.current.position.y = 2.15 + 0.55 * Math.pow(0.5 + 0.5 * Math.cos(a), 0.6);
    if (coil.current) coil.current.rotation.z = -phase.current * 2.5;
  });
  return (
    <group>
      <group {...hoverProps("stamp-press", onHover)}>
        <mesh position={[0, 0.55, 0]}>
          <boxGeometry args={[3, 0.8, 2]} />
          <meshStandardMaterial color={NEUTRAL} />
        </mesh>
        {[-1.3, 1.3].map((px) => (
          <mesh key={px} position={[px, 1.9, 0]}>
            <boxGeometry args={[0.6, 3.2, 0.8]} />
            <meshStandardMaterial color={DARK} />
          </mesh>
        ))}
        <mesh position={[0, 3.75, 0]}>
          <boxGeometry args={[3.4, 0.9, 1.6]} />
          <meshStandardMaterial ref={pulse} color={color} roughness={0.55} />
        </mesh>
        {/* Coulisseau mobile */}
        <group ref={ram} position-y={2.6}>
          <mesh>
            <boxGeometry args={[2, 0.55, 1.3]} />
            <meshStandardMaterial color={color} roughness={0.55} />
          </mesh>
          <mesh position-y={0.7}>
            <cylinderGeometry args={[0.12, 0.12, 1.2, 10]} />
            <meshStandardMaterial color={STEEL} metalness={0.6} roughness={0.3} />
          </mesh>
        </group>
        {/* Tôle sur la table (décor) */}
        <mesh position={[0, 1.0, 0]}>
          <boxGeometry args={[1.6, 0.05, 1.1]} />
          <meshStandardMaterial color="#d1d5db" metalness={0.7} roughness={0.35} />
        </mesh>
      </group>
      <group position={[-2.4, 0, 0.9]} {...hoverProps("stamp-coil", onHover)}>
        <mesh position-y={0.4}>
          <boxGeometry args={[0.9, 0.5, 0.9]} />
          <meshStandardMaterial color={DARK} />
        </mesh>
        <mesh ref={coil} position-y={1.05} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.55, 0.55, 0.7, 20]} />
          <meshStandardMaterial color={STEEL} metalness={0.6} roughness={0.35} />
        </mesh>
      </group>
    </group>
  );
}

// ---------------------------------------------------------------- ferrage

function Weld({ color, activity, robots, highlightKey, onHover }: MachinesProps) {
  const ids = robots ? Object.keys(robots).slice(0, 2) : ["R1", "R2"];
  const stationRunning = activity > 0;
  return (
    <group>
      <mesh position={[0, 0.6, 0]}>
        <boxGeometry args={[3.2, 0.9, 1.6]} />
        <meshStandardMaterial color={color} roughness={0.55} />
      </mesh>
      {ids.map((r, i) => {
        const rs = robots?.[r];
        // Un robot « ok » ne bouge que si le ferrage tourne (arrêt sécurité ou réparation = tout le poste à l'arrêt).
        const running = stationRunning && (rs == null || rs === "ok");
        const robotColor = rs === "down" ? VISUAL_COLOR.fault : running ? VISUAL_COLOR.ok : VISUAL_COLOR.stopped;
        return (
          <WeldRobot
            key={r}
            machineKey={`weld-${r}`}
            side={i === 0 ? 1 : -1}
            speed={running ? 0.7 : 0}
            color={robotColor}
            highlighted={highlightKey === `weld-${r}`}
            onHover={onHover}
          />
        );
      })}
    </group>
  );
}

function WeldRobot({
  machineKey,
  side,
  speed,
  color,
  highlighted,
  onHover,
}: {
  machineKey: string;
  side: number;
  speed: number;
  color: string;
  highlighted: boolean;
  onHover: (k: string | null) => void;
}) {
  const phase = usePhase(speed);
  const base = useRef<THREE.Group>(null);
  const upper = useRef<THREE.Group>(null);
  const tip = useRef<THREE.MeshStandardMaterial>(null);
  const pulse = usePulse(highlighted);
  useTick(() => {
    const a = phase.current * TAU + (side > 0 ? 0 : Math.PI / 2);
    if (base.current) base.current.rotation.y = 0.7 * Math.sin(a * 0.5);
    if (upper.current) upper.current.rotation.x = side * (0.5 + 0.35 * Math.sin(a));
    // Étincelle de soudage seulement quand le robot travaille.
    if (tip.current) tip.current.emissiveIntensity = speed > 0 && Math.sin(a * 3) > 0.6 ? 2 : 0;
  });
  return (
    <group position={[0, 0.12, side * 1.45]} {...hoverProps(machineKey, onHover)}>
      <mesh position-y={0.25}>
        <cylinderGeometry args={[0.4, 0.45, 0.5, 16]} />
        <meshStandardMaterial color={DARK} />
      </mesh>
      <group ref={base} position-y={0.5}>
        <mesh position-y={0.7}>
          <boxGeometry args={[0.32, 1.4, 0.32]} />
          <meshStandardMaterial ref={pulse} color={color} />
        </mesh>
        <group ref={upper} position-y={1.4}>
          <mesh position={[0, 0, -side * 0.55]} rotation-x={Math.PI / 2}>
            <boxGeometry args={[0.24, 1.1, 0.24]} />
            <meshStandardMaterial color={color} />
          </mesh>
          <mesh position={[0, -0.2, -side * 1.1]}>
            <sphereGeometry args={[0.12, 10, 10]} />
            <meshStandardMaterial ref={tip} color="#fde68a" emissive="#fbbf24" emissiveIntensity={0} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

// --------------------------------------------------------------- peinture

function Paint({ color, activity, highlightKey, onHover }: MachinesProps) {
  const pulse = usePulse(highlightKey === "paint-booth");
  return (
    <group>
      {/* Cabine translucide pour voir les robots à l'intérieur */}
      <group {...hoverProps("paint-booth", onHover)}>
        <mesh position={[0, 1.35, 0]}>
          <boxGeometry args={[4.2, 2.4, 2.6]} />
          <meshStandardMaterial ref={pulse} color={color} transparent opacity={0.4} depthWrite={false} roughness={0.4} />
        </mesh>
        <mesh position={[0, 2.7, 0]}>
          <boxGeometry args={[4.4, 0.3, 2.8]} />
          <meshStandardMaterial color={NEUTRAL} />
        </mesh>
        {[-1.2, 1.2].map((px) => (
          <mesh key={px} position={[px, 3.3, 0]}>
            <cylinderGeometry args={[0.25, 0.25, 0.9, 12]} />
            <meshStandardMaterial color={DARK} />
          </mesh>
        ))}
      </group>
      <group {...hoverProps("paint-robots", onHover)}>
        <PaintRobot x={-0.9} z={0.75} speed={activity * 0.5} offset={0} />
        <PaintRobot x={0.9} z={-0.75} speed={activity * 0.5} offset={Math.PI} />
      </group>
    </group>
  );
}

function PaintRobot({ x, z, speed, offset }: { x: number; z: number; speed: number; offset: number }) {
  const phase = usePhase(speed);
  const head = useRef<THREE.Group>(null);
  useTick(() => {
    const a = phase.current * TAU + offset;
    if (head.current) {
      head.current.rotation.y = 1.2 * Math.sin(a);
      head.current.rotation.z = 0.3 * Math.sin(a * 2);
    }
  });
  return (
    <group position={[x, 0.12, z]}>
      <mesh position-y={0.5}>
        <cylinderGeometry args={[0.18, 0.25, 1, 12]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>
      <group ref={head} position-y={1.05}>
        <mesh position={[0.35, 0, 0]} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.09, 0.09, 0.8, 10]} />
          <meshStandardMaterial color="#f8fafc" />
        </mesh>
        <mesh position={[0.78, 0, 0]}>
          <coneGeometry args={[0.1, 0.22, 10]} />
          <meshStandardMaterial color={DARK} />
        </mesh>
      </group>
    </group>
  );
}

// --------------------------------------------------------------- habillage

function Trim({ color, activity, onHover }: MachinesProps) {
  const phase = usePhase(activity * 0.25);
  const agv = useRef<THREE.Group>(null);
  const trolley = useRef<THREE.Group>(null);
  useTick(() => {
    const a = phase.current * TAU;
    if (agv.current) {
      agv.current.position.x = 1.7 * Math.sin(a);
      agv.current.rotation.y = Math.cos(a) >= 0 ? 0 : Math.PI;
    }
    if (trolley.current) trolley.current.position.x = 1.6 * Math.sin(a * 2);
  });
  return (
    <group>
      <mesh position={[0, 0.5, 0]}>
        <boxGeometry args={[4.2, 0.75, 1.6]} />
        <meshStandardMaterial color={color} roughness={0.55} />
      </mesh>
      {[-1.4, 1.4].map((px) => (
        <mesh key={px} position={[px, 0.9, -1.45]}>
          <boxGeometry args={[0.9, 1.5, 0.6]} />
          <meshStandardMaterial color={NEUTRAL} />
        </mesh>
      ))}
      {/* Portique + manipulateur de cockpit */}
      <group {...hoverProps("trim-manip", onHover)}>
        {[-2, 2].map((px) => (
          <mesh key={px} position={[px, 1.3, 0]}>
            <boxGeometry args={[0.15, 2.4, 0.15]} />
            <meshStandardMaterial color={DARK} />
          </mesh>
        ))}
        <mesh position={[0, 2.5, 0]}>
          <boxGeometry args={[4.2, 0.14, 0.14]} />
          <meshStandardMaterial color={DARK} />
        </mesh>
        <group ref={trolley} position-y={2.5}>
          <mesh position-y={-0.35}>
            <boxGeometry args={[0.3, 0.6, 0.3]} />
            <meshStandardMaterial color={color} />
          </mesh>
          <mesh position-y={-0.75}>
            <boxGeometry args={[0.7, 0.2, 0.5]} />
            <meshStandardMaterial color={STEEL} />
          </mesh>
        </group>
      </group>
      {/* AGV d'approvisionnement */}
      <group ref={agv} position={[0, 0.12, 1.7]} {...hoverProps("trim-agv", onHover)}>
        <mesh position-y={0.18}>
          <boxGeometry args={[0.9, 0.26, 0.6]} />
          <meshStandardMaterial color="#f59e0b" />
        </mesh>
        <mesh position-y={0.5}>
          <boxGeometry args={[0.6, 0.4, 0.45]} />
          <meshStandardMaterial color={NEUTRAL} />
        </mesh>
      </group>
    </group>
  );
}

// -------------------------------------------------- mariage châssis-moteur

function Marry({ color, activity, onHover }: MachinesProps) {
  const phase = usePhase(activity * 0.35);
  const lift = useRef<THREE.Group>(null);
  const screws = useRef<THREE.Group>(null);
  useTick(() => {
    const a = phase.current * TAU;
    if (lift.current) lift.current.position.y = 1.75 + 0.35 * Math.sin(a);
    if (screws.current) {
      screws.current.children.forEach((c) => (c.rotation.y = phase.current * 25));
      screws.current.position.y = 0.15 * Math.max(0, Math.sin(a + Math.PI / 2));
    }
  });
  return (
    <group>
      <group {...hoverProps("marry-lift", onHover)}>
        {[
          [-1.4, -0.9],
          [1.4, -0.9],
          [-1.4, 0.9],
          [1.4, 0.9],
        ].map(([px, pz]) => (
          <mesh key={`${px}${pz}`} position={[px, 1.4, pz]}>
            <cylinderGeometry args={[0.14, 0.14, 2.6, 12]} />
            <meshStandardMaterial color={DARK} />
          </mesh>
        ))}
        <group ref={lift} position-y={1.75}>
          <mesh>
            <boxGeometry args={[3.2, 0.3, 2.2]} />
            <meshStandardMaterial color={color} roughness={0.55} />
          </mesh>
        </group>
        {/* Groupe motopropulseur sur son porteur */}
        <mesh position={[0, 0.6, 0]}>
          <boxGeometry args={[1.3, 0.8, 1]} />
          <meshStandardMaterial color={color} roughness={0.55} />
        </mesh>
      </group>
      <group ref={screws} {...hoverProps("marry-screw", onHover)}>
        {[0.9, 1.5].map((px) => (
          <group key={px} position={[px, 0.12, 1.25]}>
            <mesh position-y={0.55}>
              <cylinderGeometry args={[0.12, 0.12, 1.1, 10]} />
              <meshStandardMaterial color={STEEL} metalness={0.5} />
            </mesh>
            <mesh position={[0.12, 0.8, 0]}>
              <boxGeometry args={[0.1, 0.1, 0.1]} />
              <meshStandardMaterial color="#f59e0b" />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

// ---------------------------------------------------------- contrôle qualité

function Qc({ color, activity, onHover }: MachinesProps) {
  const phase = usePhase(activity * 0.4);
  const rollers = useRef<THREE.Group>(null);
  const scan = useRef<THREE.Group>(null);
  const scanMat = useRef<THREE.MeshStandardMaterial>(null);
  useTick(() => {
    const a = phase.current * TAU;
    rollers.current?.children.forEach((c) => (c.rotation.y = phase.current * 12));
    if (scan.current) scan.current.position.x = 1.25 * Math.sin(a);
    if (scanMat.current) scanMat.current.emissiveIntensity = activity > 0 ? 1.2 : 0;
  });
  return (
    <group>
      <group {...hoverProps("qc-gantry", onHover)}>
        {[-1.6, 1.6].map((px) => (
          <mesh key={px} position={[px, 1.45, 0]}>
            <boxGeometry args={[0.4, 2.7, 2.4]} />
            <meshStandardMaterial color={color} roughness={0.55} />
          </mesh>
        ))}
        <mesh position={[0, 2.95, 0]}>
          <boxGeometry args={[3.6, 0.4, 2.4]} />
          <meshStandardMaterial color={color} roughness={0.55} />
        </mesh>
        {/* Barre de mesure qui balaie le tunnel */}
        <group ref={scan} position-y={2.6}>
          <mesh>
            <boxGeometry args={[0.08, 0.12, 2.2]} />
            <meshStandardMaterial ref={scanMat} color="#bae6fd" emissive="#38bdf8" emissiveIntensity={0} />
          </mesh>
        </group>
      </group>
      <group ref={rollers} {...hoverProps("qc-rollers", onHover)}>
        {[-0.6, 0.6].map((px) => (
          <mesh key={px} position={[px, 0.25, 0]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.18, 0.18, 1.8, 16]} />
            <meshStandardMaterial color={DARK} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
