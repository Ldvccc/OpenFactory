import { ArrowRight, CornerDownRight } from "./icons";
import { AgentMark } from "./agent-mark";

// Product preview from the team Figma: twin view on the left, agent panel on the right.
// Simulated scenario, labelled as such.
const stations = [
  { n: "01", name: "Réception", status: "En service" },
  { n: "02", name: "Assemblage", status: "Anomalie", alert: true },
  { n: "03", name: "Contrôle", status: "En attente" },
  { n: "04", name: "Expédition", status: "En attente" },
];

const steps = ["Anomalie détectée au poste 02", "Diagnostic partagé à l’équipe", "Action proposée dans le jumeau"];

export function ProductPreview() {
  return (
    <div className="w-full bg-white text-left text-ink shadow-[0_30px_80px_-20px_rgb(0_0_40_/_0.45)]">
      <div className="flex items-center justify-between border-b border-line px-6 py-4">
        <p className="text-[1.05rem]">
          <span className="font-medium text-brand">OpenFactory</span>
          <span className="mx-3 text-line">/</span>
          Ligne d&apos;assemblage
        </p>
        <span className="flex items-center gap-2 font-mono text-[0.66rem] tracking-[0.08em] text-muted uppercase">
          <span className="size-1.5 rounded-full bg-emerald-500" /> Scénario simulé
        </span>
      </div>

      <div className="grid md:grid-cols-[1fr_280px]">
        <div className="p-6">
          <div className="mb-5 flex items-baseline justify-between">
            <p className="text-[1.05rem]">Vue du jumeau</p>
            <p className="font-mono text-[0.62rem] tracking-[0.08em] text-muted uppercase">4 postes connectés</p>
          </div>

          <div className="flex items-center gap-2">
            {stations.map((s, i) => (
              <div key={s.n} className="flex flex-1 items-center gap-2">
                <div
                  className={`flex-1 border px-4 py-4 ${
                    s.alert ? "border-amber/40 bg-amber-soft" : "border-line bg-field/60"
                  }`}
                >
                  <p className={`font-mono text-[0.72rem] ${s.alert ? "text-amber" : "text-muted"}`}>{s.n}</p>
                  <p className="mt-2 text-[0.98rem]">{s.name}</p>
                  <p className={`mt-2 text-[0.78rem] ${s.alert ? "text-amber" : "text-muted"}`}>{s.status}</p>
                </div>
                {i < stations.length - 1 && <ArrowRight className="size-3.5 shrink-0 text-muted" />}
              </div>
            ))}
          </div>

          <p className="mt-5 flex items-center gap-3 bg-[#f0f0fb] px-4 py-3 text-[0.9rem] text-ink/80">
            <CornerDownRight className="size-4 text-brand" /> Une anomalie apparaît. L&apos;agent prend le relais.
          </p>
        </div>

        <div className="hidden border-l border-line bg-[#f0f0f6] p-6 md:block">
          <div className="flex items-start justify-between">
            <p className="text-[1.05rem] font-medium">Agent OpenClaw</p>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[0.62rem] tracking-[0.08em] text-brand uppercase">Actif</span>
              <AgentMark />
            </div>
          </div>
          <p className="mt-5 text-[1.3rem] leading-snug font-medium">Détecter. Comprendre. Coordonner.</p>
          <ol className="mt-5 space-y-2.5 text-[0.85rem] text-ink/75">
            {steps.map((step, i) => (
              <li key={step} className="flex gap-3">
                <span className="text-muted">{String(i + 1).padStart(2, "0")}</span>
                {step}
              </li>
            ))}
          </ol>
          <p className="mt-5 text-[0.9rem] text-brand">Vous gardez le contrôle.</p>
        </div>
      </div>
    </div>
  );
}
