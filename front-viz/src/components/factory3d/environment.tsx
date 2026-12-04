"use client";

// Décor de l'usine (style cartoon low-poly) : sol béton, zones de travail, marquages de sécurité,
// allée piétonne, voie AGV, structure, passerelle, tuyauteries, éclairage, racks et palettes,
// armoires, chemins de câbles, écrans de supervision et opérateurs statiques.
// Géométrie procédurale, matériaux partagés : aucun modèle ni texture téléchargés, aucune animation.

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { COLORS, concreteTexture, hazardMaterial, MAT } from "./materials";
import { StaticMerge } from "./StaticMerge";

export interface StationDecor {
  id: string;
  name: string;
  x: number;
  andon: string; // couleur de la colonne lumineuse (jumeau) ou statut visuel
  line1: string; // texte de l'écran de supervision
  line2: string;
}

interface Props {
  stations: StationDecor[];
  minX: number;
  maxX: number;
  stationHalf: number; // demi-longueur d'un poste le long de la ligne
}

const ZONE_DEPTH = 3.6; // demi-profondeur d'une zone de poste
const FRONT_AISLE_Z = 5;
const AGV_LANE_Z = 7;
export const BACK_WALL_Z = -9;
export const FRONT_COLS_Z = 9.4; // limite avant du bâtiment (sol, murs latéraux)
const ROOF_Y = 9;

export function FactoryEnvironment({ stations, minX, maxX, stationHalf }: Props) {
  const width = maxX - minX;
  const cx = (minX + maxX) / 2;
  const columnXs = useMemo(() => {
    const xs: number[] = [];
    for (let x = minX - 2; x <= maxX + 2; x += 12) xs.push(x);
    return xs;
  }, [minX, maxX]);

  return (
    <group>
      {/* Tout le décor fixe est fusionné en quelques maillages (performance) ; seuls les écrans,
          qui affichent l'état des postes, restent des objets indépendants. */}
      <StaticMerge>
        <Floor cx={cx} width={width + 16} />

        {/* Zones de poste : contour jaune + bandes de sécurité côté allée */}
        {stations.map((s) => (
          <group key={s.id} position-x={s.x}>
            <ZoneOutline halfX={stationHalf + 0.2} halfZ={ZONE_DEPTH} />
            <HazardStrip x={0} z={ZONE_DEPTH + 0.25} length={stationHalf * 2} />
          </group>
        ))}

        {/* Allée piétonne (peinte en vert) et voie AGV le long de la façade */}
        <mesh rotation-x={-Math.PI / 2} position={[cx, 0.002, FRONT_AISLE_Z]} material={MAT.walkway} userData={{ noCast: true }}>
          <planeGeometry args={[width + 8, 1.1]} />
        </mesh>
        <AisleLines cx={cx} width={width + 8} />
        <AgvLane cx={cx} width={width + 8} />

        {/* Allée de service arrière */}
        <FloorLine x={cx} z={-ZONE_DEPTH - 1.6} length={width + 8} />

        <BackWall cx={cx} width={width + 16} />
        <SideWall x={minX - 7} />

        {/* Structure côté mur uniquement : la façade reste ouverte pour garder la ligne lisible. */}
        {columnXs.map((x) => (
          <Column key={x} x={x} z={BACK_WALL_Z + 0.6} />
        ))}
        <RoofBeams cx={cx} width={width + 16} columnXs={columnXs} />

        {stations.map((s) => (
          <group key={s.id}>
            <HighBayLamp x={s.x - 3} z={0} />
            <HighBayLamp x={s.x + 3} z={0} />
          </group>
        ))}

        <CableTray cx={cx} width={width} stations={stations} />
        <WallPipes cx={cx} width={width + 14} />
        <Catwalk cx={cx} width={width + 4} columnXs={columnXs} />
        {stations.slice(0, -1).map((s, i) => (
          <PalletZone key={s.id} x={(s.x + stations[i + 1].x) / 2} variant={i} />
        ))}
        <Workers stations={stations} stationHalf={stationHalf} />
        <BackRacks stations={stations} />
        <InboundLogistics x={minX - 3.5} />
        <CabinetRow cx={cx} />
      </StaticMerge>

      {stations.map((s) => (
        <SupervisionScreen key={s.id} x={s.x - 1.6} z={-ZONE_DEPTH + 0.2} decor={s} />
      ))}
    </group>
  );
}

// ---------------------------------------------------------------- sol

function Floor({ cx, width }: { cx: number; width: number }) {
  const depth = 24;
  const tex = useMemo(() => {
    const t = concreteTexture();
    if (!t) return null;
    const c = t.clone();
    c.repeat.set(width / 4, depth / 4); // dalles de 4 m
    c.needsUpdate = true;
    return c;
  }, [width]);
  return (
    <mesh rotation-x={-Math.PI / 2} position={[cx, -0.01, (BACK_WALL_Z + FRONT_COLS_Z + 2) / 2]} receiveShadow userData={{ noCast: true }}>
      <planeGeometry args={[width, depth]} />
      <meshStandardMaterial map={tex} color={tex ? "#ffffff" : "#cfd3d8"} roughness={0.92} />
    </mesh>
  );
}

/** Ligne peinte au sol (bande fine). */
function FloorLine({ x, z, length, color = COLORS.safetyYellow, w = 0.1, along = "x" }: {
  x: number;
  z: number;
  length: number;
  color?: string;
  w?: number;
  along?: "x" | "z";
}) {
  return (
    <mesh rotation-x={-Math.PI / 2} position={[x, 0.004, z]} userData={{ noCast: true }}>
      <planeGeometry args={along === "x" ? [length, w] : [w, length]} />
      <meshStandardMaterial color={color} roughness={0.7} />
    </mesh>
  );
}

function ZoneOutline({ halfX, halfZ }: { halfX: number; halfZ: number }) {
  return (
    <group>
      <FloorLine x={0} z={-halfZ} length={halfX * 2} />
      <FloorLine x={0} z={halfZ} length={halfX * 2} />
      <FloorLine x={-halfX} z={0} length={halfZ * 2} along="z" />
      <FloorLine x={halfX} z={0} length={halfZ * 2} along="z" />
    </group>
  );
}

function HazardStrip({ x, z, length }: { x: number; z: number; length: number }) {
  return (
    <mesh rotation-x={-Math.PI / 2} position={[x, 0.006, z]} material={hazardMaterial(length)} userData={{ noCast: true }}>
      <planeGeometry args={[length, 0.3]} />
    </mesh>
  );
}

function AisleLines({ cx, width }: { cx: number; width: number }) {
  return (
    <group>
      <FloorLine x={cx} z={FRONT_AISLE_Z - 0.55} length={width} />
      <FloorLine x={cx} z={FRONT_AISLE_Z + 0.55} length={width} />
    </group>
  );
}

/** Voie AGV : bande gris-bleu, ligne pointillée de guidage et flèches de sens. */
function AgvLane({ cx, width }: { cx: number; width: number }) {
  const dashes = Math.floor(width / 2);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[cx, 0.003, AGV_LANE_Z]} userData={{ noCast: true }}>
        <planeGeometry args={[width, 1.6]} />
        <meshStandardMaterial color="#9fb0c6" roughness={0.8} />
      </mesh>
      {Array.from({ length: dashes }, (_, i) => (
        <FloorLine key={i} x={cx - width / 2 + 1 + i * 2} z={AGV_LANE_Z} length={0.9} color="#ffffff" w={0.08} />
      ))}
      {Array.from({ length: Math.floor(width / 12) }, (_, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, -Math.PI / 2]} position={[cx - width / 2 + 6 + i * 12, 0.005, AGV_LANE_Z + 0.45]} userData={{ noCast: true }}>
          <circleGeometry args={[0.22, 3]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
      ))}
    </group>
  );
}

// ---------------------------------------------------------- structure

function Column({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]}>
      {/* Profilé en H : âme + deux semelles */}
      <mesh position-y={ROOF_Y / 2} material={MAT.blue}>
        <boxGeometry args={[0.08, ROOF_Y, 0.36]} />
      </mesh>
      {[-0.17, 0.17].map((dz) => (
        <mesh key={dz} position={[0, ROOF_Y / 2, dz]} material={MAT.blue}>
          <boxGeometry args={[0.36, ROOF_Y, 0.04]} />
        </mesh>
      ))}
      <mesh position-y={0.6} material={hazardMaterial(1.2)}>
        <boxGeometry args={[0.42, 1.2, 0.42]} />
      </mesh>
    </group>
  );
}

function RoofBeams({ cx, width, columnXs }: { cx: number; width: number; columnXs: number[] }) {
  const backZ = BACK_WALL_Z + 0.6;
  return (
    <group>
      {/* Sablière côté mur et poutre porte-luminaires au-dessus de la ligne */}
      <mesh position={[cx, ROOF_Y, backZ]} material={MAT.darkSteel}>
        <boxGeometry args={[width, 0.4, 0.3]} />
      </mesh>
      <mesh position={[cx, ROOF_Y, 0]} material={MAT.darkSteel}>
        <boxGeometry args={[width, 0.3, 0.22]} />
      </mesh>
      {/* Consoles entre le mur et la poutre centrale */}
      {columnXs.map((x) => (
        <mesh key={x} position={[x, ROOF_Y + 0.05, backZ / 2]} material={MAT.darkSteel}>
          <boxGeometry args={[0.2, 0.25, -backZ]} />
        </mesh>
      ))}
    </group>
  );
}

function BackWall({ cx, width }: { cx: number; width: number }) {
  const h = 7;
  return (
    <group position={[cx, 0, BACK_WALL_Z]}>
      <mesh position-y={1.2} material={MAT.wallDark} receiveShadow>
        <boxGeometry args={[width, 2.4, 0.25]} />
      </mesh>
      <mesh position-y={2.4 + (h - 2.4) / 2} material={MAT.wall} receiveShadow>
        <boxGeometry args={[width, h - 2.4, 0.2]} />
      </mesh>
      {/* Bande de fenêtres hautes */}
      <mesh position={[0, 5.4, 0.12]} material={MAT.window} userData={{ noCast: true }}>
        <boxGeometry args={[width - 2, 1.1, 0.02]} />
      </mesh>
      {Array.from({ length: Math.floor(width / 3) }, (_, i) => (
        <mesh key={i} position={[-width / 2 + 1.5 + i * 3, 5.4, 0.14]} material={MAT.darkSteel} userData={{ noCast: true }}>
          <boxGeometry args={[0.08, 1.15, 0.03]} />
        </mesh>
      ))}
    </group>
  );
}

function SideWall({ x }: { x: number }) {
  const depth = FRONT_COLS_Z - BACK_WALL_Z;
  return (
    <group position={[x, 0, (FRONT_COLS_Z + BACK_WALL_Z) / 2]}>
      <mesh position-y={1.2} material={MAT.wallDark}>
        <boxGeometry args={[0.25, 2.4, depth]} />
      </mesh>
      {/* Porte sectionnelle de quai */}
      <mesh position={[0.14, 2, 2]} material={MAT.machineGrey}>
        <boxGeometry args={[0.04, 3.6, 4]} />
      </mesh>
    </group>
  );
}

function HighBayLamp({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, ROOF_Y - 1.8, z]}>
      <mesh position-y={0.95} material={MAT.darkSteel} userData={{ noCast: true }}>
        <cylinderGeometry args={[0.015, 0.015, 1.7, 4]} />
      </mesh>
      <mesh material={MAT.graphite} userData={{ noCast: true }}>
        <cylinderGeometry args={[0.18, 0.5, 0.35, 16, 1, true]} />
      </mesh>
      <mesh position-y={-0.17} rotation-x={Math.PI / 2} material={MAT.lampLight} userData={{ noCast: true }}>
        <circleGeometry args={[0.46, 16]} />
      </mesh>
    </group>
  );
}

// ------------------------------------------------- équipements de décor

/** Chemin de câbles au-dessus de la ligne, avec une descente vers chaque poste. */
function CableTray({ cx, width, stations }: { cx: number; width: number; stations: StationDecor[] }) {
  const y = 6.4;
  const z = -ZONE_DEPTH - 0.6;
  return (
    <group>
      <mesh position={[cx, y, z]} material={MAT.steel}>
        <boxGeometry args={[width + 6, 0.1, 0.55]} />
      </mesh>
      {[-0.27, 0.27].map((dz) => (
        <mesh key={dz} position={[cx, y + 0.08, z + dz]} material={MAT.steel}>
          <boxGeometry args={[width + 6, 0.16, 0.03]} />
        </mesh>
      ))}
      {stations.map((s) => (
        <mesh key={s.id} position={[s.x, y / 2 + 1.2, z]} material={MAT.darkSteel}>
          <boxGeometry args={[0.12, y - 2.4, 0.12]} />
        </mesh>
      ))}
      {/* Gaine de ventilation ronde le long du mur */}
      <mesh position={[cx, ROOF_Y - 1.2, BACK_WALL_Z + 1.4]} rotation-z={Math.PI / 2} material={MAT.machineGrey}>
        <cylinderGeometry args={[0.45, 0.45, width + 10, 20]} />
      </mesh>
    </group>
  );
}

/** Racks à palettes contre le mur arrière, entre les postes. */
function BackRacks({ stations }: { stations: StationDecor[] }) {
  return (
    <group>
      {stations.slice(0, -1).map((s, i) => (
        <PalletRack key={s.id} x={(s.x + stations[i + 1].x) / 2} z={BACK_WALL_Z + 1.6} />
      ))}
    </group>
  );
}

function PalletRack({ x, z }: { x: number; z: number }) {
  const w = 3.6;
  const levels = [0.15, 1.6, 3.05];
  return (
    <group position={[x, 0, z]}>
      {[-w / 2, w / 2].map((px) =>
        [-0.5, 0.5].map((pz) => (
          <mesh key={`${px}${pz}`} position={[px, 2.25, pz]} material={MAT.blue}>
            <boxGeometry args={[0.08, 4.5, 0.08]} />
          </mesh>
        )),
      )}
      {levels.map((y) => (
        <group key={y}>
          {[-0.5, 0.5].map((pz) => (
            <mesh key={pz} position={[0, y + 0.05, pz]} material={MAT.orange}>
              <boxGeometry args={[w, 0.1, 0.06]} />
            </mesh>
          ))}
          {[-0.9, 0.9].map((px) => (
            <Pallet key={px} x={px} y={y + 0.1} loaded={(Math.round(x + y * 3 + px) & 1) === 0} />
          ))}
        </group>
      ))}
    </group>
  );
}

function Pallet({ x, y, loaded }: { x: number; y: number; loaded: boolean }) {
  return (
    <group position={[x, y, 0]}>
      <mesh position-y={0.07} material={MAT.wood}>
        <boxGeometry args={[1.2, 0.14, 0.9]} />
      </mesh>
      {loaded && (
        <mesh position-y={0.55} material={MAT.machineGrey}>
          <boxGeometry args={[1.1, 0.8, 0.85]} />
        </mesh>
      )}
    </group>
  );
}

/** Zone de réception : bobines d'acier sur berceaux et palettes de tôles. */
function InboundLogistics({ x }: { x: number }) {
  return (
    <group position={[x, 0, 0]}>
      <FloorLine x={0} z={-3} length={5} />
      <FloorLine x={0} z={3} length={5} />
      {[-1.6, 0, 1.6].map((z) => (
        <group key={z} position={[0, 0, z]}>
          <mesh position-y={0.15} material={MAT.darkSteel}>
            <boxGeometry args={[1.4, 0.3, 1]} />
          </mesh>
          <mesh position-y={0.85} rotation-x={Math.PI / 2} material={MAT.coil}>
            <cylinderGeometry args={[0.62, 0.62, 0.9, 24]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Rangée d'armoires électriques générales contre le mur. */
function CabinetRow({ cx }: { cx: number }) {
  return (
    <group position={[cx - 2, 0, BACK_WALL_Z + 0.7]}>
      {[0, 1, 2, 3].map((i) => (
        <group key={i} position-x={i * 0.85}>
          <mesh position-y={1} material={MAT.machineGrey}>
            <boxGeometry args={[0.8, 2, 0.5]} />
          </mesh>
          <mesh position={[0.22, 1.7, 0.26]} material={MAT.graphite}>
            <boxGeometry args={[0.2, 0.12, 0.02]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// ------------------------------------------------- écrans de supervision

const ANDON_HEX: Record<string, string> = {
  green: "#16a34a",
  orange: "#ea8c00",
  red: "#dc2626",
  blue: "#2563eb",
  ok: "#16a34a",
  warning: "#ea8c00",
  fault: "#dc2626",
  stopped: "#94a3b8",
};

/** Écran sur pied tourné vers l'allée : nom du poste, couleur andon et deux lignes d'état (jumeau). */
function SupervisionScreen({ x, z, decor }: { x: number; z: number; decor: StationDecor }) {
  const texture = useMemo(() => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 144;
    const g = c.getContext("2d");
    if (!g) return null;
    g.fillStyle = "#0f172a";
    g.fillRect(0, 0, 256, 144);
    g.fillStyle = ANDON_HEX[decor.andon] ?? "#94a3b8";
    g.fillRect(0, 0, 256, 14);
    g.fillStyle = "#e2e8f0";
    g.font = "600 22px system-ui, sans-serif";
    g.fillText(decor.name, 14, 48);
    g.font = "16px system-ui, sans-serif";
    g.fillStyle = "#94a3b8";
    g.fillText(decor.line1, 14, 82);
    g.fillText(decor.line2, 14, 108);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [decor.name, decor.andon, decor.line1, decor.line2]);

  useEffect(() => () => texture?.dispose(), [texture]);

  return (
    <group position={[x, 0, z]}>
      <mesh position-y={0.8} material={MAT.darkSteel}>
        <boxGeometry args={[0.08, 1.6, 0.08]} />
      </mesh>
      <mesh position-y={0.03} material={MAT.darkSteel}>
        <boxGeometry args={[0.6, 0.06, 0.4]} />
      </mesh>
      <mesh position={[0, 1.95, 0]} material={MAT.graphite}>
        <boxGeometry args={[1.5, 0.9, 0.06]} />
      </mesh>
      <mesh position={[0, 1.95, 0.035]} userData={{ noCast: true }}>
        <planeGeometry args={[1.4, 0.8]} />
        <meshBasicMaterial map={texture} color={texture ? "#ffffff" : "#0f172a"} toneMapped={false} />
      </mesh>
    </group>
  );
}

// ------------------------------------------------------- tuyauteries et passerelle

/** Trois tuyauteries colorées le long du mur du fond, avec quelques descentes. */
function WallPipes({ cx, width }: { cx: number; width: number }) {
  const z = BACK_WALL_Z + 0.4;
  const pipes: [number, THREE.Material, number][] = [
    [2.7, MAT.pipeRed, 0.14],
    [3.15, MAT.pipeGreen, 0.12],
    [3.55, MAT.blue, 0.1],
  ];
  return (
    <group>
      {pipes.map(([y, m, r]) => (
        <mesh key={y} position={[cx, y, z]} rotation-z={Math.PI / 2} material={m}>
          <cylinderGeometry args={[r, r, width, 6]} />
        </mesh>
      ))}
      {/* Descentes et colliers de fixation */}
      {Array.from({ length: Math.floor(width / 9) }, (_, i) => {
        const x = cx - width / 2 + 4 + i * 9;
        return (
          <group key={i}>
            <mesh position={[x, 1.35, z]} material={i % 2 ? MAT.pipeGreen : MAT.pipeRed}>
              <cylinderGeometry args={[0.1, 0.1, 2.7, 6]} />
            </mesh>
            <mesh position={[x, 3.15, z - 0.05]} material={MAT.darkSteel}>
              <boxGeometry args={[0.12, 1.2, 0.3]} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/** Passerelle en hauteur le long du mur, avec garde-corps jaunes et escalier d'accès. */
function Catwalk({ cx, width, columnXs }: { cx: number; width: number; columnXs: number[] }) {
  const y = 5.2;
  const z = BACK_WALL_Z + 2.7;
  const depth = 1.4;
  const x0 = cx - width / 2;
  return (
    <group>
      <mesh position={[cx, y, z]} material={MAT.darkSteel}>
        <boxGeometry args={[width, 0.14, depth]} />
      </mesh>
      {/* Garde-corps côté allée : lisses haute et intermédiaire, montants */}
      {[1.0, 0.55].map((h) => (
        <mesh key={h} position={[cx, y + h, z + depth / 2]} material={MAT.yellow}>
          <boxGeometry args={[width, 0.07, 0.07]} />
        </mesh>
      ))}
      {Array.from({ length: Math.floor(width / 3) + 1 }, (_, i) => (
        <mesh key={i} position={[x0 + i * 3, y + 0.5, z + depth / 2]} material={MAT.yellow}>
          <boxGeometry args={[0.07, 1, 0.07]} />
        </mesh>
      ))}
      {/* Poteaux porteurs au droit de la structure */}
      {columnXs.map((x) => (
        <mesh key={x} position={[x, y / 2, z + depth / 2 - 0.1]} material={MAT.darkSteel}>
          <boxGeometry args={[0.16, y, 0.16]} />
        </mesh>
      ))}
      {/* Escalier d'accès à l'extrémité gauche */}
      {Array.from({ length: 9 }, (_, i) => (
        <mesh key={i} position={[x0 - 0.6 - i * 0.45, y - 0.3 - i * 0.58, z]} material={MAT.darkSteel}>
          <boxGeometry args={[0.45, 0.1, depth]} />
        </mesh>
      ))}
      <mesh position={[x0 - 2.4, y / 2 + 0.4, z + depth / 2]} rotation-z={Math.atan2(5.2, 4.1)} material={MAT.yellow}>
        <boxGeometry args={[6.6, 0.07, 0.07]} />
      </mesh>
    </group>
  );
}

// ------------------------------------------------------- stockage entre postes

const CRATE_MATS = [MAT.turquoise, MAT.orange, MAT.blue, MAT.pipeRed];

/** Zone de stockage délimitée entre deux postes (palettes et caisses), côté allée. */
function PalletZone({ x, variant }: { x: number; variant: number }) {
  const z = 2.75;
  return (
    <group position={[x, 0, z]}>
      {/* Marquage au sol de la zone */}
      {[-0.95, 0.95].map((dz) => (
        <mesh key={dz} rotation-x={-Math.PI / 2} position={[0, 0.005, dz]} material={MAT.yellow} userData={{ noCast: true }}>
          <planeGeometry args={[3.2, 0.08]} />
        </mesh>
      ))}
      {[-1.6, 1.6].map((dx) => (
        <mesh key={dx} rotation-x={-Math.PI / 2} position={[dx, 0.005, 0]} material={MAT.yellow} userData={{ noCast: true }}>
          <planeGeometry args={[0.08, 1.9]} />
        </mesh>
      ))}
      {[-0.75, 0.75].map((dx, k) => (
        <group key={dx} position-x={dx}>
          <mesh position-y={0.07} material={MAT.wood}>
            <boxGeometry args={[1.2, 0.14, 1.2]} />
          </mesh>
          <mesh position-y={0.45} material={CRATE_MATS[(variant + k) % CRATE_MATS.length]}>
            <boxGeometry args={[1.05, 0.62, 1.05]} />
          </mesh>
          {(variant + k) % 2 === 0 && (
            <mesh position-y={0.98} material={CRATE_MATS[(variant + k + 1) % CRATE_MATS.length]}>
              <boxGeometry args={[0.9, 0.44, 0.9]} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

// ------------------------------------------------------- opérateurs (statiques)

/**
 * 4 silhouettes d'opérateurs en gilet, immobiles (aucune animation). Placées hors des zones de
 * poste, et ignorées par le lancer de rayon : elles ne bloquent jamais un clic sur un poste.
 */
function Workers({ stations, stationHalf }: { stations: StationDecor[]; stationHalf: number }) {
  const gap = (i: number) => (stations[i].x + stations[i + 1].x) / 2;
  const at = (i: number, side: 1 | -1) => stations[i].x + side * (stationHalf + 0.5);
  const spots: [number, number, number, "yellow" | "orange"][] = [
    [gap(0) + 1.3, 1.6, -2.6, "yellow"], // près des palettes, entre emboutissage et ferrage
    [at(2, 1), 4.6, Math.PI, "orange"], // allée, devant la peinture
    [gap(3) - 1.2, 1.7, 2.8, "yellow"], // entre habillage et mariage
    [at(5, -1), 4.7, Math.PI + 0.4, "orange"], // allée, devant le contrôle qualité
  ];
  return (
    <group>
      {spots.map(([x, z, rot, vest], i) => (
        <Worker key={i} x={x} z={z} rot={rot} vest={vest === "yellow" ? MAT.vestYellow : MAT.vestOrange} />
      ))}
    </group>
  );
}

const noRaycast = () => null;

function Worker({ x, z, rot, vest }: { x: number; z: number; rot: number; vest: THREE.Material }) {
  return (
    <group position={[x, 0, z]} rotation-y={rot}>
      {[-0.1, 0.1].map((dx) => (
        <mesh key={dx} position={[dx, 0.42, 0]} material={MAT.workwear} raycast={noRaycast}>
          <cylinderGeometry args={[0.085, 0.085, 0.84, 6]} />
        </mesh>
      ))}
      <mesh position-y={1.18} material={vest} raycast={noRaycast}>
        <capsuleGeometry args={[0.22, 0.42, 3, 8]} />
      </mesh>
      {/* Bande réfléchissante */}
      <mesh position-y={1.12} material={MAT.machineGrey} raycast={noRaycast}>
        <cylinderGeometry args={[0.232, 0.232, 0.06, 8]} />
      </mesh>
      {[-0.3, 0.3].map((dx) => (
        <mesh key={dx} position={[dx, 1.15, 0]} rotation-z={dx > 0 ? 0.12 : -0.12} material={MAT.workwear} raycast={noRaycast}>
          <cylinderGeometry args={[0.065, 0.065, 0.62, 6]} />
        </mesh>
      ))}
      <mesh position-y={1.78} material={MAT.skin} raycast={noRaycast}>
        <sphereGeometry args={[0.16, 8, 6]} />
      </mesh>
      <mesh position-y={1.84} material={MAT.helmet} raycast={noRaycast}>
        <sphereGeometry args={[0.18, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
    </group>
  );
}
