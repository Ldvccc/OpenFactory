"use client";

// Vue 3D de l'intérieur de l'usine (Palier 1) : géométrie simple uniquement (boîtes, cylindres),
// aucun modèle ni texture téléchargés. Étiquettes en DOM superposé (projetées à chaque image) :
// aucune police distante, et pas de racine React secondaire comme avec drei <Html>.

import { useEffect, useRef, useState } from "react";
import { Canvas, ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { STATIONS, StationDef } from "@/lib/stations";
import { LiveTwinState } from "@/lib/twinClient";
import { stationVisual, StationVisual, VISUAL_COLOR } from "@/lib/status";

const SPACING = 7;
const LINE_HALF_WIDTH = ((STATIONS.length - 1) * SPACING) / 2 + 3.5; // demi-largeur à cadrer en vue d'ensemble
const NEUTRAL = "#cbd5e1";
const DARK = "#64748b";
const SELECT = "#2563eb";
const LABEL_HEIGHT = 5.2;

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

export default function Factory3D({ state, selectedId, onSelect, resetKey, onContextLost }: Props) {
  const labelRefs = useRef<(HTMLElement | null)[]>([]);

  return (
    <div className="relative h-full w-full">
      <Canvas
        camera={{ position: [0, 18, 28], fov: 40, near: 0.5, far: 300 }}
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

        <Floor />

        {STATIONS.map((s, i) => (
          <Station
            key={s.id}
            def={s}
            x={stationX(i)}
            visual={stationVisual(s.id, state)}
            state={state}
            selected={selectedId === s.id}
            onSelect={onSelect}
          />
        ))}

        {STATIONS.slice(0, -1).map((s, i) => (
          <Conveyor key={s.id} fromX={stationX(i) + 2.3} toX={stationX(i + 1) - 2.3} />
        ))}

        <OrbitControls
          makeDefault
          enableDamping
          dampingFactor={0.1}
          minDistance={6}
          maxDistance={70}
          maxPolarAngle={Math.PI / 2.15}
        />
        <CameraRig selectedId={selectedId} resetKey={resetKey} />
        <LabelProjector labelRefs={labelRefs} />
      </Canvas>

      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {STATIONS.map((s, i) => {
          const visual = stationVisual(s.id, state);
          const color = VISUAL_COLOR[visual.status];
          const selected = selectedId === s.id;
          return (
            <button
              key={s.id}
              ref={(el) => {
                labelRefs.current[i] = el;
              }}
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
          );
        })}
      </div>
    </div>
  );
}

/** Place chaque étiquette DOM au-dessus de son poste en projetant le point 3D à l'écran. */
function LabelProjector({ labelRefs }: { labelRefs: React.RefObject<(HTMLElement | null)[]> }) {
  const v = useRef(new THREE.Vector3());
  useFrame(({ camera, size }) => {
    STATIONS.forEach((_, i) => {
      const el = labelRefs.current[i];
      if (!el) return;
      v.current.set(stationX(i), LABEL_HEIGHT, 0).project(camera);
      const behind = v.current.z > 1;
      el.style.visibility = behind ? "hidden" : "visible";
      if (behind) return;
      const px = ((v.current.x + 1) / 2) * size.width;
      const py = ((1 - v.current.y) / 2) * size.height;
      el.style.transform = `translate(${px}px, ${py}px) translate(-50%, -100%)`;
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
      const dist = Math.max(LINE_HALF_WIDTH / (Math.tan(halfFov) * aspect), 18) * 1.18;
      toTarget = new THREE.Vector3(0, 0.5, 0);
      toPos = new THREE.Vector3(0, dist * 0.55, dist * 0.84);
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
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.01}>
        <planeGeometry args={[80, 34]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>
      <gridHelper args={[80, 40, "#cbd5e1", "#e2e8f0"]} position-y={0} />
      {/* Allée de circulation peinte au sol */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.005, 4.2]}>
        <planeGeometry args={[(STATIONS.length - 1) * SPACING + 8, 0.12]} />
        <meshBasicMaterial color="#facc15" />
      </mesh>
    </group>
  );
}

function Conveyor({ fromX, toX }: { fromX: number; toX: number }) {
  const len = toX - fromX;
  const mid = (fromX + toX) / 2;
  const rollers = Math.max(2, Math.floor(len / 0.5));
  return (
    <group position={[mid, 0, 0]}>
      <mesh position-y={0.45}>
        <boxGeometry args={[len, 0.12, 1.1]} />
        <meshStandardMaterial color="#475569" />
      </mesh>
      {Array.from({ length: rollers }, (_, i) => (
        <mesh key={i} position={[-len / 2 + (i + 0.5) * (len / rollers), 0.53, 0]} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.06, 0.06, 1.0, 8]} />
          <meshStandardMaterial color="#94a3b8" />
        </mesh>
      ))}
      {/* Pieds */}
      {[-len / 2 + 0.2, len / 2 - 0.2].map((px) => (
        <mesh key={px} position={[px, 0.2, 0]}>
          <boxGeometry args={[0.12, 0.4, 0.9]} />
          <meshStandardMaterial color={DARK} />
        </mesh>
      ))}
      {/* Flèche de sens du flux */}
      <mesh position={[len / 2 - 0.35, 0.6, 0]} rotation={[-Math.PI / 2, 0, -Math.PI / 2]}>
        <coneGeometry args={[0.22, 0.4, 3]} />
        <meshStandardMaterial color="#e2e8f0" />
      </mesh>
    </group>
  );
}

// ------------------------------------------------------------------ postes

interface StationProps {
  def: StationDef;
  x: number;
  visual: StationVisual;
  state: LiveTwinState | null;
  selected: boolean;
  onSelect: (id: string) => void;
}

function Station({ def, x, visual, state, selected, onSelect }: StationProps) {
  const [hovered, setHovered] = useState(false);
  const color = VISUAL_COLOR[visual.status];
  const live = state?.stations[def.id];
  const fill = live?.queue != null && def.bufferMax ? Math.min(1, live.queue / def.bufferMax) : null;

  useEffect(() => {
    if (!hovered) return;
    document.body.style.cursor = "pointer";
    return () => {
      document.body.style.cursor = "";
    };
  }, [hovered]);

  const handlers = {
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      onSelect(def.id);
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      setHovered(true);
    },
    onPointerOut: () => setHovered(false),
  };

  return (
    <group position={[x, 0, 0]}>
      <group {...handlers}>
        {/* Socle du poste */}
        <mesh position-y={0.06}>
          <boxGeometry args={[4.8, 0.12, 4]} />
          <meshStandardMaterial color={selected ? "#dbeafe" : hovered ? "#f1f5f9" : "#e2e8f0"} />
        </mesh>
        <StationBody id={def.id} color={color} robots={state?.robots ?? null} />
        {/* Gyrophare d'état */}
        <mesh position-y={4.35}>
          <cylinderGeometry args={[0.22, 0.22, 0.35, 16]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.6} />
        </mesh>
        <mesh position-y={4.05}>
          <cylinderGeometry args={[0.05, 0.05, 0.3, 8]} />
          <meshStandardMaterial color={DARK} />
        </mesh>
      </group>

      {selected && (
        <mesh rotation-x={-Math.PI / 2} position-y={0.14}>
          <ringGeometry args={[2.9, 3.15, 48]} />
          <meshBasicMaterial color={SELECT} />
        </mesh>
      )}

      {def.bufferMax != null && <BufferGauge fill={fill} />}

    </group>
  );
}

/** Jauge verticale du tampon de sortie (file mesurée / capacité du référentiel). */
function BufferGauge({ fill }: { fill: number | null }) {
  const h = 2;
  const f = fill ?? 0;
  const low = fill != null && fill < 0.2;
  return (
    <group position={[2.7, 0, -1.6]}>
      <mesh position-y={h / 2 + 0.12}>
        <boxGeometry args={[0.34, h, 0.34]} />
        <meshStandardMaterial color="#ffffff" transparent opacity={0.35} />
      </mesh>
      {fill != null && f > 0 && (
        <mesh position-y={0.12 + (h * f) / 2}>
          <boxGeometry args={[0.3, h * f, 0.3]} />
          <meshStandardMaterial color={low ? "#dc2626" : "#3b82f6"} />
        </mesh>
      )}
    </group>
  );
}

/** Silhouette simple propre à chaque poste ; les volumes principaux portent la couleur d'état. */
function StationBody({ id, color, robots }: { id: string; color: string; robots: Record<string, string> | null }) {
  const body = <meshStandardMaterial color={color} roughness={0.55} />;
  const neutral = <meshStandardMaterial color={NEUTRAL} roughness={0.7} />;
  const dark = <meshStandardMaterial color={DARK} roughness={0.7} />;

  switch (id) {
    case "stamp": // presse : 2 montants, sommier, table
      return (
        <group>
          <mesh position={[0, 0.55, 0]}>
            <boxGeometry args={[3, 0.8, 2]} />
            {neutral}
          </mesh>
          {[-1.3, 1.3].map((px) => (
            <mesh key={px} position={[px, 1.9, 0]}>
              <boxGeometry args={[0.6, 3.2, 0.8]} />
              {dark}
            </mesh>
          ))}
          <mesh position={[0, 3.55, 0]}>
            <boxGeometry args={[3.4, 0.9, 1.6]} />
            {body}
          </mesh>
          <mesh position={[0, 2.3, 0]}>
            <boxGeometry args={[2, 0.6, 1.3]} />
            {body}
          </mesh>
        </group>
      );

    case "weld": { // gabarit + 2 robots dont la couleur suit l'état réel R1/R2
      const names = robots ? Object.keys(robots) : ["R1", "R2"];
      return (
        <group>
          <mesh position={[0, 0.6, 0]}>
            <boxGeometry args={[3.2, 0.9, 1.6]} />
            {body}
          </mesh>
          {names.slice(0, 2).map((r, i) => {
            const rs = robots?.[r];
            const rColor = rs == null ? NEUTRAL : rs === "ok" ? VISUAL_COLOR.ok : VISUAL_COLOR.fault;
            const z = i === 0 ? 1.45 : -1.45;
            return (
              <group key={r} position={[0, 0.12, z]}>
                <mesh position-y={0.25}>
                  <cylinderGeometry args={[0.4, 0.45, 0.5, 16]} />
                  {dark}
                </mesh>
                <mesh position={[0, 1.2, 0]} rotation-x={i === 0 ? 0.35 : -0.35}>
                  <boxGeometry args={[0.3, 1.6, 0.3]} />
                  <meshStandardMaterial color={rColor} />
                </mesh>
                <mesh position={[0, 1.95, i === 0 ? -0.55 : 0.55]} rotation-x={Math.PI / 2}>
                  <boxGeometry args={[0.24, 1.1, 0.24]} />
                  <meshStandardMaterial color={rColor} />
                </mesh>
              </group>
            );
          })}
        </group>
      );
    }

    case "paint": // cabine fermée + toit + cheminées
      return (
        <group>
          <mesh position={[0, 1.35, 0]}>
            <boxGeometry args={[4.2, 2.4, 2.6]} />
            {body}
          </mesh>
          <mesh position={[0, 2.7, 0]}>
            <boxGeometry args={[4.4, 0.3, 2.8]} />
            {neutral}
          </mesh>
          {[-1.2, 1.2].map((px) => (
            <mesh key={px} position={[px, 3.3, 0]}>
              <cylinderGeometry args={[0.25, 0.25, 0.9, 12]} />
              {dark}
            </mesh>
          ))}
        </group>
      );

    case "trim": // ligne basse + racks de pièces
      return (
        <group>
          <mesh position={[0, 0.5, 0]}>
            <boxGeometry args={[4.2, 0.75, 1.6]} />
            {body}
          </mesh>
          {[-1.4, 0, 1.4].map((px) => (
            <mesh key={px} position={[px, 0.9, 1.45]}>
              <boxGeometry args={[0.9, 1.5, 0.6]} />
              {neutral}
            </mesh>
          ))}
          <mesh position={[0, 2.2, 0]}>
            <boxGeometry args={[4.2, 0.12, 0.12]} />
            {dark}
          </mesh>
        </group>
      );

    case "marry": // élévateur : 4 colonnes, plateau, groupe motopropulseur
      return (
        <group>
          {[
            [-1.4, -0.9],
            [1.4, -0.9],
            [-1.4, 0.9],
            [1.4, 0.9],
          ].map(([px, pz]) => (
            <mesh key={`${px}${pz}`} position={[px, 1.4, pz]}>
              <cylinderGeometry args={[0.14, 0.14, 2.6, 12]} />
              {dark}
            </mesh>
          ))}
          <mesh position={[0, 2.0, 0]}>
            <boxGeometry args={[3.2, 0.35, 2.2]} />
            {body}
          </mesh>
          <mesh position={[0, 0.65, 0]}>
            <boxGeometry args={[1.4, 1, 1.1]} />
            {body}
          </mesh>
        </group>
      );

    case "qc": // tunnel de contrôle + banc à rouleaux
      return (
        <group>
          {[-1.6, 1.6].map((px) => (
            <mesh key={px} position={[px, 1.45, 0]}>
              <boxGeometry args={[0.4, 2.7, 2.4]} />
              {body}
            </mesh>
          ))}
          <mesh position={[0, 2.95, 0]}>
            <boxGeometry args={[3.6, 0.4, 2.4]} />
            {body}
          </mesh>
          {[-0.6, 0.6].map((px) => (
            <mesh key={px} position={[px, 0.25, 0]} rotation-x={Math.PI / 2}>
              <cylinderGeometry args={[0.18, 0.18, 1.8, 16]} />
              {dark}
            </mesh>
          ))}
        </group>
      );

    default:
      return (
        <mesh position-y={1}>
          <boxGeometry args={[3, 2, 2]} />
          {body}
        </mesh>
      );
  }
}
