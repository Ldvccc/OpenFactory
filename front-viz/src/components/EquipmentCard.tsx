"use client";

import { EquipmentRef, TwinDataset } from "@/lib/twinClient";

/** Équipement de référence d'une machine : modèle réel, caractéristiques constructeur, sources. */
export function EquipmentCard({ equipment, dataset }: { equipment?: EquipmentRef; dataset?: TwinDataset | null }) {
  if (!equipment) return null;
  return (
    <div className="mb-1.5 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[11px]">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-semibold text-slate-800">{equipment.reference}</span>
        {dataset && <RealDataBadge dataset={dataset} />}
      </div>
      {equipment.specs.length > 0 && (
        <dl className="mt-1 grid grid-cols-1 gap-x-3 gap-y-0.5 sm:grid-cols-2">
          {equipment.specs.map((s) => (
            <div key={s.label} className="flex justify-between gap-2">
              <dt className="text-slate-500">{s.label}</dt>
              <dd className="text-right tabular-nums text-slate-800">
                {s.value} {s.unit}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {dataset && <p className="mt-1 text-slate-500">{dataset.note}</p>}
      {(equipment.sources.length > 0 || dataset) && (
        <p className="mt-1 text-[10px] text-slate-400">
          Sources :{" "}
          {equipment.sources.map((src, i) => (
            <span key={src.url}>
              {i > 0 && " · "}
              <a href={src.url} target="_blank" rel="noreferrer" className="underline hover:text-slate-600">
                {src.label}
              </a>
            </span>
          ))}
          {dataset && (
            <>
              {equipment.sources.length > 0 && " · "}
              <a href={dataset.url} target="_blank" rel="noreferrer" className="underline hover:text-slate-600">
                {dataset.short} ({dataset.license})
              </a>
            </>
          )}
        </p>
      )}
    </div>
  );
}

/** Pastille « signal réel » : la variable rejoue des mesures d'un jeu de données public. */
export function RealDataBadge({ dataset, small }: { dataset: TwinDataset; small?: boolean }) {
  return (
    <span
      className={`rounded bg-emerald-100 font-semibold uppercase text-emerald-800 ${small ? "px-1 text-[9px]" : "px-1.5 py-0.5 text-[10px]"}`}
      title={`Real measurements replayed: ${dataset.label} (${dataset.license}). ${dataset.citation}`}
    >
      real signal
    </span>
  );
}
