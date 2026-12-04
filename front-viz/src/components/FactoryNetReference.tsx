"use client";

// Référence réelle rejouée (FactoryNet / AURSAD) : un cycle sain et un cycle anormal enregistrés
// sur un robot réel. Affichés à côté de la machine pour comparaison visuelle uniquement : ce ne sont
// PAS des mesures de cette usine et elles n'alimentent aucune décision de production.

import { useEffect, useState } from "react";
import TimeSeriesChart from "./TimeSeriesChart";

interface Episode {
  id: string;
  label: string;
  healthy: boolean;
  signals: Record<string, [number, number][]>;
}

interface Reference {
  dataset: string;
  subset: string;
  robot: string;
  task: string;
  license: string;
  url: string;
  citation: string;
  units: Record<string, string>;
  labels: Record<string, string>;
  episodes: Episode[];
}

export default function FactoryNetReference({ subset }: { subset: "aursad" }) {
  const [ref, setRef] = useState<Reference | null | "error">(null);
  const [cursor, setCursor] = useState(0);

  useEffect(() => {
    let active = true;
    fetch(`/factorynet/${subset}-screwdriving.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: Reference) => active && setRef(d))
      .catch(() => active && setRef("error"));
    return () => {
      active = false;
    };
  }, [subset]);

  // Curseur de relecture : parcourt le cycle en boucle (environ 12 s réelles).
  useEffect(() => {
    if (!ref || ref === "error") return;
    const start = performance.now();
    const id = setInterval(() => setCursor(((performance.now() - start) / 12000) % 1), 120);
    return () => clearInterval(id);
  }, [ref]);

  if (ref === null) return <div className="h-24 animate-pulse bg-slate-100" />;
  if (ref === "error") return <p className="text-xs text-slate-500">Référence FactoryNet N/A (fichier absent).</p>;

  const healthy = ref.episodes.find((e) => e.healthy);
  const faulty = ref.episodes.find((e) => !e.healthy);
  const duration = Math.max(...ref.episodes.flatMap((e) => Object.values(e.signals).flatMap((s) => s.map((p) => p[0]))));
  const cursorX = cursor * duration;

  const chart = (signal: string) => {
    const series = [
      healthy && { label: `${healthy.label} (${healthy.id})`, color: "#16a34a", points: toPts(healthy.signals[signal]) },
      faulty && { label: `${faulty.label} (${faulty.id})`, color: "#dc2626", points: toPts(faulty.signals[signal]) },
    ].filter(Boolean) as { label: string; color: string; points: { x: number; y: number }[] }[];
    return <TimeSeriesChart series={series} unit={ref.units[signal]} xLabel="s" cursorX={cursorX} height={88} />;
  };

  return (
    <div className="space-y-2 border border-violet-200 bg-violet-50/40 p-2.5">
      <p className="text-[11px] leading-snug text-violet-950">
        Enregistrements <b>réels historiques rejoués</b> ({ref.robot}, {ref.task}). Référence de comportement d&apos;un
        bras robotisé, <b>pas une mesure de cette usine</b> ; aucune décision n&apos;en dépend.
      </p>
      <div className="flex flex-wrap gap-3 text-[10px]">
        {healthy && <Legend color="#16a34a" text={`Sain : ${healthy.label} · ${healthy.id}`} />}
        {faulty && <Legend color="#dc2626" text={`Anomalie : ${faulty.label} · ${faulty.id}`} />}
      </div>
      {Object.keys(ref.labels).map((signal) => (
        <div key={signal}>
          <div className="text-[11px] text-slate-700">{ref.labels[signal]}</div>
          {chart(signal)}
        </div>
      ))}
      <p className="text-[10px] leading-snug text-slate-500">
        Source :{" "}
        <a href={ref.url} target="_blank" rel="noreferrer" className="underline">
          {ref.dataset}
        </a>{" "}
        · sous-ensemble {ref.subset} · licence {ref.license} · {ref.citation}
      </p>
    </div>
  );
}

function toPts(s: [number, number][] | undefined) {
  return (s ?? []).map(([x, y]) => ({ x, y }));
}

function Legend({ color, text }: { color: string; text: string }) {
  return (
    <span className="flex items-center gap-1 text-slate-600">
      <span className="h-0.5 w-3" style={{ backgroundColor: color }} />
      {text}
    </span>
  );
}
