// Small dependency-free SVG charts in the "data pro" style: thin lines, light area, quiet grid.

type Series = { values: (number | null)[]; color: string; label: string; dashed?: boolean; area?: boolean };

export function LineChart({ series, xs, height = 260, yMin, yMax, unit = "", emptyText, xLabel }: {
  series: Series[];
  xs: number[];
  height?: number;
  yMin?: number;
  yMax?: number;
  unit?: string;
  emptyText?: string;
  /** Libellé d'une graduation x (par défaut « t<minute> »). */
  xLabel?: (i: number) => string;
}) {
  const W = 800;
  const H = height;
  const pad = { l: 44, r: 12, t: 12, b: 24 };
  const all = series.flatMap((s) => s.values.filter((v): v is number => v != null));
  if (xs.length < 2 || all.length === 0) {
    return (
      <div className="blueprint grid place-items-center font-mono text-[11px] text-muted" style={{ height }}>
        {emptyText ?? "Waiting for twin data…"}
      </div>
    );
  }
  const lo = yMin ?? Math.min(...all);
  const hi0 = yMax ?? Math.max(...all);
  const hi = hi0 === lo ? lo + 1 : hi0;
  const x = (i: number) => pad.l + (i / (xs.length - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
  const ticks = Array.from({ length: 5 }, (_, i) => lo + ((hi - lo) * i) / 4);
  const xticks = Array.from({ length: Math.min(6, xs.length) }, (_, i) => Math.round((i * (xs.length - 1)) / Math.max(1, Math.min(6, xs.length) - 1)));
  const fmt = (v: number) => (Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k` : v.toFixed(hi - lo < 5 ? 1 : 0));

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height }} preserveAspectRatio="none" role="img">
      {ticks.map((v) => (
        <g key={v}>
          <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="var(--color-line)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          <text x={pad.l - 8} y={y(v) + 3} textAnchor="end" fontSize={10} fill="var(--color-muted)" fontFamily="var(--font-mono)">
            {fmt(v)}
            {unit}
          </text>
        </g>
      ))}
      {xticks.map((i) => (
        <text key={i} x={x(i)} y={H - 6} textAnchor="middle" fontSize={10} fill="var(--color-muted)" fontFamily="var(--font-mono)">
          {xLabel ? xLabel(i) : `t${xs[i]}`}
        </text>
      ))}
      {series.map((s) => {
        const pts = s.values.map((v, i) => (v == null ? null : [x(i), y(Math.min(hi, Math.max(lo, v)))] as const)).filter(Boolean) as [number, number][];
        if (pts.length < 2) return null;
        const d = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
        return (
          <g key={s.label}>
            {s.area && <path d={`${d} L${pts[pts.length - 1][0]},${y(lo)} L${pts[0][0]},${y(lo)} Z`} fill={s.color} opacity={0.08} />}
            <path d={d} fill="none" stroke={s.color} strokeWidth={1.6} strokeDasharray={s.dashed ? "4 4" : undefined} vectorEffect="non-scaling-stroke" />
          </g>
        );
      })}
    </svg>
  );
}

export function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  return (
    <div className="flex flex-wrap gap-4 font-mono text-[11px] text-muted">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <span className="inline-block h-0 w-4 border-t-2" style={{ borderColor: i.color, borderTopStyle: i.dashed ? "dashed" : "solid" }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}

/** Horizontal bar with an optional benchmark tick. */
export function Meter({ label, value, max = 100, unit = "%", bench, benchLabel, tone = "var(--color-acid)" }: {
  label: string;
  value: number | null;
  max?: number;
  unit?: string;
  bench?: number;
  benchLabel?: string;
  tone?: string;
}) {
  const pct = value == null ? 0 : Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="text-[13px] text-ink-soft">{label}</span>
        <span className="font-mono text-[13px] tabular-nums">{value == null ? "–" : `${value.toFixed(1)}${unit}`}</span>
      </div>
      <div className="relative mt-1.5 h-2 bg-slate-200">
        <div className="h-full" style={{ width: `${pct}%`, background: tone }} />
        {bench != null && (
          <span className="absolute -top-1 h-4 w-px bg-ink" style={{ left: `${(bench / max) * 100}%` }} title={benchLabel} />
        )}
      </div>
    </div>
  );
}
