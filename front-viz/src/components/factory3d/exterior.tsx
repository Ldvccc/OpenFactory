"use client";

// Vue extérieure de l'usine (point d'entrée), style cartoon low-poly : facettes visibles (ombrage
// plat), couleurs franches, formes simples. Un seul bâtiment d'assemblage, quais avec camions,
// parking, route éclairée, enseigne et une dizaine d'arbres. Aucun modèle ni texture téléchargés.
// L'enveloppe et le terrain s'estompent quand on entre ; l'intérieur n'est rendu que lorsque le
// bâtiment n'est plus opaque.

import { RefObject, useEffect, useMemo, useRef, useState } from "react";
import { ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { useTick } from "./animation";

/**
 * Palette de la vue extérieure : bleu marine de marque dominant sur le bâtiment, touches turquoise
 * et orange, couleurs vives complémentaires pour le décor. (design/tokens.css n'existe pas dans le
 * dépôt : à remplacer ici quand il sera disponible.)
 */
export const EXTERIOR_PALETTE = {
  navy: "#24386e",
  navyDark: "#1a2850",
  turquoise: "#17b3a3",
  orange: "#ff8a3d",
  red: "#e8503a",
  yellow: "#ffcf3f",
  white: "#ffffff",
  offWhite: "#eef1f6",
  roof: "#dfe5ee",
  glass: "#7fd0f2",
  asphalt: "#59606e",
  sidewalk: "#d5dae3",
  grass: "#7ccb68",
  grassDark: "#5fb557",
  leafA: "#3fa45b",
  leafB: "#63bf55",
  leafC: "#2e8f62",
  trunk: "#8d5a3b",
  dark: "#2b2f3a",
  lamp: "#fff2b8",
};

interface Props {
  exterior: boolean; // true : bâtiment opaque ; false : enveloppe estompée (vue intérieure)
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  interiorRef: RefObject<THREE.Group | null>;
  onEnter: () => void;
}

const H = 9.6; // hauteur des murs (bâtiment long et bas)
const FADE_S = 0.7; // durée du fondu (s)

type Mats = Record<keyof typeof EXTERIOR_PALETTE | "glassPane" | "lampOn" | "hover", THREE.MeshStandardMaterial>;

export function ExteriorSite({ exterior, minX, maxX, minZ, maxZ, interiorRef, onEnter }: Props) {
  const group = useRef<THREE.Group>(null);
  const opacity = useRef(exterior ? 1 : 0);
  const [hovered, setHovered] = useState(false);

  // Matériaux à ombrage plat (facettes low-poly), tous transparents pour s'estomper ensemble.
  const mats = useMemo<Mats>(() => {
    const m = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) =>
      new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, flatShading: true, transparent: true, ...extra });
    const P = EXTERIOR_PALETTE;
    const base = Object.fromEntries(Object.entries(P).map(([k, c]) => [k, m(c)])) as Record<keyof typeof P, THREE.MeshStandardMaterial>;
    return {
      ...base,
      glassPane: m(P.glass, { roughness: 0.2, emissive: "#3aa7d8", emissiveIntensity: 0.15 }),
      lampOn: m(P.lamp, { emissive: "#ffd86b", emissiveIntensity: 0.9 }),
      hover: m("#2d4486"),
    };
  }, []);
  const matsRef = useRef(mats);
  useEffect(() => {
    matsRef.current = mats;
  }, [mats]);
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);

  useEffect(() => {
    if (!hovered) return;
    document.body.style.cursor = "pointer";
    return () => {
      document.body.style.cursor = "";
    };
  }, [hovered]);

  // Fondu de l'enveloppe et du terrain ; l'intérieur n'est rendu que si le bâtiment est transparent.
  useTick((_, dt) => {
    const target = exterior ? 1 : 0;
    const o = opacity.current;
    const next = o < target ? Math.min(target, o + dt / FADE_S) : Math.max(target, o - dt / FADE_S);
    opacity.current = next;
    for (const mat of Object.values(matsRef.current)) Object.assign(mat, { opacity: next, depthWrite: next > 0.98 });
    if (group.current) group.current.visible = next > 0.01;
    if (interiorRef.current) interiorRef.current.visible = next < 0.99;
  });

  const x0 = minX - 2;
  const x1 = maxX + 1;
  const z0 = minZ - 1;
  const z1 = maxZ + 1.2;
  const w = x1 - x0;
  const d = z1 - z0;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const entranceX = cx - w * 0.18;
  const roadZ = z1 + 16;

  const enter = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (exterior) onEnter();
  };

  return (
    <group ref={group}>
      {/* ---------------------------------------------------- terrain */}
      <mesh rotation-x={-Math.PI / 2} position={[cx, -0.08, cz + 12]} material={mats.grass} receiveShadow userData={{ noCast: true }}>
        <planeGeometry args={[w + 120, d + 110]} />
      </mesh>
      {/* Plateforme du site (dalle claire autour du bâtiment) */}
      <mesh rotation-x={-Math.PI / 2} position={[cx, -0.05, cz + 2]} material={mats.sidewalk} receiveShadow userData={{ noCast: true }}>
        <planeGeometry args={[w + 8, d + 10]} />
      </mesh>

      {/* Route d'accès éclairée, bretelle d'entrée, voie poids lourds vers les quais */}
      <Road x={cx + 6} z={roadZ} length={w + 90} width={7} mats={mats} />
      <Road x={entranceX} z={(z1 + roadZ) / 2 + 1} length={roadZ - z1 - 3} width={5} along="z" mats={mats} dashed={false} />
      <mesh rotation-x={-Math.PI / 2} position={[x0 - 12, -0.04, cz]} material={mats.asphalt} userData={{ noCast: true }}>
        <planeGeometry args={[22, d + 6]} />
      </mesh>
      <Road x={x0 - 12} z={(cz + roadZ) / 2 + 3} length={roadZ - cz} width={7} along="z" mats={mats} />
      {lampPositions(cx, w, roadZ).map(([x, z], i) => (
        <StreetLamp key={i} x={x} z={z} mats={mats} />
      ))}

      {/* Parking avec véhicules stylisés */}
      <Parking x={cx + w * 0.22} z={z1 + 7.5} mats={mats} />

      {/* Allée piétonne vers l'accueil, haies basses */}
      <mesh rotation-x={-Math.PI / 2} position={[entranceX + 7, -0.03, z1 + 3.2]} material={mats.offWhite} userData={{ noCast: true }}>
        <planeGeometry args={[16, 1.8]} />
      </mesh>
      {[-1, 1].map((s) =>
        Array.from({ length: 5 }, (_, i) => (
          <Bush key={`${s}-${i}`} x={entranceX + s * 6 + (s > 0 ? i * 2.4 : -i * 2.4)} z={z1 + 0.9} mats={mats} />
        )),
      )}

      {/* ---------------------------------------------------- bâtiment (cliquable) */}
      <group
        // Gestionnaires présents en vue extérieure seulement : three.js lance ses rayons même sur
        // les objets masqués, et l'enveloppe invisible intercepterait les clics sur les postes.
        onClick={exterior ? enter : undefined}
        onPointerOver={
          exterior
            ? (e) => {
                e.stopPropagation();
                setHovered(true);
              }
            : undefined
        }
        onPointerOut={exterior ? () => setHovered(false) : undefined}
      >
        {/* Murs bleu marine, bandeau blanc en tête, soubassement sombre */}
        <Wall x={cx} z={z1} w={w} rot={0} mats={mats} hovered={hovered} />
        <Wall x={cx} z={z0} w={w} rot={0} mats={mats} hovered={hovered} />
        <Wall x={x0} z={cz} w={d} rot={Math.PI / 2} mats={mats} hovered={hovered} />
        <Wall x={x1} z={cz} w={d} rot={Math.PI / 2} mats={mats} hovered={hovered} />

        {/* Grandes baies vitrées régulières en façade (avant et arrière) */}
        <WindowBays x0={x0} x1={x1} z={z1 + 0.22} skipAround={entranceX} mats={mats} />
        <WindowBays x0={x0} x1={x1} z={z0 - 0.22} mats={mats} />

        {/* Toit clair, lanterneaux en prisme */}
        <mesh position={[cx, H + 0.15, cz]} material={mats.roof}>
          <boxGeometry args={[w + 0.4, 0.3, d + 0.4]} />
        </mesh>
        {[-0.28, 0, 0.28].map((f) => (
          <RoofLantern key={f} x={cx + w * 0.04} z={cz + f * d} length={w * 0.72} mats={mats} />
        ))}
        {/* Centrales de traitement d'air (CTA) avec ventilateurs */}
        {[0.12, 0.24, 0.76, 0.88].map((f, i) => (
          <HvacUnit key={f} x={x0 + w * f} z={i % 2 ? z1 - 3 : z0 + 3} mats={mats} />
        ))}

        {/* Accueil vitré, auvent orange, cadre turquoise */}
        <group position={[entranceX, 0, z1 + 1.8]}>
          <mesh position-y={2.2} material={mats.glassPane}>
            <boxGeometry args={[8, 4.4, 3.4]} />
          </mesh>
          {[-4, 4].map((dx) => (
            <mesh key={dx} position={[dx, 2.2, 0]} material={mats.turquoise}>
              <boxGeometry args={[0.35, 4.4, 3.6]} />
            </mesh>
          ))}
          <mesh position={[0, 4.6, 0.6]} material={mats.orange}>
            <boxGeometry args={[9.6, 0.45, 4.8]} />
          </mesh>
          <mesh position={[0, 1.4, 1.75]} material={mats.navyDark}>
            <boxGeometry args={[2.4, 2.8, 0.06]} />
          </mesh>
        </group>

        {/* Quais de chargement sur le pignon de réception : portes sectionnelles, butoirs, auvents */}
        {[-0.28, 0, 0.28].map((f) => (
          <LoadingDock key={f} x={x0 - 0.21} z={cz + f * d} mats={mats} />
        ))}
      </group>

      {/* Camions garés à quai (décor, non liés aux données) */}
      <Truck x={x0 - 1.2} z={cz - 0.28 * d} cab={mats.red} stripe={mats.turquoise} mats={mats} />
      <Truck x={x0 - 1.2} z={cz + 0.28 * d} cab={mats.turquoise} stripe={mats.orange} mats={mats} />

      {/* Enseigne OpenFactory à l'entrée du site */}
      <EntranceSign x={entranceX - 10} z={roadZ - 4.5} mats={mats} />

      {/* Une dizaine d'arbres low-poly en bordure */}
      {TREES(x0, x1, z0, z1, roadZ).map(([x, z, kind], i) => (
        <Tree key={i} x={x} z={z} kind={kind} scale={0.9 + ((i * 37) % 10) / 25} leaf={[mats.leafA, mats.leafB, mats.leafC][i % 3]} mats={mats} />
      ))}
    </group>
  );
}

// ------------------------------------------------------------- éléments

function Wall({ x, z, w, rot, mats, hovered }: { x: number; z: number; w: number; rot: number; mats: Mats; hovered: boolean }) {
  return (
    <group position={[x, 0, z]} rotation-y={rot}>
      <mesh position-y={H / 2} material={hovered ? mats.hover : mats.navy}>
        <boxGeometry args={[w, H, 0.4]} />
      </mesh>
      <mesh position={[0, 0.45, 0]} material={mats.navyDark}>
        <boxGeometry args={[w + 0.04, 0.9, 0.46]} />
      </mesh>
      <mesh position={[0, H - 0.35, 0]} material={mats.white}>
        <boxGeometry args={[w + 0.04, 0.7, 0.46]} />
      </mesh>
    </group>
  );
}

/** Baies vitrées régulières (vitrage bleu clair, montants blancs). */
function WindowBays({ x0, x1, z, skipAround, mats }: { x0: number; x1: number; z: number; skipAround?: number; mats: Mats }) {
  const step = 6;
  const bays: number[] = [];
  for (let x = x0 + 4; x <= x1 - 4; x += step) {
    if (skipAround != null && Math.abs(x - skipAround) < 6) continue;
    bays.push(x);
  }
  return (
    <group>
      {bays.map((x) => (
        <group key={x} position={[x, 5.6, z]}>
          <mesh material={mats.glassPane}>
            <boxGeometry args={[4.2, 3.2, 0.08]} />
          </mesh>
          <mesh material={mats.white}>
            <boxGeometry args={[0.16, 3.3, 0.12]} />
          </mesh>
          <mesh position-y={-1.7} material={mats.white}>
            <boxGeometry args={[4.5, 0.22, 0.2]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Lanterneau en prisme triangulaire (verrière de toiture). */
function RoofLantern({ x, z, length, mats }: { x: number; z: number; length: number; mats: Mats }) {
  return (
    <group position={[x, H + 0.3, z]}>
      <mesh position-y={0.55} rotation={[0, 0, Math.PI / 2]} material={mats.glassPane}>
        <cylinderGeometry args={[1.1, 1.1, length, 3]} />
      </mesh>
      <mesh position-y={0.12} material={mats.white}>
        <boxGeometry args={[length + 0.3, 0.24, 2.1]} />
      </mesh>
    </group>
  );
}

function HvacUnit({ x, z, mats }: { x: number; z: number; mats: Mats }) {
  return (
    <group position={[x, H + 0.3, z]}>
      <mesh position-y={0.7} material={mats.offWhite}>
        <boxGeometry args={[3.4, 1.4, 2.2]} />
      </mesh>
      {[-0.8, 0.8].map((dx) => (
        <group key={dx} position={[dx, 1.42, 0]}>
          <mesh material={mats.dark}>
            <cylinderGeometry args={[0.6, 0.6, 0.06, 8]} />
          </mesh>
          <mesh position-y={0.05} material={mats.turquoise}>
            <cylinderGeometry args={[0.18, 0.18, 0.08, 6]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function LoadingDock({ x, z, mats }: { x: number; z: number; mats: Mats }) {
  return (
    <group position={[x, 0, z]}>
      {/* Porte sectionnelle : panneaux horizontaux */}
      {[0.6, 1.4, 2.2, 3.0].map((y) => (
        <mesh key={y} position={[-0.03, y, 0]} material={mats.offWhite}>
          <boxGeometry args={[0.08, 0.72, 3.2]} />
        </mesh>
      ))}
      <mesh position={[-0.04, 1.8, 0]} material={mats.navyDark}>
        <boxGeometry args={[0.04, 3.6, 3.5]} />
      </mesh>
      {/* Auvent orange */}
      <mesh position={[-0.8, 4.1, 0]} rotation-z={-0.12} material={mats.orange}>
        <boxGeometry args={[1.6, 0.18, 4]} />
      </mesh>
      {/* Plateforme de quai et butoirs jaunes */}
      <mesh position={[-0.55, 0.5, 0]} material={mats.dark}>
        <boxGeometry args={[1.1, 1, 3.8]} />
      </mesh>
      {[-1.5, 1.5].map((dz) => (
        <mesh key={dz} position={[-1.12, 0.75, dz]} material={mats.yellow}>
          <boxGeometry args={[0.14, 0.55, 0.35]} />
        </mesh>
      ))}
    </group>
  );
}

function Road({ x, z, length, width, along = "x", mats, dashed = true }: {
  x: number;
  z: number;
  length: number;
  width: number;
  along?: "x" | "z";
  mats: Mats;
  dashed?: boolean;
}) {
  const dashes = dashed ? Math.floor(length / 4) : 0;
  return (
    <group position={[x, 0, z]} rotation-y={along === "z" ? Math.PI / 2 : 0}>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.035} material={mats.asphalt} userData={{ noCast: true }}>
        <planeGeometry args={[length, width]} />
      </mesh>
      {/* Bordures de trottoir */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, 0.02, s * (width / 2 + 0.25)]} material={mats.sidewalk}>
          <boxGeometry args={[length, 0.12, 0.5]} />
        </mesh>
      ))}
      {Array.from({ length: dashes }, (_, i) => (
        <mesh key={i} rotation-x={-Math.PI / 2} position={[-length / 2 + 2 + i * 4, -0.02, 0]} material={mats.yellow} userData={{ noCast: true }}>
          <planeGeometry args={[2, 0.2]} />
        </mesh>
      ))}
    </group>
  );
}

function lampPositions(cx: number, w: number, roadZ: number): [number, number][] {
  const out: [number, number][] = [];
  for (let x = cx - w / 2 - 4; x <= cx + w / 2 + 14; x += 14) out.push([x, roadZ - 4.6]);
  return out;
}

/** Lampadaire : mât bleu marine, crosse, tête lumineuse chaude. */
function StreetLamp({ x, z, mats }: { x: number; z: number; mats: Mats }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position-y={2.6} material={mats.navyDark}>
        <cylinderGeometry args={[0.1, 0.14, 5.2, 6]} />
      </mesh>
      <mesh position={[0, 5.15, 0.55]} material={mats.navyDark}>
        <boxGeometry args={[0.12, 0.12, 1.2]} />
      </mesh>
      <mesh position={[0, 5.0, 1.1]} material={mats.lampOn}>
        <cylinderGeometry args={[0.18, 0.32, 0.3, 6]} />
      </mesh>
    </group>
  );
}

function Parking({ x, z, mats }: { x: number; z: number; mats: Mats }) {
  const stalls = 12;
  const sw = 2.8;
  // Quelques véhicules garés, places restantes libres (décor, sans lien avec la production).
  const parked: [number, number, keyof Mats][] = [
    [0, -1, "red"],
    [1, 1, "white"],
    [3, -1, "yellow"],
    [4, 1, "turquoise"],
    [7, -1, "white"],
    [9, 1, "orange"],
    [10, -1, "navy"],
  ];
  return (
    <group position={[x, 0, z]}>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.04} material={mats.asphalt} userData={{ noCast: true }}>
        <planeGeometry args={[stalls * sw + 2, 12]} />
      </mesh>
      {[-1, 1].map((row) =>
        Array.from({ length: stalls + 1 }, (_, i) => (
          <mesh key={`${row}-${i}`} rotation-x={-Math.PI / 2} position={[-(stalls * sw) / 2 + i * sw, -0.025, row * 3.2]} material={mats.white} userData={{ noCast: true }}>
            <planeGeometry args={[0.14, 4.8]} />
          </mesh>
        )),
      )}
      {parked.map(([i, row, color]) => (
        <CartoonCar key={i} x={-(stalls * sw) / 2 + sw / 2 + i * sw} z={row * 3.2} body={mats[color]} mats={mats} />
      ))}
    </group>
  );
}

/** Voiture stylisée : caisse, habitacle vitré, roues apparentes. */
function CartoonCar({ x, z, body, mats }: { x: number; z: number; body: THREE.Material; mats: Mats }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position-y={0.55} material={body}>
        <boxGeometry args={[1.8, 0.65, 3.8]} />
      </mesh>
      <mesh position={[0, 1.1, -0.2]} material={body}>
        <boxGeometry args={[1.55, 0.55, 2]} />
      </mesh>
      <mesh position={[0, 1.12, -0.2]} material={mats.glassPane}>
        <boxGeometry args={[1.6, 0.42, 1.85]} />
      </mesh>
      {[-1.25, 1.25].map((dz) =>
        [-0.85, 0.85].map((dx) => (
          <mesh key={`${dx}${dz}`} position={[dx, 0.32, dz]} rotation-z={Math.PI / 2} material={mats.dark}>
            <cylinderGeometry args={[0.32, 0.32, 0.26, 8]} />
          </mesh>
        )),
      )}
    </group>
  );
}

function Truck({ x, z, cab, stripe, mats }: { x: number; z: number; cab: THREE.Material; stripe: THREE.Material; mats: Mats }) {
  // Remorque dos au quai, tracteur vers l'extérieur.
  return (
    <group position={[x, 0, z]}>
      <mesh position={[-6.4, 2.3, 0]} material={mats.white}>
        <boxGeometry args={[12, 3, 2.6]} />
      </mesh>
      {[-1.32, 1.32].map((dz) => (
        <mesh key={dz} position={[-6.4, 1.6, dz]} material={stripe}>
          <boxGeometry args={[11.6, 0.45, 0.04]} />
        </mesh>
      ))}
      <mesh position={[-6.4, 0.6, 0]} material={mats.dark}>
        <boxGeometry args={[11, 0.4, 2.2]} />
      </mesh>
      <mesh position={[-13.7, 1.8, 0]} material={cab}>
        <boxGeometry args={[2.6, 2.8, 2.6]} />
      </mesh>
      <mesh position={[-14.85, 2.4, 0]} material={mats.glassPane}>
        <boxGeometry args={[0.35, 1.1, 2.3]} />
      </mesh>
      {[-2, -9.5, -13.6].map((dx) =>
        [-1.15, 1.15].map((dz) => (
          <mesh key={`${dx}${dz}`} position={[dx, 0.55, dz]} rotation-x={Math.PI / 2} material={mats.dark}>
            <cylinderGeometry args={[0.55, 0.55, 0.4, 8]} />
          </mesh>
        )),
      )}
    </group>
  );
}

type TreeKind = "round" | "cone";

/** Une dizaine d'arbres en bordure, sans masquer la façade vue de face. */
function TREES(x0: number, x1: number, z0: number, z1: number, roadZ: number): [number, number, TreeKind][] {
  return [
    [x0 - 8, z0 - 8, "cone"],
    [x0 + 14, z0 - 9, "round"],
    [x0 + 34, z0 - 8, "cone"],
    [x1 - 30, z0 - 9, "round"],
    [x1 - 8, z0 - 8, "cone"],
    [x1 + 12, z0 + 2, "round"],
    [x1 + 13, z1 + 6, "cone"],
    [x1 + 11, roadZ + 6, "round"],
    [x0 - 24, roadZ + 7, "round"],
    [x0 - 26, z0 + 4, "cone"],
    [x1 - 4, roadZ + 7, "cone"],
  ];
}

function Tree({ x, z, kind, scale, leaf, mats }: { x: number; z: number; kind: TreeKind; scale: number; leaf: THREE.Material; mats: Mats }) {
  return (
    <group position={[x, 0, z]} scale={scale}>
      <mesh position-y={1.1} material={mats.trunk}>
        <cylinderGeometry args={[0.22, 0.32, 2.2, 5]} />
      </mesh>
      {kind === "round" ? (
        <>
          <mesh position-y={3.4} material={leaf}>
            <icosahedronGeometry args={[1.9, 0]} />
          </mesh>
          <mesh position={[0.7, 4.3, 0.3]} material={leaf}>
            <icosahedronGeometry args={[1.1, 0]} />
          </mesh>
        </>
      ) : (
        <>
          <mesh position-y={3.2} material={leaf}>
            <coneGeometry args={[1.9, 2.8, 6]} />
          </mesh>
          <mesh position-y={4.7} material={leaf}>
            <coneGeometry args={[1.35, 2.2, 6]} />
          </mesh>
        </>
      )}
    </group>
  );
}

function Bush({ x, z, mats }: { x: number; z: number; mats: Mats }) {
  return (
    <mesh position={[x, 0.55, z]} material={mats.grassDark}>
      <dodecahedronGeometry args={[0.75, 0]} />
    </mesh>
  );
}

function EntranceSign({ x, z, mats }: { x: number; z: number; mats: Mats }) {
  const texture = useMemo(() => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 192;
    const g = c.getContext("2d");
    if (!g) return null;
    g.fillStyle = EXTERIOR_PALETTE.navy;
    g.fillRect(0, 0, 512, 192);
    g.fillStyle = EXTERIOR_PALETTE.orange;
    g.fillRect(0, 168, 512, 24);
    g.fillStyle = EXTERIOR_PALETTE.turquoise;
    g.fillRect(36, 44, 18, 66);
    g.fillStyle = "#ffffff";
    g.font = "700 64px system-ui, sans-serif";
    g.fillText("OpenFactory", 70, 100);
    g.font = "26px system-ui, sans-serif";
    g.fillStyle = "#d6e0f3";
    g.fillText("Usine d'assemblage automobile", 72, 142);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  // Le panneau suit le fondu des autres matériaux (opacité recopiée à chaque image).
  const faceMat = useRef<THREE.MeshBasicMaterial>(null);
  useTick(() => {
    if (faceMat.current) faceMat.current.opacity = mats.navy.opacity;
  });
  useEffect(() => () => texture?.dispose(), [texture]);
  return (
    <group position={[x, 0, z]} rotation-y={0.3}>
      {/* Totem : socle orange, panneau bleu marine */}
      <mesh position-y={0.4} material={mats.orange}>
        <boxGeometry args={[6.2, 0.8, 1]} />
      </mesh>
      <mesh position-y={2.15} material={mats.navy}>
        <boxGeometry args={[5.8, 2.7, 0.5]} />
      </mesh>
      <mesh position={[0, 2.15, 0.26]} userData={{ noCast: true }}>
        <planeGeometry args={[5.5, 2.06]} />
        <meshBasicMaterial ref={faceMat} map={texture} color={texture ? "#ffffff" : EXTERIOR_PALETTE.navy} transparent toneMapped={false} />
      </mesh>
    </group>
  );
}
