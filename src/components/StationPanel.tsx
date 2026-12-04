"use client";

import { STATIONS } from "@/lib/stations";
import { LiveTwinState } from "@/lib/twinClient";

interface Props {
  stationId: string | null;
  state: LiveTwinState | null;
}

const STATUS_LABEL: Record<string, string> = {
  ok: "Normal",
  warning: "Alerte",
  critical: "Critique",
  down: "Arrêté",
};

export default function StationPanel({ stationId, state }: Props) {
  if (!stationId) {
    return (
      <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-6 text-slate-400 text-sm">
        Sélectionnez un poste sur le synoptique pour afficher ses variables et ses KPI.
      </div>
    );
  }

  const station = STATIONS.find((s) => s.id === stationId);
  if (!station) return null;
  const live = state?.stations[stationId];

  const priority1 = station.variables.filter((v) => v.priority === 1);
  const priority2 = station.variables.filter((v) => v.priority === 2);

  return (
    <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-5 flex flex-col gap-4 max-h-[720px] overflow-y-auto">
      <div>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-100">
            {station.order}. {station.name}
          </h2>
          {station.isHeadline && (
            <span className="text-[10px] uppercase tracking-wide bg-amber-500/20 text-amber-400 px-2 py-1 rounded">
              Scénario phare
            </span>
          )}
        </div>
        <p className="text-xs text-slate-400 mt-1">{station.equipment}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 text-sm">
        <Stat label="Statut" value={STATUS_LABEL[live?.status ?? "ok"]} />
        <Stat label="Capacité" value={`${station.capacityVph} véh/h`} />
        <Stat
          label="Cadence actuelle"
          value={`${live?.throughputVph != null ? Math.round(live.throughputVph) : station.capacityVph} véh/h`}
        />
        <Stat
          label="Tampon de sortie"
          value={station.bufferMax ? `${live?.queue ?? station.bufferInitial} / ${station.bufferMax} véh` : "Sortie usine"}
        />
      </div>

      <section>
        <h3 className="text-xs uppercase tracking-wide text-slate-500 mb-2">Variables indispensables (P1)</h3>
        <VarTable vars={priority1} />
      </section>

      <section>
        <h3 className="text-xs uppercase tracking-wide text-slate-500 mb-2">Variables de réalisme (P2)</h3>
        <VarTable vars={priority2} />
      </section>

      {station.tor.length > 0 && (
        <section>
          <h3 className="text-xs uppercase tracking-wide text-slate-500 mb-2">Variables tout-ou-rien</h3>
          <ul className="text-xs text-slate-300 space-y-1">
            {station.tor.map((t) => (
              <li key={t.id} className="flex items-center justify-between border-b border-slate-800 py-1">
                <span>{t.label}</span>
                <span className={t.securite ? "text-red-400" : "text-slate-400"}>
                  {t.securite ? "sécurité" : t.gravite}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-slate-800/60 rounded-lg px-3 py-2">
      <div className="text-[10px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className="text-slate-100 font-medium">{value}</div>
    </div>
  );
}

function VarTable({ vars }: { vars: typeof STATIONS[number]["variables"] }) {
  if (vars.length === 0) return <p className="text-xs text-slate-600">—</p>;
  return (
    <table className="w-full text-xs">
      <thead>
        <tr className="text-slate-500 text-left">
          <th className="font-normal pb-1">Variable</th>
          <th className="font-normal pb-1">Nominal</th>
          <th className="font-normal pb-1">Alerte</th>
          <th className="font-normal pb-1">Critique</th>
        </tr>
      </thead>
      <tbody>
        {vars.map((v) => (
          <tr key={v.id} className="border-t border-slate-800">
            <td className="py-1 text-slate-200">
              {v.label}
              <div className="text-slate-600 font-mono text-[10px]">{v.id}</div>
            </td>
            <td className="py-1 text-slate-400">
              {v.nominal} {v.unit !== "-" ? v.unit : ""}
            </td>
            <td className="py-1 text-amber-400">{v.alerte}</td>
            <td className="py-1 text-red-400">{v.critique}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
