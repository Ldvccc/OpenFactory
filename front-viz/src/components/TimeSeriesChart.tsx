"use client";

// Graphique temporel léger en SVG (aucune dépendance) : une ou deux séries, seuils en pointillés,
// curseur de relecture optionnel. Pensé pour être lisible en petit format dans les fiches.

export interface Series {
  label: string;
  color: string;
  points: { x: number; y: number }[];
}

interface Props {
  series: Series[];
  unit?: string | null;
  warn?: number | null;
  crit?: number | null;
  xLabel?: string;
  cursorX?: number | null; // position de relecture (même unité que x)
  height?: number;
}

const W = 320;
const PAD = { l: 34, r: 8, t: 8, b: 18 };

export default function TimeSeriesChart({ series, unit, warn, crit, xLabel = "min", cursorX = null, height = 96 }: Props) {
  const all = series.flatMap((s) => s.points);
  if (all.length < 2) {
    return <div className="flex h-16 items-center justify-center text-[11px] text-slate-400">Historique insuffisant</div>;
  }
  const xs = all.map((p) => p.x);
  const ys = [...all.map((p) => p.y), ...(warn != null ? [warn] : []), ...(crit != null ? [crit] : [])];
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  let y0 = Math.min(...ys);
  let y1 = Math.max(...ys);
  if (y1 - y0 < 1e-9) {
    y0 -= 1;
    y1 += 1;
  }
  const margin = (y1 - y0) * 0.08;
  y0 -= margin;
  y1 += margin;
  const H = height;
  const sx = (x: number) => PAD.l + ((x - x0) / Math.max(1e-9, x1 - x0)) * (W - PAD.l - PAD.r);
  const sy = (y: number) => PAD.t + (1 - (y - y0) / (y1 - y0)) * (H - PAD.t - PAD.b);
  const fmt = (n: number) => (Math.abs(n) >= 100 ? Math.round(n).toString() : n.toFixed(Math.abs(n) >= 10 ? 1 : 2));

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={series.map((s) => s.label).join(", ")}>
      <rect x={PAD.l} y={PAD.t} width={W - PAD.l - PAD.r} height={H - PAD.t - PAD.b} fill="#f8fafc" />
      {[y0 + margin, y1 - margin].map((y) => (
        <g key={y}>
          <line x1={PAD.l} x2={W - PAD.r} y1={sy(y)} y2={sy(y)} stroke="#e2e8f0" strokeWidth={0.6} />
          <text x={PAD.l - 3} y={sy(y) + 3} fontSize={8} textAnchor="end" fill="#64748b">
            {fmt(y)}
          </text>
        </g>
      ))}
      {warn != null && <line x1={PAD.l} x2={W - PAD.r} y1={sy(warn)} y2={sy(warn)} stroke="#ea8c00" strokeDasharray="3 2" strokeWidth={0.9} />}
      {crit != null && <line x1={PAD.l} x2={W - PAD.r} y1={sy(crit)} y2={sy(crit)} stroke="#dc2626" strokeDasharray="3 2" strokeWidth={0.9} />}
      {series.map((s) => (
        <g key={s.label}>
          <polyline
            fill="none"
            stroke={s.color}
            strokeWidth={1.4}
            strokeLinejoin="round"
            points={s.points.map((p) => `${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(" ")}
          />
          {s.points.length > 0 && (
            <circle cx={sx(s.points[s.points.length - 1].x)} cy={sy(s.points[s.points.length - 1].y)} r={2} fill={s.color} />
          )}
        </g>
      ))}
      {cursorX != null && (
        <line x1={sx(cursorX)} x2={sx(cursorX)} y1={PAD.t} y2={H - PAD.b} stroke="#0c0c10" strokeWidth={0.8} opacity={0.5} />
      )}
      <text x={PAD.l} y={H - 5} fontSize={8} fill="#64748b">
        {fmt(x0)} {xLabel}
      </text>
      <text x={W - PAD.r} y={H - 5} fontSize={8} textAnchor="end" fill="#64748b">
        {fmt(x1)} {xLabel}
        {unit ? ` · ${unit}` : ""}
      </text>
    </svg>
  );
}
