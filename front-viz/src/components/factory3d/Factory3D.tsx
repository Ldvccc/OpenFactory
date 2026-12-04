"use client";

// Vue 3D de l'intérieur de l'usine. Géométrie procédurale uniquement (aucun modèle téléchargé).
// Palier 2 : machines animées selon le statut du jumeau, convoyeurs et pièces qui suivent les files
// de /state, alertes cliquables. Étiquettes en DOM superposé, projetées à chaque image (aucune
// police distante, aucune racine React secondaire).

import { useEffect, useRef, useState } from "react";
import { Canvas, ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { STATIONS, StationDef } from "@/lib/stations";
import { incidentStationId, LiveTwinState } from "@/lib/twinClient";
import { INCIDENT_LABEL, stationVisual, StationVisual, VISUAL_COLOR } from "@/lib/status";
import { activityOf, conveyorFlows } from "@/lib/flow";
import { AnimationLoop, useTick } from "./animation";
import { MachineDef, machinesFor, StationMachines } from "./machines";
import { beltSlots, CONVEYOR_STAGE, Conveyor, ExitLane, STAGE_LABEL, visibleCapacity } from "./flow";

const SPACING = 9;
const HALF = 2.4; // demi-largeur occupée par un poste le long de la ligne
const EXIT_LENGTH = 6;
const SCENE_MIN_X = stationX(0) - 3.2; // dérouleur de bobines
const SCENE_MAX_X = stationX(STATIONS.length - 1) + HALF + EXIT_LENGTH;
const SCENE_CENTER_X = (SCENE_MIN_X + SCENE_MAX_X) / 2;
const SCENE_HALF_WIDTH = (SCENE_MAX_X - SCENE_MIN_X) / 2 + 0.5;
const SELECT = "#2563eb";
const LABEL_HEIGHT = 5.2;
const ZOOM_LABEL_DISTANCE = 17; // en deçà, les noms des machines s'affichent

export function stationX(index: number) {
  return (index - (STATIONS.length - 1) / 2) * SPACING;
}

interface Props {
  state: LiveTwinState | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
  resetKey: number; // incrémenté pour forcer le retour à la vue d'ensemble
  onContextLost: () => void;
}

interface StationAlert {
  level: "fault" | "intervention";
  text: string;
  machineKey: string | null; // machine désignée par l'incident, si le jumeau l'identifie
}

/** Alerte d'un poste, uniquement à partir des incidents et statuts renvoyés par le jumeau. */
function stationAlert(stationId: string, state: LiveTwinState | null, visual: StationVisual): StationAlert | null {
  if (!state) return null;
  const inc = [...state.incidents].reverse().find((i) => i.status !== "resolved" && incidentStationId(i) === stationId);
  if (inc) {
    const robot = typeof inc.details?.robot === "string" ? inc.details.robot : null;
    const machineKey = robot ? `weld-${robot}` : inc.type === "quality_drift" ? "paint-booth" : null;
    const what = `${INCIDENT_LABEL[inc.type] ?? inc.type}${robot ? ` ${robot}` : ""}`;
    return inc.status === "open"
      ? { level: "fault", text: what, machineKey }
      : { level: "intervention", text: `Intervention : ${what}`, machineKey: null };
  }
  if (visual.status === "fault") {
    const part = stationId === "trim" && state.montageBlockedBy ? ` (manque ${state.montageBlockedBy.replace("_", " ")})` : "";
    return { level: "fault", text: `${visual.label}${part}`, machineKey: null };
  }
  return null;
}

type AnchorKind = "station" | "machine" | "alert" | "badge";
interface Anchor {
  el: HTMLElement;
  pos: THREE.Vector3;
  kind: AnchorKind;
  focus: THREE.Vector3; // point servant à décider si la caméra est « proche »
}

export default function Factory3D({ state, selectedId, onSelect, resetKey, onContextLost }: Props) {
  const anchors = useRef(new Map<string, Anchor>());
  const [hovered, setHovered] = useState<string | null>(null);

  const visuals = STATIONS.map((s) => stationVisual(s.id, state));
  const alerts = STATIONS.map((s, i) => stationAlert(s.id, state, visuals[i]));
  const flows = conveyorFlows(state);
  const robots = state?.robots ?? null;

  /** Enregistre un élément DOM à projeter au-dessus d'un point 3D. */
  const anchor = (key: string, kind: AnchorKind, pos: [number, number, number], focus: [number, number, number]) => (
    el: HTMLElement | null,
  ) => {
    if (el) anchors.current.set(key, { el, kind, pos: new THREE.Vector3(...pos), focus: new THREE.Vector3(...focus) });
    else anchors.current.delete(key);
  };

  return (
    <div className="relative h-full w-full">
      <Canvas
        camera={{ position: [SCENE_CENTER_X, 20, 34], fov: 40, near: 0.5, far: 400 }}
        dpr={[1, 1.75]}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener("webglcontextlost", (e) => {
            e.preventDefault();
            onContextLost();
          });
        }}
      >
        <color attach="background" args={["#eef2f7"]} />
        <hemisphereLight args={["#ffffff", "#cbd5e1", 1.1]} />
        <directionalLight position={[12, 20, 10]} intensity={1.4} />
        <directionalLight position={[-14, 10, -8]} intensity={0.4} />

        <AnimationLoop>
          <Floor />

          {STATIONS.map((s, i) => (
            <Station
              key={s.id}
              def={s}
              x={stationX(i)}
              visual={visuals[i]}
              alert={alerts[i]}
              robots={robots}
              selected={selectedId === s.id}
              onSelect={onSelect}
              onHoverMachine={setHovered}
            />
          ))}

          {flows.map((f) => (
            <Conveyor
              key={f.index}
              fromX={stationX(f.index) + HALF}
              toX={stationX(f.index + 1) - HALF}
              speed={f.speed}
              count={f.count}
              stage={CONVEYOR_STAGE[f.index]}
            />
          ))}

          <ExitLane
            fromX={stationX(STATIONS.length - 1) + HALF}
            length={EXIT_LENGTH}
            carsOk={state?.kpis.carsOk ?? null}
          />
        </AnimationLoop>

        <OrbitControls
          makeDefault
          enableDamping
          dampingFactor={0.1}
          minDistance={5}
          maxDistance={90}
          maxPolarAngle={Math.PI / 2.15}
        />
        <CameraRig selectedId={selectedId} resetKey={resetKey} />
        <LabelProjector anchors={anchors} />
      </Canvas>

      {/* ------------------------------------------------ étiquettes DOM */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {STATIONS.map((s, i) => {
          const x = stationX(i);
          const visual = visuals[i];
          const color = VISUAL_COLOR[visual.status];
          const selected = selectedId === s.id;
          const alert = alerts[i];
          return (
            <div key={s.id}>
              <button
                ref={anchor(`st-${s.id}`, "station", [x, LABEL_HEIGHT, 0], [x, 1, 0])}
                type="button"
                onClick={() => onSelect(s.id)}
                style={{ visibility: "hidden" }}
                className={`pointer-events-auto absolute left-0 top-0 whitespace-nowrap rounded-md border bg-white/95 px-2 py-1 text-left shadow-sm ${
                  selected ? "z-10 border-blue-600 ring-2 ring-blue-300" : "border-slate-200 hover:border-slate-400"
                }`}
              >
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-900">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
                  {s.order}. {s.name}
                  {s.isBottleneck && <span className="text-[9px] font-bold text-amber-700">GOULOT</span>}
                </div>
                <div className="text-[10px] text-slate-500">
                  <span style={{ color }} className="font-semibold">
                    {visual.label}
                  </span>{" "}
                  · {s.capacityVph} véh/h nominal
                </div>
              </button>

              {alert && !selected && (
                <button
                  ref={anchor(`al-${s.id}`, "alert", [x, LABEL_HEIGHT, 0], [x, 1, 0])}
                  type="button"
                  onClick={() => onSelect(s.id)}
                  style={{ visibility: "hidden" }}
                  title="Zoomer sur le poste et ouvrir sa fiche"
                  className={`pointer-events-auto absolute left-0 top-0 z-20 flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold text-white shadow-lg ${
                    alert.level === "fault" ? "bg-red-600 hover:bg-red-700" : "bg-slate-500 hover:bg-slate-600"
                  }`}
                >
                  <span className="relative flex h-2 w-2">
                    {alert.level === "fault" && (
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
                    )}
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
                  </span>
                  {alert.level === "fault" ? "⚠ " : ""}
                  {alert.text}
                </button>
              )}

              {machinesFor(s.id, robots).map((m) => (
                <MachineLabel
                  key={m.key}
                  machine={m}
                  visual={visual}
                  robots={robots}
                  hovered={hovered === m.key}
                  highlighted={alert?.machineKey === m.key}
                  registerRef={anchor(`m-${m.key}`, "machine", [x + m.anchor[0], m.anchor[1], m.anchor[2]], [x, 1, 0])}
                />
              ))}
            </div>
          );
        })}

        {flows.map((f) => {
          const from = stationX(f.index) + HALF;
          const to = stationX(f.index + 1) - HALF;
          const len = to - from;
          const mid = (from + to) / 2;
          const overflow = f.count != null ? f.count - visibleCapacity(len) : 0;
          const forced = f.count == null || overflow > 0;
          return (
            <div
              key={f.index}
              ref={anchor(`cv-${f.index}`, "badge", [mid, 1.6, -1.65], [mid, 0.5, 0])}
              data-force={forced ? "1" : "0"}
              style={{ visibility: "hidden" }}
              className="absolute left-0 top-0 whitespace-nowrap rounded border border-slate-200 bg-white/90 px-1.5 py-0.5 text-[10px] text-slate-600 shadow-sm"
            >
              {f.count == null ? (
                "File non mesurée par le jumeau"
              ) : (
                <>
                  {STAGE_LABEL[CONVEYOR_STAGE[f.index]]} : <b className="text-slate-900">{f.count}</b>
                  {f.max ? ` / ${f.max}` : ""}
                  {overflow > 0 && <span className="font-semibold text-amber-700"> (+{overflow} non dessinés)</span>}
                </>
              )}
            </div>
          );
        })}
      </div>

      <p className="pointer-events-none absolute bottom-3 right-3 max-w-[320px] rounded-lg border border-slate-200 bg-white/90 px-2.5 py-1.5 text-[10px] leading-snug text-slate-600 shadow-sm">
        <b className="text-slate-800">Représentation des flux</b> : le nombre de pièces suit les files de{" "}
        <code>/state</code> (max {visibleCapacity(SPACING - 2 * HALF)} dessinées par convoyeur, {beltSlots(SPACING - 2 * HALF)} sur
        le tapis) ; ce n&apos;est pas un suivi individuel des véhicules.
        {state?.source !== "live" && <span className="text-amber-700"> Mode démo : files générées localement.</span>}
      </p>
    </div>
  );
}

function MachineLabel({
  machine,
  visual,
  robots,
  hovered,
  highlighted,
  registerRef,
}: {
  machine: MachineDef;
  visual: StationVisual;
  robots: Record<string, string> | null;
  hovered: boolean;
  highlighted: boolean;
  registerRef: (el: HTMLElement | null) => void;
}) {
  const robotState = machine.robot ? robots?.[machine.robot] : undefined;
  const detail = machine.robot
    ? robotState === "down"
      ? `${machine.robot} en panne (jumeau)`
      : robotState === "ok"
        ? `${machine.robot} en service (jumeau)${visual.status === "fault" || visual.status === "stopped" ? " — poste à l'arrêt" : ""}`
        : `${machine.robot} : état non exposé`
    : `État du poste : ${visual.label} (pas d'état individuel exposé par le jumeau)`;
  return (
    <div
      ref={registerRef}
      data-force={hovered ? "1" : "0"}
      style={{ visibility: "hidden" }}
      className={`absolute left-0 top-0 whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] shadow-sm ${
        highlighted
          ? "z-10 border border-red-300 bg-red-50 font-semibold text-red-700"
          : hovered
            ? "z-10 border border-slate-300 bg-white text-slate-800"
            : "border border-slate-200 bg-white/80 text-slate-600"
      }`}
    >
      {machine.name}
      {(hovered || highlighted) && <div className="font-normal text-slate-500">{detail}</div>}
    </div>
  );
}

/**
 * Place chaque élément DOM au-dessus de son point 3D. Noms des machines : affichés quand la caméra
 * est proche du poste ou au survol (en vue d'ensemble, l'alerte du poste suffit : pas de superposition).
 */
function LabelProjector({ anchors }: { anchors: React.RefObject<Map<string, Anchor>> }) {
  const v = useRef(new THREE.Vector3());
  useFrame(({ camera, size }) => {
    anchors.current.forEach((a) => {
      const near = camera.position.distanceTo(a.focus) < ZOOM_LABEL_DISTANCE;
      const forced = a.el.dataset.force === "1";
      const wanted = a.kind === "station" || a.kind === "alert" || forced || near;
      v.current.copy(a.pos).project(camera);
      const visible = wanted && v.current.z < 1 && Math.abs(v.current.x) < 1.2 && Math.abs(v.current.y) < 1.2;
      a.el.style.visibility = visible ? "visible" : "hidden";
      if (!visible) return;
      const px = ((v.current.x + 1) / 2) * size.width;
      const py = ((1 - v.current.y) / 2) * size.height;
      // L'alerte se place au-dessus de l'étiquette du poste.
      const lift = a.kind === "alert" ? " translateY(-46px)" : "";
      a.el.style.transform = `translate(${px}px, ${py}px) translate(-50%, -100%)${lift}`;
    });
  });
  return null;
}

// ------------------------------------------------------------------ caméra

type ControlsLike = { target: THREE.Vector3; update: () => void };

function CameraRig({ selectedId, resetKey }: { selectedId: string | null; resetKey: number }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const controls = useThree((s) => s.controls) as unknown as ControlsLike | null;
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const anim = useRef<{ fromPos: THREE.Vector3; toPos: THREE.Vector3; fromTarget: THREE.Vector3; toTarget: THREE.Vector3; t: number } | null>(null);

  useEffect(() => {
    if (!controls) return;
    const idx = STATIONS.findIndex((s) => s.id === selectedId);
    let toPos: THREE.Vector3;
    let toTarget: THREE.Vector3;
    if (idx >= 0) {
      // Visée décalée vers la droite : le poste reste visible à gauche du panneau latéral.
      const x = stationX(idx) + 2.4;
      toTarget = new THREE.Vector3(x, 1.4, 0);
      toPos = new THREE.Vector3(x + 3, 7, 11.5);
    } else {
      // Distance qui fait tenir toute la ligne dans la largeur du cadre, quel que soit le ratio.
      const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
      const dist = Math.max(SCENE_HALF_WIDTH / (Math.tan(halfFov) * aspect), 18) * 1.12;
      toTarget = new THREE.Vector3(SCENE_CENTER_X, 0.5, 0);
      toPos = new THREE.Vector3(SCENE_CENTER_X, dist * 0.55, dist * 0.84);
    }
    anim.current = {
      fromPos: camera.position.clone(),
      toPos,
      fromTarget: controls.target.clone(),
      toTarget,
      t: 0,
    };
  }, [selectedId, resetKey, aspect, camera, controls]);

  useFrame((_, dt) => {
    const a = anim.current;
    if (!a || !controls) return;
    a.t = Math.min(1, a.t + dt / 0.9);
    const k = 1 - Math.pow(1 - a.t, 3); // ease-out
    camera.position.lerpVectors(a.fromPos, a.toPos, k);
    controls.target.lerpVectors(a.fromTarget, a.toTarget, k);
    controls.update();
    if (a.t >= 1) anim.current = null;
  });

  return null;
}

// ------------------------------------------------------------------- décor

function Floor() {
  const width = SCENE_MAX_X - SCENE_MIN_X + 20;
  return (
    <group position-x={SCENE_CENTER_X}>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.01}>
        <planeGeometry args={[width, 40]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>
      <gridHelper args={[width, Math.round(width / 2), "#cbd5e1", "#e2e8f0"]} position-y={0} />
      {/* Allée de circulation peinte au sol */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.005, 4.4]}>
        <planeGeometry args={[width - 12, 0.12]} />
        <meshBasicMaterial color="#facc15" />
      </mesh>
    </group>
  );
}

// ------------------------------------------------------------------ postes

interface StationProps {
  def: StationDef;
  x: number;
  visual: StationVisual;
  alert: StationAlert | null;
  robots: Record<string, string> | null;
  selected: boolean;
  onSelect: (id: string) => void;
  onHoverMachine: (key: string | null) => void;
}

function Station({ def, x, visual, alert, robots, selected, onSelect, onHoverMachine }: StationProps) {
  const [hovered, setHovered] = useState(false);
  const color = VISUAL_COLOR[visual.status];
  const faultRing = useRef<THREE.MeshBasicMaterial>(null);
  const beacon = useRef<THREE.MeshStandardMaterial>(null);
  const isFault = alert?.level === "fault";

  useEffect(() => {
    if (!hovered) return;
    document.body.style.cursor = "pointer";
    return () => {
      document.body.style.cursor = "";
    };
  }, [hovered]);

  // Pulsation discrète du poste en anomalie (anneau au sol + gyrophare).
  useTick((t) => {
    const pulse = 0.5 + 0.5 * Math.sin(t * 4);
    if (faultRing.current) faultRing.current.opacity = isFault ? 0.25 + 0.5 * pulse : 0;
    if (beacon.current) beacon.current.emissiveIntensity = isFault ? 0.4 + 1.4 * pulse : 0.6;
  });

  return (
    <group position={[x, 0, 0]}>
      <group
        onClick={(e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          onSelect(def.id);
        }}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => {
          setHovered(false);
          onHoverMachine(null);
        }}
      >
        <mesh position-y={0.06}>
          <boxGeometry args={[4.8, 0.12, 4]} />
          <meshStandardMaterial color={selected ? "#dbeafe" : hovered ? "#f1f5f9" : "#e2e8f0"} />
        </mesh>
        <StationMachines
          stationId={def.id}
          color={color}
          activity={activityOf(visual.status)}
          robots={robots}
          highlightKey={alert?.machineKey ?? null}
          onHover={onHoverMachine}
        />
        {/* Gyrophare d'état */}
        <mesh position-y={4.55}>
          <cylinderGeometry args={[0.22, 0.22, 0.35, 16]} />
          <meshStandardMaterial ref={beacon} color={color} emissive={color} emissiveIntensity={0.6} />
        </mesh>
        <mesh position-y={4.25}>
          <cylinderGeometry args={[0.05, 0.05, 0.3, 8]} />
          <meshStandardMaterial color="#64748b" />
        </mesh>
      </group>

      <mesh rotation-x={-Math.PI / 2} position-y={0.13}>
        <ringGeometry args={[3.2, 3.5, 48]} />
        <meshBasicMaterial ref={faultRing} color={VISUAL_COLOR.fault} transparent opacity={0} depthWrite={false} />
      </mesh>
      {selected && (
        <mesh rotation-x={-Math.PI / 2} position-y={0.14}>
          <ringGeometry args={[2.9, 3.15, 48]} />
          <meshBasicMaterial color={SELECT} />
        </mesh>
      )}
    </group>
  );
}
