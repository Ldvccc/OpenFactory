// Matériaux et textures procédurales partagés (une seule allocation GPU par matériau).
// Palette : gris, blanc, bleu industriel, métal ; le jaune est réservé à la sécurité.

import * as THREE from "three";

export const COLORS = {
  machineWhite: "#eef0f3",
  machineGrey: "#c9ced6",
  steel: "#9aa3ae",
  darkSteel: "#4b5563",
  graphite: "#2b3038",
  industrialBlue: "#24508f",
  brandBlue: "#1c1de6",
  safetyYellow: "#f2c200",
  rackOrange: "#d9772b",
  wood: "#b98a5a",
};

function mat(params: THREE.MeshStandardMaterialParameters) {
  return new THREE.MeshStandardMaterial(params);
}

export const MAT = {
  machineWhite: mat({ color: COLORS.machineWhite, roughness: 0.45, metalness: 0.1 }),
  machineGrey: mat({ color: COLORS.machineGrey, roughness: 0.55, metalness: 0.2 }),
  steel: mat({ color: COLORS.steel, roughness: 0.35, metalness: 0.75 }),
  darkSteel: mat({ color: COLORS.darkSteel, roughness: 0.5, metalness: 0.5 }),
  graphite: mat({ color: COLORS.graphite, roughness: 0.6, metalness: 0.3 }),
  blue: mat({ color: COLORS.industrialBlue, roughness: 0.45, metalness: 0.25 }),
  yellow: mat({ color: COLORS.safetyYellow, roughness: 0.5 }),
  orange: mat({ color: COLORS.rackOrange, roughness: 0.55 }),
  wood: mat({ color: COLORS.wood, roughness: 0.85 }),
  rubber: mat({ color: "#16181d", roughness: 0.9 }),
  glass: mat({ color: "#a9c4dc", roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false }),
  fence: mat({ color: "#e8c400", roughness: 0.6, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }),
  wall: mat({ color: "#e4e7ec", roughness: 0.9 }),
  wallDark: mat({ color: "#aab2bd", roughness: 0.85 }),
  window: mat({ color: "#dbe8f5", emissive: "#cfe3f7", emissiveIntensity: 0.35, roughness: 0.2 }),
  lampLight: mat({ color: "#fffdf4", emissive: "#fff6dc", emissiveIntensity: 1.2 }),
  screen: mat({ color: "#0f172a", roughness: 0.3 }),
  coil: mat({ color: "#aeb6bf", roughness: 0.25, metalness: 0.85 }),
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
  g.fillStyle = "#cfd3d8";
  g.fillRect(0, 0, size, size);
  // Taches et grain (pseudo-aléatoire déterministe : rendu identique à chaque chargement).
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 1400; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 2 + rnd() * 18;
    const shade = 195 + Math.floor(rnd() * 30);
    g.fillStyle = `rgba(${shade},${shade + 2},${shade + 5},0.18)`;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  // Joints de dalle
  g.strokeStyle = "rgba(120,126,134,0.55)";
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
