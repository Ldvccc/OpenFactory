import type { ReactNode } from "react";

/** Page title block shared by every page of the web app. */
export function PageHeader({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 px-8 pb-6 pt-9">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="mt-2 text-[28px] font-semibold leading-none tracking-tight">{title}</h1>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export function Card({ title, action, children, className = "", bodyClassName = "p-5" }: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={`flex flex-col rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgb(23_21_15/0.04)] ${className}`}>
      {(title || action) && (
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 className="eyebrow !text-ink-soft">{title}</h2>
          {action}
        </div>
      )}
      <div className={`min-h-0 flex-1 ${bodyClassName}`}>{children}</div>
    </section>
  );
}

type Tone = "neutral" | "ok" | "warn" | "bad" | "acid" | "ink";
const TONES: Record<Tone, string> = {
  neutral: "bg-paper text-ink-soft ring-line",
  ok: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  warn: "bg-amber-50 text-amber-800 ring-amber-200",
  bad: "bg-red-50 text-red-700 ring-red-200",
  acid: "bg-acid/25 text-acid-deep ring-acid/60",
  ink: "bg-ink text-white ring-ink",
};

export function Chip({ tone = "neutral", children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  return (
    <span title={title} className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-mono text-[11px] ring-1 ${TONES[tone]}`}>
      {children}
    </span>
  );
}

export function Button({ children, onClick, tone = "light", disabled, title }: {
  children: ReactNode;
  onClick?: () => void;
  tone?: "light" | "ink" | "danger";
  disabled?: boolean;
  title?: string;
}) {
  const styles = {
    light: "border border-line bg-white text-ink hover:border-ink/30",
    ink: "bg-ink text-white hover:bg-ink-soft",
    danger: "border border-red-200 bg-white text-red-700 hover:bg-red-50",
  }[tone];
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${styles}`}
    >
      {children}
    </button>
  );
}

/** Pixel bar chart: one 1-unit column per point, heights snapped to a 6-step grid. */
export function PixelSpark({ values, max, className = "" }: { values: number[]; max: number; className?: string }) {
  const n = 30;
  const pts = values.slice(-n);
  return (
    <svg viewBox={`0 0 ${n * 2} 6`} preserveAspectRatio="none" shapeRendering="crispEdges" className={`h-6 w-full ${className}`} aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <rect key={`slot-${i}`} x={i * 2} y={5} width={1.4} height={1} fill="currentColor" opacity={0.12} />
      ))}
      {pts.map((v, i) => {
        const h = Math.max(1, Math.round((Math.min(v, max) / Math.max(1, max)) * 6));
        return <rect key={i} x={(n - pts.length + i) * 2} y={6 - h} width={1.4} height={h} fill="currentColor" />;
      })}
    </svg>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-muted">{children}</p>;
}
