// Matériaux et textures procédurales partagés (une seule allocation GPU par matériau).
// Style cartoon low-poly, cohérent avec la vue extérieure : ombrage plat (facettes visibles),
// couleurs franches. Les corps de machines restent blancs pour que les couleurs de statut
// (voyants, andon, anneaux d'alarme) gardent le meilleur contraste.

import * as THREE from "three";

export const COLORS = {
  machineWhite: "#f4f6f9",
  machineGrey: "#c3cad6",
  steel: "#a3adbb",
  darkSteel: "#34406a",
  graphite: "#2b3038",
  industrialBlue: "#2f62c9",
  navy: "#24386e",
  brandBlue: "#1c1de6",
  safetyYellow: "#ffc61a",
  rackOrange: "#ff8a3d",
  wood: "#c98f57",
  pipeRed: "#e8503a",
  pipeGreen: "#3fa45b",
  turquoise: "#17b3a3",
};

function mat(params: THREE.MeshStandardMaterialParameters) {
  return new THREE.MeshStandardMaterial({ flatShading: true, ...params });
}

export const MAT = {
  machineWhite: mat({ color: COLORS.machineWhite, roughness: 0.6, metalness: 0 }),
  machineGrey: mat({ color: COLORS.machineGrey, roughness: 0.65, metalness: 0.05 }),
  steel: mat({ color: COLORS.steel, roughness: 0.45, metalness: 0.35 }),
  darkSteel: mat({ color: COLORS.darkSteel, roughness: 0.6, metalness: 0.1 }),
  graphite: mat({ color: COLORS.graphite, roughness: 0.7 }),
  blue: mat({ color: COLORS.industrialBlue, roughness: 0.6 }),
  navy: mat({ color: COLORS.navy, roughness: 0.7 }),
  yellow: mat({ color: COLORS.safetyYellow, roughness: 0.6 }),
  orange: mat({ color: COLORS.rackOrange, roughness: 0.6 }),
  wood: mat({ color: COLORS.wood, roughness: 0.9 }),
  rubber: mat({ color: "#1f2229", roughness: 0.9 }),
  pipeRed: mat({ color: COLORS.pipeRed, roughness: 0.6 }),
  pipeGreen: mat({ color: COLORS.pipeGreen, roughness: 0.6 }),
  turquoise: mat({ color: COLORS.turquoise, roughness: 0.6 }),
  glass: mat({ color: "#8fd3f2", roughness: 0.1, metalness: 0.05, transparent: true, opacity: 0.32, depthWrite: false }),
  fence: mat({ color: "#ffc61a", roughness: 0.6, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }),
  wall: mat({ color: "#eef1f6", roughness: 0.9 }),
  wallDark: mat({ color: COLORS.navy, roughness: 0.85 }),
  window: mat({ color: "#bfe6fa", emissive: "#9fd8f5", emissiveIntensity: 0.35, roughness: 0.2 }),
  lampLight: mat({ color: "#fff7d6", emissive: "#ffe9a8", emissiveIntensity: 1.2 }),
  screen: mat({ color: "#0f172a", roughness: 0.3 }),
  coil: mat({ color: "#b4bdc8", roughness: 0.3, metalness: 0.6 }),
  skin: mat({ color: "#f1c7a0", roughness: 0.8 }),
  vestYellow: mat({ color: "#ffd21f", roughness: 0.7 }),
  vestOrange: mat({ color: "#ff7a1a", roughness: 0.7 }),
  workwear: mat({ color: "#2c3e6b", roughness: 0.85 }),
  helmet: mat({ color: "#ffffff", roughness: 0.5 }),
  walkway: mat({ color: "#5fb36a", roughness: 0.9 }),
};

// ---------------------------------------------------------------- textures

let concrete: THREE.CanvasTexture | null = null;

/** Sol béton : variations douces et joints de dilatation, dessinés une fois dans un canvas. */
export function concreteTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  if (concrete) return concrete;
  const size = 512;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  if (!g) return null;
  g.fillStyle = "#aeb6c2";
  g.fillRect(0, 0, size, size);
  // Taches et grain (pseudo-aléatoire déterministe : rendu identique à chaque chargement).
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 1400; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 2 + rnd() * 18;
    const shade = 160 + Math.floor(rnd() * 40);
    g.fillStyle = `rgba(${shade},${shade + 4},${shade + 10},0.22)`;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  // Joints de dalle
  g.strokeStyle = "rgba(92,100,114,0.6)";
  g.lineWidth = 2;
  g.strokeRect(1, 1, size - 2, size - 2);
  concrete = new THREE.CanvasTexture(c);
  concrete.wrapS = concrete.wrapT = THREE.RepeatWrapping;
  concrete.colorSpace = THREE.SRGBColorSpace;
  concrete.anisotropy = 4;
  return concrete;
}

let hazard: THREE.CanvasTexture | null = null;

/** Bandes de sécurité jaunes et noires (diagonales). */
export function hazardTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  if (hazard) return hazard;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 32;
  const g = c.getContext("2d");
  if (!g) return null;
  g.fillStyle = COLORS.safetyYellow;
  g.fillRect(0, 0, 128, 32);
  g.fillStyle = "#1a1a1a";
  for (let x = -32; x < 160; x += 32) {
    g.beginPath();
    g.moveTo(x, 32);
    g.lineTo(x + 16, 32);
    g.lineTo(x + 48, 0);
    g.lineTo(x + 32, 0);
    g.closePath();
    g.fill();
  }
  hazard = new THREE.CanvasTexture(c);
  hazard.wrapS = hazard.wrapT = THREE.RepeatWrapping;
  hazard.colorSpace = THREE.SRGBColorSpace;
  return hazard;
}

const hazardMats = new Map<number, THREE.MeshStandardMaterial>();

/** Matériau de bande de sécurité pour une bande de `length` unités (motif répété, jamais étiré). */
export function hazardMaterial(length: number) {
  const repeat = Math.max(1, Math.round(length / 1.2));
  let m = hazardMats.get(repeat);
  if (!m) {
    const base = hazardTexture();
    const map = base ? base.clone() : null;
    if (map) {
      map.repeat.set(repeat, 1);
      map.needsUpdate = true;
    }
    m = new THREE.MeshStandardMaterial({ map, color: map ? "#ffffff" : COLORS.safetyYellow, roughness: 0.6 });
    hazardMats.set(repeat, m);
  }
  return m;
}
