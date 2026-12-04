"use client";

import { STATIONS } from "@/lib/stations";
import { LiveTwinState } from "@/lib/twinClient";

const STATUS_COLOR: Record<string, string> = {
  ok: "#1e9e5a",
  warning: "#e8a200",
  critical: "#e24b2f",
  down: "#9a1f1f",
};

const CARD_W = 160;
const CARD_H = 110;
const GAP = 48;
const TOP = 70;

interface Props {
  state: LiveTwinState | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export default function FactorySynoptic({ state, selectedId, onSelect }: Props) {
  const width = STATIONS.length * CARD_W + (STATIONS.length - 1) * GAP + 80;
  const height = TOP + CARD_H + 140;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-auto"
      role="img"
      aria-label="Synoptique de la ligne d'assemblage, 6 postes"
    >
      <text x={40} y={32} className="fill-slate-100" fontSize={20} fontWeight={600}>
        Ligne d&apos;assemblage — Open Factory
      </text>
      <text x={40} y={52} className="fill-slate-400" fontSize={12}>
        {state?.source === "demo" ? "Mode démo (backend non détecté)" : "Connecté au jumeau"} · t = {state?.t ?? 0} min
      </text>

      {STATIONS.map((station, i) => {
        const x = 40 + i * (CARD_W + GAP);
        const y = TOP;
        const live = state?.stations[station.id];
        const status = live?.status ?? "ok";
        const color = STATUS_COLOR[status];
        const isSelected = selectedId === station.id;
        const buffer = live?.queue;
        const bufferMax = live?.bufferMax ?? station.bufferMax;
        const bufferPct = buffer != null && bufferMax ? Math.min(1, buffer / bufferMax) : null;

        return (
          <g key={station.id}>
            {/* Flèche vers le poste suivant */}
            {i < STATIONS.length - 1 && (
              <line
                x1={x + CARD_W}
                y1={y + CARD_H / 2}
                x2={x + CARD_W + GAP}
                y2={y + CARD_H / 2}
                stroke="#475569"
                strokeWidth={2}
                markerEnd="url(#arrow)"
              />
            )}

            {/* Carte du poste */}
            <g
              onClick={() => onSelect(station.id)}
              className="cursor-pointer"
              tabIndex={0}
              role="button"
              aria-pressed={isSelected}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") onSelect(station.id);
              }}
            >
              <rect
                x={x}
                y={y}
                width={CARD_W}
                height={CARD_H}
                rx={10}
                fill="#1e293b"
                stroke={isSelected ? "#60a5fa" : color}
                strokeWidth={isSelected ? 3 : 2}
              />
              <circle cx={x + 16} cy={y + 18} r={6} fill={color} />
              {station.isBottleneck && (
                <text x={x + CARD_W - 10} y={y + 22} textAnchor="end" fontSize={10} className="fill-amber-400">
                  GOULOT
                </text>
              )}
              <text x={x + 30} y={y + 22} fontSize={13} fontWeight={600} className="fill-slate-100">
                {station.order}. {station.name.length > 16 ? station.name.slice(0, 15) + "…" : station.name}
              </text>
              <text x={x + 16} y={y + 42} fontSize={11} className="fill-slate-400">
                {live?.throughputVph != null ? Math.round(live.throughputVph) : station.capacityVph} / {station.capacityVph} véh/h
              </text>

              {/* Jauge de tampon de sortie */}
              {bufferMax ? (
                <>
                  <text x={x + 16} y={y + 60} fontSize={10} className="fill-slate-500">
                    Tampon sortie
                  </text>
                  <rect x={x + 16} y={y + 66} width={CARD_W - 32} height={8} rx={4} fill="#334155" />
                  <rect
                    x={x + 16}
                    y={y + 66}
                    width={(CARD_W - 32) * (bufferPct ?? 0)}
                    height={8}
                    rx={4}
                    fill={bufferPct != null && bufferPct < 0.2 ? "#e24b2f" : "#3b82f6"}
                  />
                  <text x={x + 16} y={y + 90} fontSize={10} className="fill-slate-400">
                    {buffer ?? station.bufferInitial} / {bufferMax} véh
                  </text>
                </>
              ) : (
                <text x={x + 16} y={y + 70} fontSize={10} className="fill-slate-500">
                  Sortie usine
                </text>
              )}
            </g>
          </g>
        );
      })}

      <defs>
        <marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 Z" fill="#475569" />
        </marker>
      </defs>
    </svg>
  );
}
