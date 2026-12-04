"use client";

import { useEffect, useRef } from "react";

// Procedural pixel-art landscape: dusk sky, clouds, three mountain ridges, a forest and a small
// factory with lit windows. Drawn once at low resolution, then scaled up with crisp pixels.

type RGB = [number, number, number];

const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

const hex = (c: string): RGB => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SKY = ["#34324a", "#514a63", "#7d6878", "#b98b86", "#e2b293", "#f1cfa6"].map(hex);
const C = {
  sun: hex("#f8e2bb"),
  cloud: hex("#ecdccb"),
  cloudShade: hex("#bf9f9f"),
  far: hex("#816c7c"),
  farHaze: hex("#a1868e"),
  mid: hex("#4f4658"),
  near: hex("#27302a"),
  ground: hex("#1a211c"),
  factory: hex("#15130f"),
  window: hex("#c4f03b"),
  smoke: hex("#9d8f97"),
};

function draw(canvas: HTMLCanvasElement) {
  const W = 320;
  const H = Math.max(140, Math.min(360, Math.round((W * window.innerHeight) / Math.max(1, window.innerWidth))));
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const img = ctx.createImageData(W, H);
  const px = new Array<RGB | null>(W * H).fill(null);
  const set = (x: number, y: number, c: RGB) => {
    if (x >= 0 && x < W && y >= 0 && y < H) px[y * W + x] = c;
  };
  const dither = (x: number, y: number, frac: number) => frac > (BAYER[y & 3][x & 3] + 0.5) / 16;
  const rnd = mulberry32(42);

  // Sky: vertical gradient with ordered dithering between bands.
  for (let y = 0; y < H; y++) {
    const pos = Math.min(1, y / (H * 0.72)) * (SKY.length - 1);
    const i = Math.min(SKY.length - 2, Math.floor(pos));
    for (let x = 0; x < W; x++) set(x, y, dither(x, y, pos - i) ? SKY[i + 1] : SKY[i]);
  }

  // Stars in the dark top of the sky.
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(rnd() * W);
    const y = Math.floor(rnd() * H * 0.18);
    set(x, y, rnd() > 0.7 ? C.cloud : C.farHaze);
  }

  // Sun with a dithered halo.
  const sx = W * 0.74;
  const sy = H * 0.46;
  const sr = H * 0.07;
  for (let y = Math.floor(sy - sr * 2); y < sy + sr * 2; y++)
    for (let x = Math.floor(sx - sr * 2); x < sx + sr * 2; x++) {
      const d = Math.hypot(x - sx, y - sy) / sr;
      if (d < 1 || (d < 1.6 && dither(x, y, (1.6 - d) / 0.6 / 2.2))) set(x, y, C.sun);
    }

  // Clouds: unions of flat ellipses, shaded underneath.
  for (let k = 0; k < 7; k++) {
    const cx = rnd() * W;
    const cy = H * (k < 3 ? 0.03 + rnd() * 0.07 : 0.12 + rnd() * 0.22);
    const len = 18 + rnd() * 42;
    const puffs = Array.from({ length: 5 }, () => ({ dx: (rnd() - 0.5) * len, dy: (rnd() - 0.5) * 4, r: 3 + rnd() * 6 }));
    for (let y = Math.floor(cy - 12); y < cy + 12; y++)
      for (let x = Math.floor(cx - len); x < cx + len; x++) {
        let inside = false;
        for (const p of puffs) if (((x - cx - p.dx) / (p.r * 1.8)) ** 2 + ((y - cy - p.dy) / p.r) ** 2 < 1) inside = true;
        if (!inside) continue;
        const shade = y > cy + 1 && dither(x, y, 0.6);
        set(x, y, shade ? C.cloudShade : C.cloud);
      }
  }

  // Ridges: sums of sines with random phases.
  const ridge = (base: number, amp: number, freqs: number[]) => {
    const phases = freqs.map(() => rnd() * Math.PI * 2);
    return Array.from({ length: W }, (_, x) => {
      let h = 0;
      freqs.forEach((f, i) => (h += Math.sin((x / W) * Math.PI * 2 * f + phases[i]) / (i + 1)));
      return Math.round(base - amp * h);
    });
  };
  const far = ridge(H * 0.58, H * 0.1, [1.3, 3.1, 7.7, 15]);
  const mid = ridge(H * 0.69, H * 0.07, [2.1, 4.7, 11]);
  const near = ridge(H * 0.8, H * 0.035, [1.7, 5.3, 13]);

  for (let x = 0; x < W; x++) {
    for (let y = far[x]; y < H; y++) set(x, y, y < far[x] + 3 && dither(x, y, 0.5) ? C.farHaze : C.far);
    for (let y = mid[x]; y < H; y++) set(x, y, C.mid);
  }

  // Forest on the near ridge: little pointed trees.
  const fx0 = Math.round(W * 0.16);
  const fx1 = Math.round(W * 0.4);
  for (let x = 0; x < W; ) {
    const h = 3 + Math.floor(rnd() * 6);
    const top = near[x] - h;
    if (x < fx0 - 2 || x > fx1 + 2)
      for (let y = top; y < near[x]; y++) {
        const half = Math.floor(((y - top) / h) * 2);
        for (let dx = -half; dx <= half; dx++) set(x + dx, y, C.near);
      }
    x += 2 + Math.floor(rnd() * 3);
  }
  for (let x = 0; x < W; x++)
    for (let y = near[x]; y < H; y++) set(x, y, y > near[x] + H * 0.12 && dither(x, y, 0.7) ? C.ground : C.near);

  // Factory: sawtooth roof, two chimneys, lit windows, smoke.
  let g = H;
  for (let x = fx0; x <= fx1; x++) g = Math.min(g, near[x]);
  g += 2;
  const bodyTop = g - 13;
  for (let x = fx0; x <= fx1; x++) {
    for (let y = bodyTop; y < g + 4; y++) set(x, y, C.factory);
    const tooth = (x - fx0) % 9;
    for (let y = bodyTop - Math.min(tooth, 5); y < bodyTop; y++) set(x, y, C.factory);
  }
  for (let x = fx0 + 3; x < fx1 - 3; x += 4)
    for (let row = 0; row < 2; row++) if (rnd() > 0.35) set(x, bodyTop + 4 + row * 4, C.window), set(x + 1, bodyTop + 4 + row * 4, C.window);
  const chimneys = [
    { x: fx0 + Math.round((fx1 - fx0) * 0.62), h: 30 },
    { x: fx0 + Math.round((fx1 - fx0) * 0.8), h: 24 },
  ];
  for (const ch of chimneys) {
    for (let y = g - ch.h; y < bodyTop; y++) for (let dx = 0; dx < 3; dx++) set(ch.x + dx, y, C.factory);
    let smx = ch.x + 1;
    let smy = g - ch.h - 2;
    for (let p = 0; p < 6; p++) {
      const r = 1.5 + p * 0.9;
      for (let y = Math.floor(smy - r); y < smy + r; y++)
        for (let x = Math.floor(smx - r); x < smx + r; x++)
          if (Math.hypot(x - smx, y - smy) < r && dither(x, y, 0.75 - p * 0.1)) set(x, y, C.smoke);
      smx += 3 + rnd() * 2;
      smy -= 3 + rnd() * 1.5;
    }
  }

  for (let i = 0; i < px.length; i++) {
    const c = px[i] ?? C.ground;
    img.data[i * 4] = c[0];
    img.data[i * 4 + 1] = c[1];
    img.data[i * 4 + 2] = c[2];
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

export default function PixelBackdrop() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    draw(canvas);
    let timer: ReturnType<typeof setTimeout>;
    const onResize = () => {
      clearTimeout(timer);
      timer = setTimeout(() => draw(canvas), 200);
    };
    window.addEventListener("resize", onResize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", onResize);
    };
  }, []);
  return <canvas ref={ref} aria-hidden className="pixelated absolute inset-0 h-full w-full" />;
}
