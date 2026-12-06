"use client";

import type { Live } from "@/lib/live";
import { useT } from "@/lib/i18n";

// Isometric line drawing of the assembly line (six stations, conveyor, buffers, cars), in thin blue
// strokes. Andon lights, loads and buffer stacks come from the live twin when it is running.

const S = 22; // px per unit
const C = Math.cos(Math.PI / 6);
const iso = (x: number, y: number, z = 0): [number, number] => [(x - y) * C * S, ((x + y) * 0.5 - z) * S];
const pts = (p: [number, number, number][]) => p.map(([x, y, z]) => iso(x, y, z).join(",")).join(" ");

const STATIONS = [
  { fr: "Emboutissage", en: "Stamping", zh: "冲压", h: 3.4 },
  { fr: "Ferrage", en: "Body shop", zh: "焊装", h: 2.6 },
  { fr: "Peinture", en: "Paint", zh: "涂装", h: 3.8 },
  { fr: "Habillage", en: "Trim", zh: "内饰", h: 2.4 },
  { fr: "Mariage", en: "Marriage", zh: "合装", h: 3.0 },
  { fr: "Contrôle", en: "Quality", zh: "质检", h: 2.6 },
];
const PITCH = 7.4;
const W = 4.4;
const D = 5;
const ANDON: Record<string, string> = { green: "#16a34a", orange: "#f59e0b", red: "#e5484d", blue: "#8b90a0" };

function Box({ x, y, w, d, h, z = 0 }: { x: number; y: number; w: number; d: number; h: number; z?: number }) {
  const t = z + h;
  return (
    <g stroke="var(--iso-stroke)" strokeWidth={0.9} strokeLinejoin="round">
      <polygon points={pts([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, t], [x, y + d, t]])} fill="var(--iso-left)" />
      <polygon points={pts([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, t], [x + w, y, t]])} fill="var(--iso-right)" />
      <polygon points={pts([[x, y, t], [x + w, y, t], [x + w, y + d, t], [x, y + d, t]])} fill="var(--iso-top)" />
    </g>
  );
}

export function IsoFactory({ live }: { live: Live | null }) {
  const t = useT();
  const demo = ["green", "green", "green", "orange", "green", "green"];
  const L = PITCH * 5 + W;

  // floor grid lines (isometric)
  const grid: React.ReactNode[] = [];
  for (let gx = -3; gx <= L + 3; gx += 1.85)
    grid.push(<line key={`gx${gx}`} x1={iso(gx, -4)[0]} y1={iso(gx, -4)[1]} x2={iso(gx, D + 5)[0]} y2={iso(gx, D + 5)[1]} />);
  for (let gy = -4; gy <= D + 5; gy += 1.85)
    grid.push(<line key={`gy${gy}`} x1={iso(-3, gy)[0]} y1={iso(-3, gy)[1]} x2={iso(L + 3, gy)[0]} y2={iso(L + 3, gy)[1]} />);

  const agent = iso(L / 2, -2, 13);
  const carStart = iso(-2.5, D + 1.15, 0.5);
  const carEnd = iso(L + 2.5, D + 1.15, 0.5);

  return (
    <svg viewBox="-240 -260 1180 900" preserveAspectRatio="xMaxYMin meet" className="h-full w-full" role="img" aria-label="OpenFactory assembly line">
      {/* floor */}
      <polygon points={pts([[-3, -4, 0], [L + 3, -4, 0], [L + 3, D + 5, 0], [-3, D + 5, 0]])} fill="none" stroke="var(--iso-stroke)" strokeOpacity={0.35} strokeWidth={0.8} />
      <g stroke="var(--iso-floor)" strokeWidth={0.7}>{grid}</g>

      {/* conveyor */}
      <Box x={-2.5} y={D + 0.8} w={L + 5} d={1.8} h={0.35} />
      <g className="cars">
        {[0, 1, 2, 3, 4, 5].map((n) => (
          <g
            key={n}
            className="iso-car"
            style={{ ["--dx" as string]: `${carEnd[0] - carStart[0]}px`, ["--dy" as string]: `${carEnd[1] - carStart[1]}px`, animationDelay: `${-n * 2.66}s` } as React.CSSProperties}
          >
            <Box x={-2.5} y={D + 1.15} w={1.4} d={1.1} h={0.55} z={0.35} />
          </g>
        ))}
      </g>

      {/* stations, buffers, andon, callouts */}
      {STATIONS.map((s, i) => {
        const x = i * PITCH;
        const st = live?.stations?.[i];
        const andon = (st?.andon as string) ?? demo[i];
        const color = ANDON[andon] ?? ANDON.green;
        const [ax, ay] = iso(x + W / 2, D / 2, s.h + 1.3);
        const [tx, ty] = iso(x + W / 2, D / 2, s.h);
        const labelY = -175 + (i % 2) * 44 + i * 40;
        const load = typeof st?.load === "number" ? `${Math.round(st.load)} %` : null;
        const buf = live?.buffers?.[i];
        const pct = buf?.level != null && buf?.max ? Math.min(1, buf.level / buf.max) : [0.7, 0.2, 0.5, 0.85, 0.3][i] ?? 0;
        const stack = Math.round(pct * 6);
        return (
          <g key={s.fr}>
            <Box x={x} y={0} w={W} d={D} h={s.h} />
            {/* roof detail */}
            <polygon points={pts([[x + 0.8, 0.8, s.h], [x + W - 0.8, 0.8, s.h], [x + W - 0.8, D - 0.8, s.h], [x + 0.8, D - 0.8, s.h]])} fill="none" stroke="var(--iso-stroke)" strokeOpacity={0.45} strokeWidth={0.7} />
            {i === 2 && <Box x={x + 0.6} y={0.6} w={0.8} d={0.8} h={1.6} z={s.h} />}
            {/* buffer stack between stations */}
            {i < 5 &&
              Array.from({ length: stack }).map((_, k) => (
                <Box key={k} x={x + W + 1.1 + (k % 2) * 0.9} y={0.4} w={0.8} d={0.8} h={0.5} z={Math.floor(k / 2) * 0.5} />
              ))}
            {/* andon pole + light */}
            <line x1={tx} y1={ty} x2={ax} y2={ay} stroke="var(--iso-stroke)" strokeWidth={0.9} />
            {andon !== "green" && <circle cx={ax} cy={ay} r={3} fill="none" stroke={color} className="pulse-ring" />}
            <circle cx={ax} cy={ay} r={3.6} fill={color} />
            {/* callout */}
            <line x1={ax} y1={ay - 5} x2={ax} y2={labelY + 8} stroke="var(--iso-stroke)" strokeOpacity={0.5} strokeWidth={0.7} strokeDasharray="2 3" />
            <circle cx={ax} cy={labelY + 8} r={1.6} fill="var(--iso-stroke)" />
            <text x={ax + 7} y={labelY + 4} className="fill-ink font-mono" fontSize={12} letterSpacing="0.06em">
              {String(i + 1).padStart(2, "0")} {t(s).toUpperCase()}
            </text>
            <text x={ax + 7} y={labelY + 18} className="fill-muted font-mono" fontSize={11}>
              <tspan fill={color}>■ </tspan>
              {load ?? (andon === "green" ? "ok" : t({ fr: "usure", en: "wear", zh: "磨损" }))}
              {buf?.level != null ? ` · ${t({ fr: "tampon", en: "buffer", zh: "缓存" })} ${Math.round(buf.level)}` : ""}
            </text>
          </g>
        );
      })}

      {/* agent node, dotted links to every station (it reads them all through MCP) */}
      <g>
        {STATIONS.map((s, i) => {
          const [ax, ay] = iso(i * PITCH + W / 2, D / 2, s.h + 1.3);
          return <line key={i} x1={agent[0]} y1={agent[1]} x2={ax} y2={ay} stroke="var(--iso-stroke)" strokeOpacity={0.45} strokeWidth={0.8} strokeDasharray="1 4" />;
        })}
        {/* data packets: each station streams its readings up to ATLAS (staggered, fade in and out) */}
        {live?.live &&
          STATIONS.map((s, i) => {
            const [ax, ay] = iso(i * PITCH + W / 2, D / 2, s.h + 1.3);
            const dur = 2.6;
            const begin = `${-((i * 0.9) % dur)}s`;
            return (
              <rect key={`p${i}`} className="iso-packet" x={-2.5} y={-2.5} width={5} height={5} fill="var(--iso-stroke)">
                <animateMotion dur={`${dur}s`} begin={begin} repeatCount="indefinite" path={`M${ax},${ay} L${agent[0]},${agent[1]}`} />
                <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.15;0.8;1" dur={`${dur}s`} begin={begin} repeatCount="indefinite" />
              </rect>
            );
          })}
        <rect x={agent[0] - 5} y={agent[1] - 5} width={10} height={10} fill="var(--iso-stroke)" />
        <rect x={agent[0] - 10} y={agent[1] - 10} width={20} height={20} fill="none" stroke="var(--iso-stroke)" strokeOpacity={0.5} strokeWidth={0.7} />
        <text x={agent[0] + 18} y={agent[1] - 2} className="fill-ink font-mono" fontSize={10.5} letterSpacing="0.06em">
          ATLAS · MCP
        </text>
        <text x={agent[0] + 18} y={agent[1] + 12} className="fill-muted font-mono" fontSize={9.5}>
          {live?.live ? t({ fr: "lit le jumeau en direct", en: "reading the live twin", zh: "实时读取孪生" }) : t({ fr: "en attente du jumeau", en: "waiting for the twin", zh: "等待孪生" })}
        </text>
      </g>
    </svg>
  );
}
