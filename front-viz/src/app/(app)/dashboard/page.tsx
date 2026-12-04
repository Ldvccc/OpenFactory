"use client";

import Link from "next/link";
import { Card, Chip, EmptyState, PageHeader, PixelSpark } from "@/components/ui";
import { AgentAvatar, PixelIcon } from "@/components/shell/Pixel";
import { useTwinData } from "@/lib/TwinProvider";
import { STATIONS } from "@/lib/stations";
import { formatEuro, INCIDENT_LABEL, RISK_LABEL } from "@/lib/status";
import type { LiveStationState } from "@/lib/twinClient";

export default function DashboardPage() {
  const { state, events, history } = useTwinData();
  const k = state?.kpis;
  const live = state?.source === "live";
  const pending = [...(state?.decisions ?? [])].reverse().find((d) => d.status === "pending_approval");
  const alerts = (state?.incidents ?? []).filter((i) => i.status !== "resolved");
  const agentEvents = events.filter((e) => e.type === "agent_log").slice(-5).reverse();

  return (
    <div className="pb-10">
      <PageHeader eyebrow="Vue d'ensemble" title="Dashboard">
        <Chip tone={live ? "acid" : "warn"}>
          <span className={`size-1.5 ${live ? "bg-acid-deep" : "bg-amber-600"}`} />
          {live ? "Jumeau en direct" : "Mode démo"}
        </Chip>
        {state?.scenario?.id && <Chip>scénario {state.scenario.id}</Chip>}
      </PageHeader>

      <div className="grid grid-cols-2 gap-4 px-8 xl:grid-cols-4">
        <Kpi label="Cadence" value={k ? `${Math.round(k.throughputPerHour)}` : "–"} unit={`/ ${k?.nominalPerHour ?? 60} véh/h`}>
          <PixelSpark values={history} max={(k?.nominalPerHour ?? 60) * 1.2} className="text-ink" />
        </Kpi>
        <Kpi label="Véhicules conformes" value={k ? `${k.carsOk}` : "–"} unit="véh" note={k ? `${k.defectRate.toFixed(1)} % de défauts` : undefined} />
        <Kpi label="Retard sur le plan" value={k ? `${k.delayVsPlanCars > 0 ? "−" : ""}${Math.abs(Math.round(k.delayVsPlanCars))}` : "–"} unit="véh" warn={!!k && k.delayVsPlanCars > 0} />
        <Kpi label="Pertes depuis l'incident" value={k ? formatEuro(k.lossSinceOpenIncident) : "–"} warn={!!k && k.lossSinceOpenIncident > 0} note={k ? `cumul ${formatEuro(k.totalCost)}` : undefined} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 px-8 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card
          title="Usine · ligne d'assemblage"
          action={<Link href="/supervision" className="font-mono text-[11px] text-muted hover:text-ink">Ouvrir la supervision →</Link>}
          bodyClassName="p-0"
        >
          <div className="pixel-grid relative grid h-[300px] place-items-center overflow-hidden">
            <div className="flex flex-col items-center gap-3 text-center">
              <span className="grid size-14 place-items-center rounded-2xl bg-white text-ink shadow-sm ring-1 ring-line">
                <PixelIcon name="cube" size={26} />
              </span>
              <p className="font-pixel text-sm tracking-wide">MODÈLE 3D DE L&apos;USINE</p>
              <p className="max-w-xs text-xs text-muted">Emplacement réservé : la maquette 3D de Matthieu viendra ici. La vue 3D actuelle est dans Supervision.</p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-px border-t border-line bg-line sm:grid-cols-6">
            {STATIONS.map((s) => (
              <StationTile key={s.id} name={s.name} order={s.order} st={state?.stations[s.id]} />
            ))}
          </div>
        </Card>

        <div className="flex flex-col gap-4">
          <Card title="Décision en attente" action={pending && <Chip tone="warn">validation humaine</Chip>}>
            {pending ? (
              <div className="flex flex-col gap-3">
                <p className="text-[15px] font-medium leading-snug">Option {pending.chosen}</p>
                <p className="line-clamp-3 text-sm text-muted">{pending.rationale}</p>
                <div className="flex items-center justify-between gap-3">
                  <Chip tone={pending.risk === "low" ? "ok" : "warn"}>risque {RISK_LABEL[pending.risk] ?? pending.risk}</Chip>
                  <Link href="/supervision" className="shrink-0 whitespace-nowrap rounded-xl bg-ink px-3.5 py-2 text-sm font-medium text-white hover:bg-ink-soft">
                    Examiner et valider
                  </Link>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3 py-2 text-sm text-muted">
                <span className="grid size-9 place-items-center rounded-xl bg-acid/30 text-acid-deep">
                  <PixelIcon name="check" size={16} />
                </span>
                Rien à valider pour l&apos;instant.
              </div>
            )}
          </Card>

          <Card title="Alertes ouvertes" action={<Link href="/agents" className="font-mono text-[11px] text-muted hover:text-ink">Tout voir →</Link>}>
            {alerts.length === 0 ? (
              <EmptyState>Aucune alerte. La ligne tourne.</EmptyState>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {alerts.slice(0, 4).map((a) => (
                  <li key={a.id} className="flex items-start gap-3">
                    <span className={`mt-1.5 size-2 shrink-0 ${a.type === "breakdown" ? "bg-red-500" : "bg-amber-500"}`} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{(a.details.title as string) ?? INCIDENT_LABEL[a.type] ?? a.type}</p>
                      <p className="font-mono text-[11px] text-muted">
                        {INCIDENT_LABEL[a.type] ?? a.type} · {a.details.station ?? "ligne"} · t={a.t_open}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <div className="mt-4 px-8">
        <Card title="Activité des agents" action={<Link href="/agents" className="font-mono text-[11px] text-muted hover:text-ink">Journal complet →</Link>}>
          {agentEvents.length === 0 ? (
            <EmptyState>Les agents attendent le prochain événement du jumeau.</EmptyState>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {agentEvents.map((e) => (
                <li key={e.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                  <AgentAvatar seed={e.agent ?? "agent"} size={30} />
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-[11px] text-muted">
                      {e.agent === "astreinte" ? "Astreinte" : "Agent OpenClaw"} · {e.step ?? e.type} · t={e.t}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-sm">{e.text}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function Kpi({ label, value, unit, note, warn, children }: { label: string; value: string; unit?: string; note?: string; warn?: boolean; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col rounded-2xl border border-line bg-white px-5 pb-4 pt-4 shadow-[0_1px_2px_rgb(23_21_15/0.04)]">
      <p className="eyebrow">{label}</p>
      <p className={`mt-3 text-[30px] font-semibold leading-none tracking-tight tabular-nums ${warn ? "text-ember" : ""}`}>
        {value}
        {unit && <span className="ml-1.5 text-sm font-normal text-muted">{unit}</span>}
      </p>
      <div className="mt-3 min-h-6">{children ?? (note && <p className="font-mono text-[11px] text-muted">{note}</p>)}</div>
    </div>
  );
}

const ANDON: Record<string, string> = { green: "bg-emerald-500", orange: "bg-amber-500", red: "bg-red-500", blue: "bg-slate-400" };
const STATUS_ANDON: Record<string, string> = { ok: "bg-emerald-500", warning: "bg-amber-500", critical: "bg-red-500", down: "bg-red-500" };

function StationTile({ name, order, st }: { name: string; order: number; st?: LiveStationState }) {
  const dot = (st?.andon && ANDON[st.andon]) ?? (st ? STATUS_ANDON[st.status] : "bg-slate-300");
  return (
    <div className="bg-white px-3.5 py-3">
      <div className="flex items-center gap-2">
        <span className={`size-2 ${dot}`} />
        <span className="font-mono text-[10px] text-muted">{String(order).padStart(2, "0")}</span>
      </div>
      <p className="mt-1.5 truncate text-[13px] font-medium">{name}</p>
      <p className="font-mono text-[11px] text-muted tabular-nums">{st ? `${Math.round(st.throughputVph)} véh/h` : "–"}</p>
    </div>
  );
}
