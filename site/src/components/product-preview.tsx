// Static product preview for the landing page.
// Figures come from the team's demo scenario (docs: twin demo dossier v3).
// They are demo hypotheses, labelled as such in the UI.

const stations = ["Stamping", "Welding", "Paint", "Trim", "Marriage", "Quality"];

const log = [
  { agent: "machines", color: "bg-amber-500", text: "Welding: cooling flow 4.8 L/min, tip 71 °C. Inlet water stable, likely a clogged circuit." },
  { agent: "simulation", color: "bg-brand", text: "Option B: 45 veh/h for 90 min, repair at break. 0 vehicles lost, €4,000 of checks." },
  { agent: "ceo", color: "bg-ink", text: "Recommending B over a full stop (10 vehicles, €30,000). Waiting for on-call approval." },
];

export function ProductPreview() {
  return (
    <div className="w-full bg-white text-left text-ink shadow-[0_30px_80px_-20px_rgb(0_0_40_/_0.45)]">
      {/* Command row */}
      <div className="flex items-center gap-3 border-b border-line px-5 py-4 md:px-6">
        <span className="relative flex size-2.5">
          <span className="absolute inline-flex size-full animate-ping bg-amber-500 opacity-60" />
          <span className="relative inline-flex size-2.5 bg-amber-500" />
        </span>
        <p className="flex-1 truncate text-[0.95rem] text-muted">
          Incident on <span className="text-ink">Welding</span>: cooling water flow dropping
        </p>
        <span className="hidden font-mono text-[0.7rem] tracking-wider text-muted uppercase sm:inline">Demo data</span>
        <span className="bg-brand px-3 py-1.5 text-sm text-white">Approve B</span>
      </div>

      {/* Line synoptic */}
      <div className="grid grid-cols-6 gap-1.5 border-b border-line px-5 py-4 md:px-6">
        {stations.map((name) => {
          const alert = name === "Welding";
          return (
            <div key={name} className="flex flex-col gap-1.5">
              <div className={`h-1.5 ${alert ? "bg-amber-500" : "bg-emerald-500/80"}`} />
              <span className={`truncate text-[0.72rem] ${alert ? "text-ink" : "text-muted"}`}>{name}</span>
            </div>
          );
        })}
      </div>

      {/* Agent log */}
      <ul className="divide-y divide-line">
        {log.map((row) => (
          <li key={row.agent} className="flex items-start gap-4 px-5 py-3.5 md:px-6">
            <span className={`mt-1.5 size-2 shrink-0 ${row.color}`} />
            <span className="w-24 shrink-0 font-mono text-[0.75rem] tracking-wide text-muted uppercase">{row.agent}</span>
            <span className="text-[0.92rem] leading-snug">{row.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
