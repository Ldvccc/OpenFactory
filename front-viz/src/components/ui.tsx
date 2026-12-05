import type { ReactNode } from "react";

/** Page title block shared by every page of the web app. */
export function PageHeader({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 px-8 pb-6 pt-8">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="mt-2 text-[26px] font-medium leading-none tracking-tight">{title}</h1>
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
    <section className={`flex flex-col border border-line bg-white ${className}`}>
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
  acid: "bg-acid/10 text-acid ring-acid/30",
  ink: "bg-ink text-canvas ring-ink",
};

export function Chip({ tone = "neutral", children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  return (
    <span title={title} className={`inline-flex items-center gap-1.5 px-2 py-0.5 font-mono text-[11px] ring-1 ${TONES[tone]}`}>
      {children}
    </span>
  );
}

export function Button({ children, onClick, tone = "light", disabled, title, pressed }: {
  children: ReactNode;
  onClick?: () => void;
  tone?: "light" | "ink" | "danger";
  disabled?: boolean;
  title?: string;
  /** On/off toggle: set it to render the button as a toggle (aria-pressed), highlighted when true. */
  pressed?: boolean;
}) {
  const styles =
    pressed === true
      ? "border border-acid/40 bg-acid/10 text-acid hover:border-acid active:bg-acid/15"
      : pressed === false
        ? "border border-line bg-white text-ink-soft hover:border-ink/40 hover:text-ink active:bg-paper"
        : {
            light: "border border-line bg-white text-ink hover:border-ink/40",
            ink: "bg-acid text-on-acid hover:bg-acid/85",
            danger: "border border-red-300 bg-white text-red-700 hover:bg-red-50",
          }[tone];
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-pressed={pressed}
      className={`inline-flex items-center gap-2 px-3.5 py-2 text-[13px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${styles}`}
    >
      {children}
    </button>
  );
}

/** On/off switch for a setting (role="switch"); the label lives next to it. */
export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acid disabled:cursor-not-allowed disabled:opacity-50 ${
        checked ? "border-acid bg-acid" : "border-line bg-paper hover:border-ink/40"
      }`}
    >
      <span className={`absolute top-0.5 size-3.5 transition-[left] ${checked ? "left-4.5 bg-on-acid" : "left-0.5 bg-muted"}`} />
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
