"use client";

// Vue 3D de l'intérieur de l'usine. Géométrie procédurale uniquement (aucun modèle téléchargé).
// Trois niveaux : usine → poste → machine. Machines animées selon le statut du jumeau,
// convoyeurs et pièces qui suivent les files de /state, alertes cliquables. Étiquettes en DOM
// superposé, projetées à chaque image et placées par priorité pour ne jamais se chevaucher.

import { useEffect, useRef, useState } from "react";
import { Canvas, ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, PerformanceMonitor } from "@react-three/drei";
import * as THREE from "three";
import { STATIONS, StationDef } from "@/lib/stations";
import { incidentStationId, LiveTwinState } from "@/lib/twinClient";
import { INCIDENT_LABEL, stationVisual, StationVisual, VISUAL_COLOR } from "@/lib/status";
import { activityOf, conveyorFlows } from "@/lib/flow";
import {
  alarmedMachine,
  MACHINE_STATUS_COLOR,
  MACHINE_STATUS_LABEL,
  machineLabel,
  machinesOf,
  machineSpec,
  machineStatus,
  MachineStatus,
} from "@/lib/machines";
import { AnimationLoop, useTick } from "./animation";
import { StationMachines } from "./machines";
import { beltSlots, CONVEYOR_STAGE, Conveyor, ExitLane, STAGE_LABEL, visibleCapacity } from "./flow";
import { BACK_WALL_Z, FactoryEnvironment, FRONT_COLS_Z, StationDecor } from "./environment";
import { ExteriorSite } from "./exterior";

const SPACING = 12;
const HALF = 3.9; // demi-longueur occupée par un poste le long de la ligne
const EXIT_LENGTH = 7;
const SCENE_MIN_X = stationX(0) - HALF - 6; // zone de réception des bobines
const SCENE_MAX_X = stationX(STATIONS.length - 1) + HALF + EXIT_LENGTH;
const SCENE_CENTER_X = (SCENE_MIN_X + SCENE_MAX_X) / 2;
const SCENE_HALF_WIDTH = (SCENE_MAX_X - SCENE_MIN_X) / 2 + 1;
const LABEL_HEIGHT = 5.6;
const LABEL_STAGGER = 1.7; // une étiquette de poste sur deux plus haute : pas de chevauchement en vue d'ensemble
const STATION_NEAR = 22; // en deçà, les noms des machines du poste s'affichent

export function stationX(index: number) {
  return (index - (STATIONS.length - 1) / 2) * SPACING;
}

interface Props {
  state: LiveTwinState | null;
  selectedId: string | null;
  selectedMachine: string | null;
  onSelect: (id: string) => void;
  onSelectMachine: (stationId: string, machineId: string) => void;
  resetKey: number; // incrémenté pour forcer le retour à la vue d'ensemble
  onContextLost: () => void;
  scene: "exterior" | "interior"; // vue extérieure (entrée de l'app) ou intérieur de l'usine
  onEnter: () => void; // clic sur le bâtiment en vue extérieure
}

interface StationAlert {
  level: "fault" | "intervention";
  text: string;
}

/** Alerte d'un poste, uniquement à partir des incidents et statuts renvoyés par le jumeau. */
function stationAlert(stationId: string, state: LiveTwinState | null, visual: StationVisual): StationAlert | null {
  if (!state) return null;
  const inc = [...state.incidents].reverse().find((i) => i.status !== "resolved" && incidentStationId(i) === stationId);
  if (inc) {
    const title = typeof inc.details?.title === "string" ? inc.details.title : null;
    const what = title ?? INCIDENT_LABEL[inc.type] ?? inc.type;
    return inc.status === "open" ? { level: "fault", text: what } : { level: "intervention", text: `Intervention : ${what}` };
  }
  if (visual.status === "fault") return { level: "fault", text: visual.label };
  return null;
}

const ANDON_FROM_VISUAL: Record<string, string> = { ok: "green", warning: "orange", fault: "red", stopped: "gray" };

type AnchorKind = "alert" | "selected" | "station" | "machine" | "badge";
const PRIORITY: Record<AnchorKind, number> = { alert: 0, selected: 1, station: 2, machine: 3, badge: 4 };

interface Anchor {
  el: HTMLElement;
  pos: THREE.Vector3;
  kind: AnchorKind;
  focus: THREE.Vector3; // point servant à décider si la caméra est « proche »
}

export default function Factory3D({
  state,
  selectedId,
  selectedMachine,
  onSelect,
  onSelectMachine,
  resetKey,
  onContextLost,
  scene,
  onEnter,
}: Props) {
  const anchors = useRef(new Map<string, Anchor>());
  const interiorRef = useRef<THREE.Group>(null);
  const exterior = scene === "exterior";
  const [hovered, setHovered] = useState<string | null>(null);
  // Qualité adaptative : sur une machine qui peine, ombres coupées et résolution réduite.
  const [lowQuality, setLowQuality] = useState(false);

  const visuals = STATIONS.map((s) => stationVisual(s.id, state));
  const alerts = STATIONS.map((s, i) => stationAlert(s.id, state, visuals[i]));
  const flows = conveyorFlows(state);

  const decor: StationDecor[] = STATIONS.map((s, i) => {
    const live = state?.stations[s.id];
    return {
      id: s.id,
      name: `${s.order}. ${s.name}`,
      x: stationX(i),
      andon: live?.andon ?? ANDON_FROM_VISUAL[visuals[i].status],
      line1: live ? `${Math.round(live.throughputVph)} / ${Math.round(live.capacityVph ?? s.capacityVph)} veh/h` : "—",
      line2: `${visuals[i].label}${live?.healthPct != null ? ` · health ${Math.round(live.healthPct)} %` : ""}`,
    };
  });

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
        // "percentage" = PCFShadowMap: three r187 dropped PCFSoftShadowMap (what `shadows` alone asks for).
        shadows={lowQuality ? false : "percentage"}
        camera={{ position: [SCENE_CENTER_X, 30, 50], fov: 38, near: 0.5, far: 500 }}
        dpr={lowQuality ? 1 : [1, 1.5]}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener("webglcontextlost", (e) => {
            e.preventDefault();
            onContextLost();
          });
        }}
      >
        <PerformanceMonitor onDecline={() => setLowQuality(true)} flipflops={1} />
        <color attach="background" args={["#e8ecf1"]} />
        {/* Brouillard repoussé en vue extérieure (caméra plus lointaine). */}
        <fog key={scene} attach="fog" args={exterior ? ["#e8ecf1", 220, 420] : ["#e8ecf1", 90, 190]} />
        <hemisphereLight args={["#ffffff", "#aab3bf", 0.95]} />
        <directionalLight
          position={[SCENE_CENTER_X - 20, 40, 25]}
          intensity={1.5}
          castShadow={!lowQuality}
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.0004}
          shadow-camera-left={-SCENE_HALF_WIDTH - 6}
          shadow-camera-right={SCENE_HALF_WIDTH + 6}
          shadow-camera-top={22}
          shadow-camera-bottom={-22}
          shadow-camera-near={1}
          shadow-camera-far={120}
        >
          <object3D attach="target" position={[SCENE_CENTER_X, 0, 0]} />
        </directionalLight>
        <directionalLight position={[SCENE_CENTER_X + 30, 18, -20]} intensity={0.35} />

        <AnimationLoop>
          <ExteriorSite
            exterior={exterior}
            minX={SCENE_MIN_X}
            maxX={SCENE_MAX_X}
            minZ={BACK_WALL_Z}
            maxZ={FRONT_COLS_Z}
            interiorRef={interiorRef}
            onEnter={onEnter}
          />
          <group ref={interiorRef}>
            <FactoryEnvironment stations={decor} minX={SCENE_MIN_X} maxX={SCENE_MAX_X} stationHalf={HALF} />

            {STATIONS.map((s, i) => (
              <Station
                key={s.id}
                def={s}
                x={stationX(i)}
                visual={visuals[i]}
                andon={decor[i].andon}
                state={state}
                alert={alerts[i]}
                selected={selectedId === s.id}
                selectedMachine={selectedId === s.id ? selectedMachine : null}
                onSelect={onSelect}
                onSelectMachine={onSelectMachine}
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

            <ExitLane fromX={stationX(STATIONS.length - 1) + HALF} length={EXIT_LENGTH} carsOk={state?.kpis.carsOk ?? null} />
          </group>
        </AnimationLoop>

        <ShadowSetup />
        <OrbitControls
          makeDefault
          enableDamping
          dampingFactor={0.1}
        />
        <CameraRig selectedId={selectedId} selectedMachine={selectedMachine} resetKey={resetKey} scene={scene} />
        <LabelProjector anchors={anchors} />
      </Canvas>

      {/* ------------------------------------------------ étiquettes DOM */}
      <div className={`pointer-events-none absolute inset-0 overflow-hidden ${exterior ? "hidden" : ""}`}>
        {STATIONS.map((s, i) => {
          const x = stationX(i);
          const visual = visuals[i];
          const color = VISUAL_COLOR[visual.status];
          const selected = selectedId === s.id;
          const alert = alerts[i];
          return (
            <div key={s.id}>
              <button
                ref={anchor(`st-${s.id}`, "station", [x, LABEL_HEIGHT + (i % 2) * LABEL_STAGGER, 0], [x, 1, 0])}
                type="button"
                onClick={() => onSelect(s.id)}
                style={{ visibility: "hidden" }}
                className={`pointer-events-auto absolute left-0 top-0 whitespace-nowrap border bg-white/95 px-2 py-1 text-left shadow-sm transition-colors ${
                  selected ? "border-[#1c1de6] ring-2 ring-[#1c1de6]/25" : "border-slate-200 hover:border-slate-400"
                }`}
              >
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-900">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
                  {s.order}. {s.name}
                  {s.isBottleneck && <span className="font-mono text-[9px] font-bold uppercase text-amber-700">Bottleneck</span>}
                </div>
                <div className="text-[10px] text-slate-500">
                  <span style={{ color }} className="font-semibold">
                    {visual.label}
                  </span>{" "}
                  · {s.capacityVph} veh/h nominal
                </div>
              </button>

              {alert && !selected && (
                <button
                  ref={anchor(`al-${s.id}`, "alert", [x, LABEL_HEIGHT + (i % 2) * LABEL_STAGGER, 0], [x, 1, 0])}
                  type="button"
                  onClick={() => onSelect(s.id)}
                  style={{ visibility: "hidden" }}
                  title="Zoom on the station and open its card"
                  className={`pointer-events-auto absolute left-0 top-0 z-20 flex max-w-[260px] items-center gap-1.5 whitespace-nowrap px-2.5 py-1 text-[11px] font-semibold text-white shadow-lg ${
                    alert.level === "fault" ? "bg-red-600 hover:bg-red-700" : "bg-slate-600 hover:bg-slate-700"
                  }`}
                >
                  <span className="relative flex h-2 w-2 shrink-0">
                    {alert.level === "fault" && (
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
                    )}
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
                  </span>
                  <span className="truncate">{alert.text}</span>
                </button>
              )}

              {machinesOf(s.id).map((m) => {
                const key = `${s.id}.${m.id}`;
                const status: MachineStatus = machineStatus(state, s.id, m.id);
                const isSelected = selected && selectedMachine === m.id;
                const isHovered = hovered === key;
                return (
                  <button
                    key={key}
                    ref={anchor(`m-${key}`, isSelected ? "selected" : "machine", [x + m.pos[0], m.pos[1], m.pos[2]], [x, 1, 0])}
                    type="button"
                    data-force={isHovered || isSelected ? "1" : "0"}
                    onClick={() => onSelectMachine(s.id, m.id)}
                    style={{ visibility: "hidden" }}
                    className={`pointer-events-auto absolute left-0 top-0 flex items-center gap-1 whitespace-nowrap border px-1.5 py-0.5 text-[10px] shadow-sm ${
                      isSelected
                        ? "z-10 border-[#1c1de6] bg-[#1c1de6] text-white"
                        : isHovered
                          ? "z-10 border-slate-400 bg-white text-slate-900"
                          : "border-slate-200 bg-white/85 text-slate-600"
                    }`}
                  >
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: MACHINE_STATUS_COLOR[status] }} />
                    {machineLabel(state, m)}
                    {(isHovered || isSelected) && (
                      <span className={isSelected ? "text-white/80" : "text-slate-400"}>· {MACHINE_STATUS_LABEL[status]}</span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}

        {flows.map((f) => {
          const from = stationX(f.index) + HALF;
          const to = stationX(f.index + 1) - HALF;
          const len = to - from;
          const mid = (from + to) / 2;
          const overflow = f.count != null ? f.count - visibleCapacity(len) : 0;
          return (
            <div
              key={f.index}
              ref={anchor(`cv-${f.index}`, "badge", [mid, 1.6, -1.65], [mid, 0.5, 0])}
              data-force={overflow > 0 ? "1" : "0"}
              style={{ visibility: "hidden" }}
              className="absolute left-0 top-0 whitespace-nowrap border border-slate-200 bg-white/90 px-1.5 py-0.5 text-[10px] text-slate-600 shadow-sm"
            >
              {f.count == null ? (
                "Queue N/A"
              ) : (
                <>
                  {STAGE_LABEL[CONVEYOR_STAGE[f.index]]} : <b className="text-slate-900">{f.count}</b>
                  {f.max ? ` / ${f.max}` : ""}
                  {overflow > 0 && <span className="font-semibold text-amber-700"> (+{overflow} not drawn)</span>}
                </>
              )}
            </div>
          );
        })}
      </div>

      <p className={`pointer-events-none absolute bottom-3 right-3 hidden max-w-[300px] border border-slate-200 bg-white/90 px-2.5 py-1.5 text-[10px] leading-snug text-slate-600 shadow-sm ${exterior ? "" : "md:block"}`}>
        <b className="text-slate-800">Flow display</b>: the number of parts follows the <code>/state</code> queues (max{" "}
        {visibleCapacity(SPACING - 2 * HALF)} drawn, {beltSlots(SPACING - 2 * HALF)} on the belt); this is not an individual
        vehicle tracking.
        {state?.source !== "live" && <span className="text-amber-700"> Twin unreachable: last values received.</span>}
      </p>
    </div>
  );
}

// ------------------------------------------------------------ étiquettes

/**
 * Place chaque élément DOM au-dessus de son point 3D, puis masque ceux qui chevauchent un élément
 * plus prioritaire (alerte > machine sélectionnée > poste > machine > file).
 */
function LabelProjector({ anchors }: { anchors: React.RefObject<Map<string, Anchor>> }) {
  const v = useRef(new THREE.Vector3());
  useFrame(({ camera, size }) => {
    const placed: { x: number; y: number; w: number; h: number }[] = [];
    const list = [...anchors.current.values()].sort((a, b) => PRIORITY[a.kind] - PRIORITY[b.kind]);
    for (const a of list) {
      const near = camera.position.distanceTo(a.focus) < STATION_NEAR;
      const forced = a.el.dataset.force === "1";
      const wanted =
        a.kind === "alert" || a.kind === "selected" || a.kind === "station" || forced || (near && (a.kind === "machine" || a.kind === "badge"));
      v.current.copy(a.pos).project(camera);
      const onScreen = v.current.z < 1 && Math.abs(v.current.x) < 1.15 && Math.abs(v.current.y) < 1.15;
      if (!wanted || !onScreen) {
        a.el.style.visibility = "hidden";
        continue;
      }
      const px = ((v.current.x + 1) / 2) * size.width;
      const py = ((1 - v.current.y) / 2) * size.height - (a.kind === "alert" ? 46 : 0);
      const w = a.el.offsetWidth;
      const h = a.el.offsetHeight;
      const hits = (r0: { x: number; y: number; w: number; h: number }) =>
        placed.some((r) => r0.x < r.x + r.w && r0.x + r0.w > r.x && r0.y < r.y + r.h && r0.y + r0.h > r.y);
      // En cas de conflit : on essaie au-dessus, puis en dessous, avant de masquer l'étiquette.
      let rect = { x: px - w / 2, y: py - h, w, h };
      if (hits(rect) && a.kind !== "alert" && a.kind !== "selected") {
        const moved = [-(h + 4), h + 4].map((dy) => ({ ...rect, y: rect.y + dy })).find((r) => !hits(r));
        if (moved) rect = moved;
        else if (!forced) {
          a.el.style.visibility = "hidden";
          continue;
        }
      }
      placed.push(rect);
      a.el.style.visibility = "visible";
      a.el.style.transform = `translate(${rect.x}px, ${rect.y}px)`;
    }
  });
  return null;
}

/** Ombres : chaque maillage projette et reçoit, sauf ceux marqués `noCast` (sols, marquages). */
function ShadowSetup() {
  const scene = useThree((s) => s.scene);
  const frames = useRef(0);
  useFrame(() => {
    // Revue périodique : les pièces en circulation apparaissent et disparaissent.
    if (frames.current++ % 90 !== 0) return;
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = !mesh.userData.noCast;
      mesh.receiveShadow = true;
    });
  });
  return null;
}

// ------------------------------------------------------------------ caméra

type ControlsLike = {
  target: THREE.Vector3;
  update: () => void;
  minDistance: number;
  maxDistance: number;
  maxPolarAngle: number;
  enablePan: boolean;
};

type Limits = { min: number; max: number; polar: number; pan: boolean };
const INTERIOR_LIMITS: Limits = { min: 4, max: 130, polar: Math.PI / 2.15, pan: true };

function CameraRig({
  selectedId,
  selectedMachine,
  resetKey,
  scene,
}: {
  selectedId: string | null;
  selectedMachine: string | null;
  resetKey: number;
  scene: "exterior" | "interior";
}) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const controls = useThree((s) => s.controls) as unknown as ControlsLike | null;
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const anim = useRef<{
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
    t: number;
    duration: number;
    limits: Limits;
  } | null>(null);
  const lastScene = useRef(scene);
  // Les contrôles sont modifiés dans la boucle de rendu via une ref (bornes de distance, d'angle).
  const ctl = useRef<ControlsLike | null>(null);
  useEffect(() => {
    ctl.current = controls;
  }, [controls]);

  useEffect(() => {
    if (!controls) return;
    const sceneChanged = lastScene.current !== scene;
    lastScene.current = scene;
    if (scene === "exterior") {
      // Vue isométrique du site : tout le bâtiment, les quais et le parking dans le cadre.
      const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
      const fit = (SCENE_HALF_WIDTH + 16) / (Math.tan(halfFov) * Math.max(aspect, 0.6));
      const dist = Math.max(fit, 80) * 1.08;
      const target = new THREE.Vector3(SCENE_CENTER_X, 3, 6);
      const dir = new THREE.Vector3(0.42, 0.62, 0.66).normalize();
      anim.current = {
        fromPos: camera.position.clone(),
        toPos: target.clone().addScaledVector(dir, dist),
        fromTarget: controls.target.clone(),
        toTarget: target,
        t: 0,
        duration: sceneChanged ? 0.9 : 1.1,
        limits: { min: dist * 0.65, max: dist * 1.35, polar: 1.2, pan: false },
      };
      return;
    }
    const idx = STATIONS.findIndex((s) => s.id === selectedId);
    const spec = idx >= 0 && selectedMachine ? machineSpec(STATIONS[idx].id, selectedMachine) : undefined;
    let toPos: THREE.Vector3;
    let toTarget: THREE.Vector3;
    if (idx >= 0 && spec) {
      // Vue machine : cadrage serré, décalé à droite pour laisser la fiche visible.
      const x = stationX(idx) + spec.pos[0] + 1.4;
      toTarget = new THREE.Vector3(x, Math.min(spec.pos[1], 2.2) * 0.6, spec.pos[2]);
      toPos = new THREE.Vector3(x + 2.6, 4.2, spec.pos[2] + 6.2);
    } else if (idx >= 0) {
      const x = stationX(idx) + 3;
      toTarget = new THREE.Vector3(x, 1.4, 0);
      toPos = new THREE.Vector3(x + 3.5, 9.5, 15);
    } else {
      // Distance qui fait tenir toute la ligne dans la largeur du cadre, quel que soit le ratio.
      const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
      const dist = Math.max(SCENE_HALF_WIDTH / (Math.tan(halfFov) * aspect), 22) * 1.05;
      // Vue plongeante : la profondeur de l'usine (allées, racks, voie AGV) remplit mieux le cadre.
      toTarget = new THREE.Vector3(SCENE_CENTER_X, 0.5, 1.5);
      toPos = new THREE.Vector3(SCENE_CENTER_X, dist * 0.78, dist * 0.62 + 1.5);
    }
    anim.current = {
      fromPos: camera.position.clone(),
      toPos,
      fromTarget: controls.target.clone(),
      toTarget,
      t: 0,
      duration: sceneChanged ? 0.9 : 1.1,
      limits: INTERIOR_LIMITS,
    };
  }, [selectedId, selectedMachine, resetKey, aspect, camera, controls, scene]);

  useFrame((_, dt) => {
    const a = anim.current;
    const c = ctl.current;
    if (!a || !c) return;
    if (a.t === 0) relax(c);
    a.t = Math.min(1, a.t + dt / a.duration);
    const k = a.t < 0.5 ? 4 * a.t * a.t * a.t : 1 - Math.pow(-2 * a.t + 2, 3) / 2; // ease-in-out
    camera.position.lerpVectors(a.fromPos, a.toPos, k);
    c.target.lerpVectors(a.fromTarget, a.toTarget, k);
    c.update();
    if (a.t >= 1) {
      // Limites de la scène d'arrivée appliquées une fois la caméra posée (pas de saut en route).
      Object.assign(c, { minDistance: a.limits.min, maxDistance: a.limits.max, maxPolarAngle: a.limits.polar, enablePan: a.limits.pan });
      anim.current = null;
    }
  });

  return null;
}

/** Limites relâchées pendant une transition, pour que les bornes ne fassent pas sauter la caméra. */
function relax(controls: ControlsLike) {
  Object.assign(controls, { minDistance: 1, maxDistance: 500, maxPolarAngle: Math.PI / 2.05 });
}

// ------------------------------------------------------------------ postes

interface StationProps {
  def: StationDef;
  x: number;
  visual: StationVisual;
  andon: string;
  state: LiveTwinState | null;
  alert: StationAlert | null;
  selected: boolean;
  selectedMachine: string | null;
  onSelect: (id: string) => void;
  onSelectMachine: (stationId: string, machineId: string) => void;
  onHoverMachine: (key: string | null) => void;
}

function Station({ def, x, visual, andon, state, alert, selected, selectedMachine, onSelect, onSelectMachine, onHoverMachine }: StationProps) {
  const [hovered, setHovered] = useState(false);
  const faultRing = useRef<THREE.MeshBasicMaterial>(null);
  const isFault = alert?.level === "fault";
  const statuses = Object.fromEntries(machinesOf(def.id).map((m) => [m.id, machineStatus(state, def.id, m.id)]));

  useEffect(() => {
    if (!hovered) return;
    document.body.style.cursor = "pointer";
    return () => {
      document.body.style.cursor = "";
    };
  }, [hovered]);

  // Pulsation discrète du poste en anomalie (anneau au sol).
  useTick((t) => {
    if (faultRing.current) faultRing.current.opacity = isFault ? 0.2 + 0.35 * (0.5 + 0.5 * Math.sin(t * 4)) : 0;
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
        {/* Dalle du poste (légèrement surélevée) */}
        <mesh position-y={0.03} userData={{ noCast: true }}>
          <boxGeometry args={[HALF * 2, 0.06, 7]} />
          <meshStandardMaterial color={selected ? "#e4e6fb" : hovered ? "#e2e6eb" : "#d7dbe1"} roughness={0.85} />
        </mesh>
        <StationMachines
          stationId={def.id}
          activity={activityOf(visual.status)}
          andon={andon}
          statuses={statuses}
          alarmed={alarmedMachine(state, def.id)}
          selected={selectedMachine}
          onSelect={(m) => onSelectMachine(def.id, m)}
          onHover={onHoverMachine}
        />
      </group>

      <mesh rotation-x={-Math.PI / 2} position-y={0.07} userData={{ noCast: true }}>
        <ringGeometry args={[4.6, 4.85, 64]} />
        <meshBasicMaterial ref={faultRing} color={VISUAL_COLOR.fault} transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}
