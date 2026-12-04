"use client";

// Vue extérieure de l'usine (point d'entrée) : un seul bâtiment d'assemblage, quais de chargement,
// parking, route d'accès, panneau d'entrée et quelques arbres. Géométrie simple, aucun modèle
// téléchargé. L'enveloppe et le terrain s'estompent quand on entre ; l'intérieur n'est rendu que
// lorsque le bâtiment n'est plus opaque.

import { RefObject, useEffect, useMemo, useRef, useState } from "react";
import { ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { useTick } from "./animation";

/** Palette de la vue extérieure (bleu marine, turquoise, orange, gris clair). */
export const EXTERIOR_PALETTE = {
  navy: "#1f2a44",
  turquoise: "#2a9d8f",
  orange: "#e07a2f",
  lightGrey: "#e6e9ee",
  cladding: "#d9dde3",
  roof: "#c7ccd3",
  glass: "#9fb8cc",
  asphalt: "#9aa1aa",
  ground: "#e2e6df",
  foliage: "#8fa597",
  trunk: "#7a6a5a",
  marking: "#f4f6f8",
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

const H = 10.4; // hauteur des murs
const FADE_S = 0.7; // durée du fondu (s)

export function ExteriorSite({ exterior, minX, maxX, minZ, maxZ, interiorRef, onEnter }: Props) {
  const P = EXTERIOR_PALETTE;
  const group = useRef<THREE.Group>(null);
  const opacity = useRef(exterior ? 1 : 0);
  const [hovered, setHovered] = useState(false);

  // Matériaux propres à la vue extérieure, tous transparents pour pouvoir s'estomper ensemble.
  const mats = useMemo(() => {
    const m = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) =>
      new THREE.MeshStandardMaterial({ color, roughness: 0.8, transparent: true, ...extra });
    return {
      cladding: m(P.cladding),
      claddingHover: m("#e3e7ec"),
      navy: m(P.navy, { roughness: 0.6 }),
      turquoise: m(P.turquoise, { roughness: 0.6 }),
      orange: m(P.orange, { roughness: 0.6 }),
      roof: m(P.roof),
      glass: m(P.glass, { roughness: 0.15, metalness: 0.2 }),
      asphalt: m(P.asphalt, { roughness: 0.95 }),
      ground: m(P.ground, { roughness: 1 }),
      foliage: m(P.foliage),
      trunk: m(P.trunk),
      marking: m(P.marking, { roughness: 0.7 }),
      white: m("#f5f6f8", { roughness: 0.5 }),
      dark: m("#3b4250", { roughness: 0.7 }),
      carA: m("#b9c0ca", { roughness: 0.4, metalness: 0.3 }),
      carB: m("#5b6577", { roughness: 0.4, metalness: 0.3 }),
    };
  }, [P]);
  const all = useMemo(() => Object.values(mats), [mats]);
  useEffect(() => () => all.forEach((m) => m.dispose()), [all]);
  // Matériaux modifiés dans la boucle d'animation (opacité) : accès par ref.
  const matsRef = useRef(mats);
  useEffect(() => {
    matsRef.current = mats;
  }, [mats]);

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
    const ms = matsRef.current;
    for (const m of Object.values(ms)) Object.assign(m, { opacity: next, depthWrite: next > 0.98 });
    ms.glass.opacity = next * 0.75;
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

  const enter = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (exterior) onEnter();
  };

  return (
    <group ref={group}>
      {/* ---------------------------------------------------- terrain */}
      <mesh rotation-x={-Math.PI / 2} position={[cx, -0.06, cz + 12]} material={mats.ground} receiveShadow userData={{ noCast: true }}>
        <planeGeometry args={[w + 120, d + 110]} />
      </mesh>

      {/* Route d'accès principale, bretelle vers l'entrée et voie de quai */}
      <Road x={cx + 6} z={z1 + 16} length={w + 90} width={6} mats={mats} />
      <Road x={entranceX} z={(z1 + z1 + 16) / 2} length={16} width={4} along="z" mats={mats} dashed={false} />
      <mesh rotation-x={-Math.PI / 2} position={[x0 - 11, -0.03, cz]} material={mats.asphalt} userData={{ noCast: true }}>
        <planeGeometry args={[20, d + 6]} />
      </mesh>
      <Road x={x0 - 11} z={(cz + z1 + 16) / 2 + 3} length={z1 + 16 - cz} width={6} along="z" mats={mats} />

      {/* Parking visiteurs / salariés */}
      <Parking x={cx + w * 0.22} z={z1 + 7} mats={mats} />

      {/* Cheminement piéton vers l'accueil */}
      <mesh rotation-x={-Math.PI / 2} position={[entranceX + 6, -0.025, z1 + 3]} material={mats.marking} userData={{ noCast: true }}>
        <planeGeometry args={[14, 1.6]} />
      </mesh>

      {/* ---------------------------------------------------- bâtiment (cliquable) */}
      <group
        onClick={enter}
        onPointerOver={(e) => {
          e.stopPropagation();
          if (exterior) setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
      >
        {/* Murs : bardage clair, soubassement et acrotère bleu marine */}
        <Wall x={cx} z={z1} w={w} rot={0} mats={mats} hovered={hovered} />
        <Wall x={cx} z={z0} w={w} rot={0} mats={mats} hovered={hovered} />
        <Wall x={x0} z={cz} w={d} rot={Math.PI / 2} mats={mats} hovered={hovered} />
        <Wall x={x1} z={cz} w={d} rot={Math.PI / 2} mats={mats} hovered={hovered} />
        {/* Bandeau vitré en façade */}
        <mesh position={[cx + w * 0.1, 6.6, z1 + 0.22]} material={mats.glass}>
          <boxGeometry args={[w * 0.62, 1.4, 0.06]} />
        </mesh>

        {/* Toit plat avec acrotère et verrières en bandes */}
        <mesh position={[cx, H + 0.15, cz]} material={mats.roof}>
          <boxGeometry args={[w, 0.3, d]} />
        </mesh>
        {[-0.3, -0.1, 0.1, 0.3].map((f) => (
          <group key={f} position={[cx, H + 0.3, cz + f * d]}>
            <mesh position-y={0.45} rotation-x={-0.35} material={mats.glass}>
              <boxGeometry args={[w * 0.78, 0.06, 1.6]} />
            </mesh>
            <mesh position={[0, 0.45, -0.75]} material={mats.white}>
              <boxGeometry args={[w * 0.78, 0.9, 0.08]} />
            </mesh>
          </group>
        ))}
        {/* Centrales de traitement d'air (sobres) */}
        {[0.3, 0.42].map((f) => (
          <mesh key={f} position={[x0 + w * f, H + 0.9, z0 + 2.2]} material={mats.white}>
            <boxGeometry args={[3.2, 1.3, 2]} />
          </mesh>
        ))}

        {/* Accueil vitré avec auvent bleu marine */}
        <group position={[entranceX, 0, z1 + 1.6]}>
          <mesh position-y={2} material={mats.glass}>
            <boxGeometry args={[7, 4, 3]} />
          </mesh>
          <mesh position={[0, 4.15, 0.4]} material={mats.navy}>
            <boxGeometry args={[8.4, 0.3, 4.2]} />
          </mesh>
          <mesh position={[0, 4.6, 1.95]} material={mats.turquoise}>
            <boxGeometry args={[3.6, 0.5, 0.08]} />
          </mesh>
        </group>

        {/* Quais de chargement côté réception (pignon gauche) */}
        {[-0.28, 0, 0.28].map((f) => (
          <group key={f} position={[x0 - 0.21, 0, cz + f * d]}>
            <mesh position={[-0.02, 2, 0]} material={mats.dark}>
              <boxGeometry args={[0.06, 3.4, 3.2]} />
            </mesh>
            <mesh position={[-0.6, 4.2, 0]} material={mats.navy}>
              <boxGeometry args={[1.2, 0.2, 3.8]} />
            </mesh>
            <mesh position={[-0.45, 0.55, 0]} material={mats.dark}>
              <boxGeometry args={[0.9, 1.1, 3.6]} />
            </mesh>
            {[-1.5, 1.5].map((dz) => (
              <mesh key={dz} position={[-0.95, 0.85, dz]} material={mats.orange}>
                <boxGeometry args={[0.12, 0.5, 0.3]} />
              </mesh>
            ))}
          </group>
        ))}
      </group>

      {/* Camions à quai (hors bâtiment : non cliquables) */}
      <Truck x={x0 - 1.1} z={cz - 0.28 * d} mats={mats} />
      <Truck x={x0 - 1.1} z={cz + 0.28 * d} mats={mats} cabColor="turquoise" />

      {/* Panneau d'entrée OpenFactory */}
      <EntranceSign x={entranceX - 9} z={z1 + 12.5} mats={mats} />

      {/* Végétation de bordure (discrète) */}
      {treePositions(x0, x1, z0, z1).map(([x, z], i) => (
        <Tree key={i} x={x} z={z} scale={0.85 + ((i * 37) % 10) / 30} mats={mats} />
      ))}
    </group>
  );
}

// ------------------------------------------------------------- éléments

type Mats = Record<string, THREE.MeshStandardMaterial>;

function Wall({ x, z, w, rot, mats, hovered }: { x: number; z: number; w: number; rot: number; mats: Mats; hovered: boolean }) {
  return (
    <group position={[x, 0, z]} rotation-y={rot}>
      <mesh position-y={H / 2} material={hovered ? mats.claddingHover : mats.cladding}>
        <boxGeometry args={[w, H, 0.4]} />
      </mesh>
      <mesh position={[0, 0.6, 0]} material={mats.navy}>
        <boxGeometry args={[w + 0.02, 1.2, 0.44]} />
      </mesh>
      <mesh position={[0, H - 0.3, 0]} material={mats.navy}>
        <boxGeometry args={[w + 0.02, 0.6, 0.44]} />
      </mesh>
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
      <mesh rotation-x={-Math.PI / 2} position-y={-0.03} material={mats.asphalt} userData={{ noCast: true }}>
        <planeGeometry args={[length, width]} />
      </mesh>
      {Array.from({ length: dashes }, (_, i) => (
        <mesh key={i} rotation-x={-Math.PI / 2} position={[-length / 2 + 2 + i * 4, -0.02, 0]} material={mats.marking} userData={{ noCast: true }}>
          <planeGeometry args={[1.8, 0.15]} />
        </mesh>
      ))}
    </group>
  );
}

function Parking({ x, z, mats }: { x: number; z: number; mats: Mats }) {
  const stalls = 12;
  const sw = 2.6;
  // Quelques véhicules garés, places restantes libres (rien n'est lié aux données de production).
  const parked = [0, 1, 3, 4, 7, 9, 10];
  return (
    <group position={[x, 0, z]}>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.035} material={mats.asphalt} userData={{ noCast: true }}>
        <planeGeometry args={[stalls * sw + 2, 11]} />
      </mesh>
      {[-1, 1].map((row) =>
        Array.from({ length: stalls + 1 }, (_, i) => (
          <mesh key={`${row}-${i}`} rotation-x={-Math.PI / 2} position={[-(stalls * sw) / 2 + i * sw, -0.02, row * 3]} material={mats.marking} userData={{ noCast: true }}>
            <planeGeometry args={[0.12, 4.6]} />
          </mesh>
        )),
      )}
      {parked.map((i, k) => (
        <ParkedCar key={i} x={-(stalls * sw) / 2 + sw / 2 + i * sw} z={k % 2 ? 3 : -3} mat={k % 3 ? mats.carA : mats.carB} mats={mats} />
      ))}
    </group>
  );
}

function ParkedCar({ x, z, mat, mats }: { x: number; z: number; mat: THREE.Material; mats: Mats }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position-y={0.45} material={mat}>
        <boxGeometry args={[1.7, 0.6, 3.9]} />
      </mesh>
      <mesh position={[0, 0.95, -0.15]} material={mats.glass}>
        <boxGeometry args={[1.5, 0.45, 2]} />
      </mesh>
    </group>
  );
}

function Truck({ x, z, mats, cabColor = "navy" }: { x: number; z: number; mats: Mats; cabColor?: "navy" | "turquoise" }) {
  // Remorque dos au quai, tracteur vers l'extérieur.
  return (
    <group position={[x, 0, z]}>
      <mesh position={[-6.4, 2.2, 0]} material={mats.white}>
        <boxGeometry args={[12, 2.9, 2.6]} />
      </mesh>
      <mesh position={[-6.4, 0.55, 0]} material={mats.dark}>
        <boxGeometry args={[11, 0.4, 2.2]} />
      </mesh>
      <mesh position={[-13.6, 1.7, 0]} material={mats[cabColor]}>
        <boxGeometry args={[2.4, 2.6, 2.5]} />
      </mesh>
      <mesh position={[-14.6, 2.2, 0]} material={mats.glass}>
        <boxGeometry args={[0.4, 1, 2.2]} />
      </mesh>
      {[-2, -9, -13.4].map((dx) =>
        [-1.15, 1.15].map((dz) => (
          <mesh key={`${dx}${dz}`} position={[dx, 0.5, dz]} rotation-x={Math.PI / 2} material={mats.dark}>
            <cylinderGeometry args={[0.5, 0.5, 0.35, 14]} />
          </mesh>
        )),
      )}
    </group>
  );
}

function Tree({ x, z, scale, mats }: { x: number; z: number; scale: number; mats: Mats }) {
  return (
    <group position={[x, 0, z]} scale={scale}>
      <mesh position-y={1.1} material={mats.trunk}>
        <cylinderGeometry args={[0.18, 0.24, 2.2, 8]} />
      </mesh>
      <mesh position-y={3.3} material={mats.foliage}>
        <sphereGeometry args={[1.6, 12, 10]} />
      </mesh>
    </group>
  );
}

/** Rangées d'arbres en bordure de terrain, sans masquer le bâtiment vu de face. */
function treePositions(x0: number, x1: number, z0: number, z1: number): [number, number][] {
  const out: [number, number][] = [];
  for (let x = x0 - 6; x <= x1 + 10; x += 9) out.push([x, z0 - 9]); // fond
  for (let z = z0 - 4; z <= z1 + 24; z += 9) out.push([x1 + 14, z]); // côté droit
  for (let x = x1 - 18; x <= x1 + 8; x += 8) out.push([x, z1 + 24]); // devant, à droite de l'entrée
  return out;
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
    g.fillStyle = EXTERIOR_PALETTE.turquoise;
    g.fillRect(0, 176, 512, 16);
    g.fillStyle = "#ffffff";
    g.font = "600 64px system-ui, sans-serif";
    g.fillText("OpenFactory", 36, 96);
    g.font = "26px system-ui, sans-serif";
    g.fillStyle = "#c9d3e3";
    g.fillText("Usine d'assemblage automobile", 38, 142);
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
    <group position={[x, 0, z]} rotation-y={0.35}>
      <mesh position-y={1.3} material={mats.navy}>
        <boxGeometry args={[5.4, 2.6, 0.4]} />
      </mesh>
      <mesh position={[0, 1.3, 0.21]} userData={{ noCast: true }}>
        <planeGeometry args={[5.2, 1.95]} />
        <meshBasicMaterial
          ref={faceMat}
          map={texture}
          color={texture ? "#ffffff" : EXTERIOR_PALETTE.navy}
          transparent
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}
