"use client";

// Journal des agents en timeline chronologique : événements du jumeau (GET /api/v1/events) et du
// service ops (GET /events), fusionnés par ordre de réception. Chaque ligne indique l'acteur, le
// destinataire quand l'événement le précise, et si le rôle est déduit. En mode démo seulement,
// un scénario d'illustration (marqué « Illustratif ») montre l'enchaînement attendu.

import { useEffect, useMemo, useRef, useState } from "react";
import { TwinEvent } from "@/lib/twinClient";
import { OpsEvent } from "@/lib/opsClient";
import { Actor, ACTORS, ILLUSTRATIVE_TIMELINE, opsEventToItem, TimelineItem, twinEventToItem } from "@/lib/agents";
import SourceBadge from "./SourceBadge";
import { IconChevronRight } from "./icons";

// Styles des auteurs de messages (repris par la fiche poste).
export const AGENT_STYLE: Record<string, { label: string; dot: string; bubble: string }> = {
  openclaw: { label: "Agent OpenClaw", dot: "bg-lime-500", bubble: "border-lime-200 bg-lime-50/60" },
  astreinte: { label: "Astreinte", dot: "bg-slate-700", bubble: "border-slate-300 bg-white" },
};

type Filter = "all" | Actor;
const FILTERS: Filter[] = ["all", "B", "C", "A", "twin", "human", "hardware"];

interface Props {
  events: TwinEvent[];
  opsEvents: OpsEvent[];
  connected: boolean;
}

export default function AgentJournal({ events, opsEvents, connected }: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);

  const items = useMemo<TimelineItem[]>(() => {
    if (!connected) return ILLUSTRATIVE_TIMELINE.map((it, i) => ({ ...it, receivedAt: 0, order: i }));
    const twin = events.map((e, i) => twinEventToItem(e, i));
    const ops = opsEvents.map((e, i) => opsEventToItem(e, 100000 + i)).filter((x): x is TimelineItem => !!x);
    // Ordre de réception, puis ordre propre à chaque journal.
    return [...twin, ...ops].sort((a, b) => a.receivedAt - b.receivedAt || a.order - b.order);
  }, [events, opsEvents, connected]);

  const visible = filter === "all" ? items : items.filter((it) => it.actor === filter || it.to === filter);

  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [visible.length, filter]);

  return (
    <section className="flex min-h-[180px] flex-1 flex-col border border-slate-200 bg-white" aria-label="Journal des agents">
      <header className="flex flex-col gap-2 border-b border-slate-100 px-3 py-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Timeline des échanges</h2>
          <span className="font-mono text-[9px] uppercase text-slate-400">jumeau + service ops</span>
        </div>
        <div className="flex flex-wrap gap-1">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`inline-flex items-center gap-1 border px-1.5 py-0.5 text-[10px] ${
                filter === f ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {f !== "all" && <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: ACTORS[f].color }} />}
              {f === "all" ? "Tout" : ACTORS[f].short}
            </button>
          ))}
        </div>
        {!connected && (
          <p className="text-[10px] text-amber-800">
            Mode démo : enchaînement d&apos;illustration, aucun échange réel. En mode connecté, seuls les événements reçus sont affichés.
          </p>
        )}
      </header>

      <div
        ref={scrollRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
        className="min-h-0 flex-1 overflow-y-auto px-3 py-2"
      >
        {visible.length === 0 ? (
          <p className="text-xs text-slate-500">Aucun événement pour l&apos;instant.</p>
        ) : (
          <ol className="relative border-l border-slate-200 pl-3">
            {visible.map((it) => (
              <TimelineRow key={it.key} it={it} />
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

const TONE: Record<TimelineItem["tone"], string> = {
  info: "text-slate-700",
  warn: "text-amber-800",
  alert: "text-red-700",
  ok: "text-emerald-800",
};

function TimelineRow({ it }: { it: TimelineItem }) {
  const a = ACTORS[it.actor];
  return (
    <li className="relative mb-2 last:mb-0">
      <span className="absolute -left-[17px] top-1 h-2 w-2 rounded-full ring-2 ring-white" style={{ backgroundColor: a.color }} />
      <div className="flex flex-wrap items-center gap-1 text-[10px]">
        <span className="font-semibold" style={{ color: a.color }}>
          {a.short}
        </span>
        {it.to && (
          <>
            <IconChevronRight className="size-3 text-slate-400" />
            <span className="font-semibold" style={{ color: ACTORS[it.to].color }}>
              {ACTORS[it.to].short}
            </span>
          </>
        )}
        <span className="text-slate-400">· {it.title}</span>
        {it.deduced && (
          <span className="text-[9px] uppercase text-slate-400" title="Le jumeau n'enregistre pas l'auteur : rôle déduit de l'étape">
            rôle déduit
          </span>
        )}
        <span className="ml-auto tabular-nums text-slate-400">{it.time}</span>
      </div>
      <p className={`text-[11px] leading-snug ${TONE[it.tone]}`}>{it.text}</p>
      {it.source !== "simulation" && <SourceBadge source={it.source === "ops" ? "ops" : "illustrative"} className="mt-0.5" />}
    </li>
  );
}
