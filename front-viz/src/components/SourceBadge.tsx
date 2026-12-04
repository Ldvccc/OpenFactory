// Origine d'une donnée, affichée partout de la même façon : on ne confond jamais une mesure
// simulée, un enregistrement réel rejoué, un indicateur calculé et une donnée absente.

export type DataSource = "simulation" | "factorynet" | "calculated" | "na" | "reference" | "demo" | "illustrative" | "ops";

const STYLE: Record<DataSource, { label: string; cls: string; title: string }> = {
  simulation: {
    label: "Simulation",
    cls: "bg-emerald-50 text-emerald-800 border-emerald-200",
    title: "Donnée synthétique produite par le simulateur (jumeau numérique), pas une mesure d'usine réelle.",
  },
  factorynet: {
    label: "FactoryNet",
    cls: "bg-violet-50 text-violet-800 border-violet-200",
    title: "Enregistrement réel historique (dataset FactoryNet) rejoué : ce n'est pas une mesure de cette usine.",
  },
  calculated: {
    label: "KPI calculé",
    cls: "bg-blue-50 text-blue-800 border-blue-200",
    title: "Indicateur calculé par le moteur à partir de la simulation.",
  },
  na: { label: "N/A", cls: "bg-slate-50 text-slate-500 border-slate-200", title: "Donnée non exposée par les interfaces actuelles." },
  reference: { label: "Référentiel", cls: "bg-slate-50 text-slate-600 border-slate-200", title: "Valeur de conception (dossier v3)." },
  demo: { label: "Démo", cls: "bg-amber-50 text-amber-800 border-amber-200", title: "Donnée générée localement : aucun backend connecté." },
  illustrative: {
    label: "Illustratif",
    cls: "bg-amber-50 text-amber-800 border-amber-200",
    title: "Événement d'illustration affiché en mode démo uniquement.",
  },
  ops: { label: "Service ops", cls: "bg-indigo-50 text-indigo-800 border-indigo-200", title: "Donnée du service ops des agents (port 8001)." },
};

export default function SourceBadge({ source, className = "" }: { source: DataSource; className?: string }) {
  const s = STYLE[source];
  return (
    <span title={s.title} className={`inline-flex shrink-0 items-center border px-1 font-mono text-[9px] uppercase tracking-wide ${s.cls} ${className}`}>
      {s.label}
    </span>
  );
}
