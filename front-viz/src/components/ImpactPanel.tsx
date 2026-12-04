"use client";

import { LiveTwinState, TwinImpact } from "@/lib/twinClient";
import { STATIONS } from "@/lib/stations";

const EFFECT_STYLE: Record<TwinImpact["effect"], { label: string; cls: string }> = {
  blocked: { label: "Bloqué", cls: "bg-amber-100 text-amber-800" },
  starved: { label: "Famine", cls: "bg-orange-100 text-orange-800" },
  limited: { label: "Ralenti", cls: "bg-yellow-100 text-yellow-800" },
};

/**
 * Panne en cours et chaîne d'impact calculée par le moteur : quels postes se bloquent (amont)
 * ou tombent en famine (aval), et dans combien de minutes.
 */
export default function ImpactPanel({ state, onFocusStation }: { state: LiveTwinState | null; onFocusStation?: (id: string) => void }) {
  const faults = (state?.faults ?? []).filter((f) => f.status === "active");
  const impacts = state?.impacts ?? [];
  if (!state || state.source !== "live" || (faults.length === 0 && impacts.length === 0)) return null;
  const name = (id: string) => STATIONS.find((s) => s.id === id)?.name ?? id;
  const order = (id: string) => STATIONS.findIndex((s) => s.id === id);

  return (
    <section className="rounded-xl border border-red-300 bg-white p-4" aria-label="Panne en cours">
      <h2 className="text-sm font-semibold text-slate-900">Panne en cours et propagation</h2>
      {faults.map((f) => (
        <p key={f.id} className="mt-1 rounded-lg bg-red-50 px-3 py-1.5 text-xs text-red-800">
          <b>{f.station_name}</b> · {f.machine_label}
          {f.effect === "degraded"
            ? ` · cadence limitée à ${f.capacity_pct} %`
            : f.effect === "data"
              ? ` · ${f.mode_label} (mesures réelles ${f.dataset_short})`
              : " · poste arrêté"}
          {f.until_min != null ? ` jusqu'à la minute ${f.until_min}` : " jusqu'à réparation"} · depuis t = {f.started_at_min} min
        </p>
      ))}
      {impacts.length > 0 && (
        <ul className="mt-2 space-y-1">
          {[...impacts]
            .sort((a, b) => order(a.station) - order(b.station))
            .map((i) => (
              <li key={`${i.cause_station}-${i.station}`} className="flex items-start gap-2 text-xs">
                <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${EFFECT_STYLE[i.effect].cls}`}>
                  {EFFECT_STYLE[i.effect].label}
                </span>
                <button
                  type="button"
                  onClick={() => onFocusStation?.(i.station)}
                  className="text-left text-slate-700 hover:underline"
                  title={i.text}
                >
                  <b>{name(i.station)}</b>{" "}
                  {i.already ? "maintenant" : `dans ~${Math.round(i.eta_min)} min (t = ${i.at_min})`}
                  <span className="text-slate-500">
                    {" "}
                    · {i.effect === "blocked" ? "tampon aval" : "stock amont"} {Math.round(i.buffer_veh ?? 0)} véh
                  </span>
                </button>
              </li>
            ))}
        </ul>
      )}
      <p className="mt-2 text-[10px] text-slate-400">
        Échéances calculées par le jumeau : stock des tampons ÷ cadence. L&apos;amont se bloque quand les tampons sont pleins,
        l&apos;aval s&apos;arrête quand ils sont vides.
      </p>
    </section>
  );
}
