"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Legend, LineChart, Meter } from "@/components/charts";
import { AgentAvatar, PixelIcon } from "@/components/shell/Pixel";
import { Card, Chip, EmptyState, PageHeader } from "@/components/ui";
import { useTwinData } from "@/lib/TwinProvider";
import { STATIONS } from "@/lib/stations";
import { formatEuro, RISK_LABEL } from "@/lib/status";
import { reasonLabel, STATUS_LABEL } from "@/lib/labels";

// World-class OEE reference: 90 % availability x 95 % performance x 99.9 % quality (Nakajima, TPM).
const WORLD_CLASS_OEE = 85;

type ChartMode = "cadence" | "production" | "trs";

export default function DashboardPage() {
  const { state, raw, samples, events } = useTwinData();
  const [mode, setMode] = useState<ChartMode>("cadence");
  const k = raw?.kpis ?? {};
  const live = state?.source === "live";
  const stations: Record<string, unknown>[] = raw?.stations ?? [];
  const names: Record<string, string> = Object.fromEntries(stations.map((s) => [String(s.id), String(s.name)]));

  // OEE decomposition (indicative): availability = mean station availability, performance = output / target,
  // quality = first-pass rate. The headline OEE is the twin's own figure.
  const availability = stations.length ? avg(stations.map((s) => Number(s.availability_pct ?? 100))) : null;
  const performance = k.target_rate_vph ? Math.min(100, (100 * (k.throughput_vph ?? 0)) / k.target_rate_vph) : null;
  const quality = state ? 100 - (state.kpis.defectRate ?? 0) : null;

  // Reliability over the current run, from the twin's alarms (opened / closed minutes).
  const reliability = useMemo(() => {
    const inc = state?.incidents ?? [];
    const closed = inc.filter((i) => i.t_closed != null);
    const mttr = closed.length ? avg(closed.map((i) => (i.t_closed as number) - i.t_open)) : null;
    const elapsed = state?.t ?? 0;
    const mtbf = inc.length ? elapsed / inc.length : null;
    return { mttr, mtbf, count: inc.length, open: inc.filter((i) => i.status !== "resolved").length };
  }, [state?.incidents, state?.t]);

  const pending = [...(state?.decisions ?? [])].reverse().find((d) => d.status === "pending_approval");
  const agentEvents = events.filter((e) => e.type === "agent_log").slice(-4).reverse();
  const xs = samples.map((s) => s.t);
  const clock = state?.clock;
  const emptyText = !live
    ? "Twin offline: start the backend to see the chart."
    : clock?.paused || (state?.t ?? 0) >= 480
      ? "Clock stopped: resume it or inject a scenario from the Console to draw the chart."
      : "The chart is drawn minute by minute…";

  return (
    <div className="pb-12">
      <PageHeader eyebrow="Shift performance · 480 min shift" title="Performance">
        <Chip tone={live ? "acid" : "warn"}>
          <span className={`size-1.5 ${live ? "bg-acid" : "bg-amber-500"}`} />
          {live ? "Twin live" : state ? "Twin unreachable · last values" : "Twin unreachable"}
        </Chip>
        {state?.scenario?.id && <Chip>scenario {state.scenario.id}{state.scenario.active ? "" : " · resolved"}</Chip>}
      </PageHeader>

      <LineStatus raw={raw} pendingDecision={!!pending} />

      <div className="mx-8 grid grid-cols-2 border border-line bg-white lg:grid-cols-5">
        <Big help="Share of the planned time spent producing good vehicles" label="OEE" value={k.oee_pct != null ? `${k.oee_pct.toFixed(1)} %` : "–"} note={`world class benchmark ${WORLD_CLASS_OEE} %`} warn={k.oee_pct != null && k.oee_pct < 65} />
        <Big help="Vehicles built so far against the shift plan" label="Production / plan" value={k.vehicles_produced != null ? `${Math.round(k.vehicles_produced)}` : "–"} unit={k.reference_veh != null ? `/ ${Math.round(k.reference_veh)} veh` : undefined} note={k.delta_veh != null ? `gap ${k.delta_veh > 0 ? "+" : ""}${Math.round(k.delta_veh)} veh` : undefined} warn={(k.delta_veh ?? 0) < 0} />
        <Big help="Value of the vehicles not built because of incidents" label="Value lost" value={k.lost_value_eur != null ? formatEuro(k.lost_value_eur) : "–"} note={k.cumulated_cost_eur != null ? `cumulated cost ${formatEuro(k.cumulated_cost_eur)}` : undefined} warn={(k.lost_value_eur ?? 0) > 0} />
        <Big help="Mean time to repair: how long an alarm lasts on average" label="MTTR" value={reliability.mttr != null ? `${reliability.mttr.toFixed(0)} min` : "–"} note={`${reliability.count} alarm${reliability.count > 1 ? "s" : ""} this run`} />
        <Big help="Vehicles per hour leaving the line right now" label="Rate" value={k.throughput_vph != null ? `${Math.round(k.throughput_vph)}` : "–"} unit={`/ ${k.target_rate_vph ?? 60} veh/h`} note={`takt ${k.target_rate_vph ? Math.round(3600 / k.target_rate_vph) : 60} s`} last />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 px-8 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card
          title="Line analytics"
          action={
            <div className="flex border border-line font-mono text-[11px]">
              {(["cadence", "production", "trs"] as const).map((m) => (
                <button key={m} type="button" onClick={() => setMode(m)} className={`px-2.5 py-1 ${mode === m ? "bg-slate-200 text-ink" : "text-muted hover:text-ink"}`}>
                  {m === "cadence" ? "Rate" : m === "production" ? "Production vs plan" : "OEE"}
                </button>
              ))}
            </div>
          }
        >
          {mode === "cadence" && (
            <>
              <LineChart emptyText={emptyText} xs={xs} yMin={0} yMax={Math.max(80, ...samples.map((s) => s.vph))} series={[
                { label: "Actual rate", values: samples.map((s) => s.vph), color: "var(--color-ink)", area: true },
                { label: "Cible", values: samples.map(() => k.target_rate_vph ?? 60), color: "var(--color-muted)", dashed: true },
              ]} />
              <Legend items={[{ label: "actual rate (veh/h)", color: "var(--color-ink)" }, { label: "target", color: "var(--color-muted)", dashed: true }]} />
            </>
          )}
          {mode === "production" && (
            <>
              <LineChart emptyText={emptyText} xs={xs} yMin={0} series={[
                { label: "Produced", values: samples.map((s) => s.produced), color: "var(--color-acid)", area: true },
                { label: "Reference", values: samples.map((s) => s.reference), color: "var(--color-muted)", dashed: true },
              ]} />
              <Legend items={[{ label: "vehicles produced", color: "var(--color-acid)" }, { label: "plan reference", color: "var(--color-muted)", dashed: true }]} />
            </>
          )}
          {mode === "trs" && (
            <>
              <LineChart emptyText={emptyText} xs={xs} yMin={40} yMax={100} unit="%" series={[
                { label: "TRS", values: samples.map((s) => s.oee), color: "var(--color-acid)", area: true },
                { label: "World class", values: samples.map(() => WORLD_CLASS_OEE), color: "var(--color-muted)", dashed: true },
              ]} />
              <Legend items={[{ label: "Twin OEE", color: "var(--color-acid)" }, { label: `world class ${WORLD_CLASS_OEE} %`, color: "var(--color-muted)", dashed: true }]} />
            </>
          )}
        </Card>

        <div className="flex flex-col gap-4">
          <Card title="OEE breakdown">
            <div className="flex flex-col gap-4">
              <Meter label="Availability" value={availability} bench={90} benchLabel="benchmark 90 %" />
              <Meter label="Performance" value={performance} bench={95} benchLabel="benchmark 95 %" />
              <Meter label="Quality (first pass yield)" value={quality} bench={99.9} benchLabel="benchmark 99.9 %" />
              <p className="font-mono text-[10.5px] leading-relaxed text-muted">
                OEE = A × P × Q. World class benchmarks (TPM, Nakajima): 90 × 95 × 99.9 ≈ 85 %. Average station availability, indicative.
              </p>
            </div>
          </Card>
          <Card title="Reliability">
            <div className="grid grid-cols-2 gap-px bg-line">
              <Mini label="MTTR" value={reliability.mttr != null ? `${reliability.mttr.toFixed(0)} min` : "–"} />
              <Mini label="MTBF" value={reliability.mtbf != null ? `${reliability.mtbf.toFixed(0)} min` : "–"} />
              <Mini label="Open alarms" value={String(reliability.open)} warn={reliability.open > 0} />
              <Mini label="Cost / vehicle lost" value={k.vehicle_value_eur != null ? formatEuro(k.vehicle_value_eur) : "–"} />
            </div>
          </Card>
        </div>
      </div>

      <div className="mt-4 px-8">
        <Card title="Line stations" action={<Link href="/supervision" className="font-mono text-[11px] text-muted hover:text-ink">Open the line synoptic →</Link>} bodyClassName="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="eyebrow border-b border-line !text-[10px]">
                  {["Station", "Status", "Throughput", "Load", "Availability", "Health", "Output buffer", "Cause"].map((h) => (
                    <th key={h} className="px-5 py-2.5 font-normal">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(stations.length ? stations : STATIONS.map((s) => ({ id: s.id, name: s.name }))).map((s) => (
                  <StationRow key={String(s.id)} s={s} names={names} />
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 px-8 xl:grid-cols-2">
        <Card title="Pending decision" action={pending && <Chip tone="warn">human approval</Chip>}>
          {pending ? (
            <div className="flex flex-col gap-3">
              <p className="text-[15px] font-medium">Option {pending.chosen}</p>
              <p className="line-clamp-3 text-[13px] text-ink-soft">{pending.rationale}</p>
              <div className="flex items-center justify-between gap-3">
                <Chip tone={pending.risk === "low" ? "ok" : "warn"}>risk {RISK_LABEL[pending.risk] ?? pending.risk}</Chip>
                <Link href="/supervision" className="shrink-0 whitespace-nowrap bg-acid px-3.5 py-2 text-[13px] font-medium text-on-acid hover:bg-acid/85">
                  Review and approve
                </Link>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 py-2 text-[13px] text-muted">
              <PixelIcon name="check" size={16} className="text-acid" /> Nothing to approve right now.
            </div>
          )}
        </Card>
        <Card title="Agent activity" action={<Link href="/copilot" className="font-mono text-[11px] text-muted hover:text-ink">Ask the copilot →</Link>}>
          {agentEvents.length === 0 ? (
            <EmptyState>The agents are waiting for the next twin event.</EmptyState>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {agentEvents.map((e) => (
                <li key={e.id} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
                  <AgentAvatar seed={e.agent ?? "agent"} size={24} />
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-[10.5px] text-muted">{e.step ?? e.type} · t={e.t}</p>
                    <p className="line-clamp-2 text-[13px]">{e.text}</p>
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

function avg(xs: number[]) {
  return xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
}

function Big({ label, help, value, unit, note, warn, last }: { label: string; help?: string; value: string; unit?: string; note?: string; warn?: boolean; last?: boolean }) {
  return (
    <div className={`border-b border-line px-5 py-4 lg:border-b-0 ${last ? "" : "border-r"}`} title={help}>
      <p className="eyebrow !text-[10px]">{label}</p>
      {help && <p className="mt-1 text-[11.5px] leading-snug text-muted">{help}</p>}
      <p className={`mt-2.5 text-[28px] font-light leading-none tracking-tight tabular-nums ${warn ? "text-ember" : ""}`}>
        {value}
        {unit && <span className="ml-1.5 text-[13px] font-normal text-muted">{unit}</span>}
      </p>
      {note && <p className="mt-2 font-mono text-[10.5px] text-muted">{note}</p>}
    </div>
  );
}

/** One sentence on the line, in plain words, with the next useful action. */
function LineStatus({ raw, pendingDecision }: { raw: Record<string, any> | null; pendingDecision: boolean }) { // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!raw?.stations) return null;
  const stations: Record<string, any>[] = raw.stations; // eslint-disable-line @typescript-eslint/no-explicit-any
  const names: Record<string, string> = Object.fromEntries(stations.map((s) => [s.id, s.name]));
  const k = raw.kpis ?? {};
  const unacked: number = raw.alarm_counts?.unacknowledged ?? 0;
  const down = stations.filter((s) => s.down_reason || s.interlock);
  const troubled = stations.filter((s) => !s.down_reason && !s.interlock && (s.status === "warning" || s.status === "critical"));
  const starved = stations.filter((s) => s.flow_state === "starved" || s.flow_state === "blocked");
  const ended = (raw.clock?.sim_minute ?? 0) >= (raw.clock?.shift_duration_min ?? 480);
  let tone: "ok" | "warn" | "bad" = "ok";
  let headline = "The line is running normally.";
  if (down.length) {
    tone = "bad";
    const s = down[0];
    const why = s.interlock ? (s.interlock.kind === "safety" ? "a safety fault" : "a PLC interlock") : (REASON_TEXT[s.down_reason] ?? "a stop");
    headline = `The line is stopped: ${s.name} is down (${why})` + (starved.length ? `, ${starved.length} other station${starved.length > 1 ? "s are" : " is"} waiting.` : ".");
  } else if (troubled.length) {
    tone = "warn";
    headline = `The line is running, but ${troubled.map((s) => s.name).join(", ")} ${troubled.length > 1 ? "need" : "needs"} attention.`;
  } else if (raw.clock?.on_break) {
    headline = "Shift break: production is paused.";
  } else if (ended) {
    headline = "The shift is over.";
  } else if (raw.clock?.paused) {
    headline = "The clock is paused.";
  }
  const delta = k.delta_veh ?? 0;
  const facts = [
    `${Math.round(k.vehicles_produced ?? 0)} of ${Math.round(k.reference_veh ?? 0)} planned vehicles built`,
    delta < -0.5 ? `${Math.round(-delta)} behind plan` : "on plan",
    (k.lost_value_eur ?? 0) > 0 ? `${formatEuro(k.lost_value_eur)} lost` : null,
    unacked ? `${unacked} alarm${unacked > 1 ? "s" : ""} to acknowledge` : null,
  ].filter(Boolean);
  const bar = { ok: "border-l-emerald-500", warn: "border-l-amber-500", bad: "border-l-red-600" }[tone];
  return (
    <section className={`mx-8 mb-4 flex flex-wrap items-center justify-between gap-4 border border-l-4 border-line bg-white px-5 py-4 ${bar}`}>
      <div>
        <p className="eyebrow !text-[10px]">Line status now</p>
        <p className="mt-1 text-[18px] font-medium leading-snug">{headline}</p>
        <p className="mt-1 text-[13px] text-muted">{facts.join(" · ")}.</p>
        {down.length > 0 && starved.length > 0 && (
          <p className="mt-0.5 text-[12px] text-muted">Waiting: {starved.map((s) => s.name).join(", ")} (no parts or no room, because of {names[down[0].id]}).</p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Link href="/supervision" className="border border-line bg-white px-3.5 py-2 text-[13px] font-medium hover:border-ink/40">See the line →</Link>
        {unacked > 0 && (
          <Link href="/alarms" className="bg-red-600 px-3.5 py-2 text-[13px] font-medium text-white hover:bg-red-700">Acknowledge alarms ({unacked})</Link>
        )}
        {pendingDecision && (
          <Link href="/supervision" className="bg-acid px-3.5 py-2 text-[13px] font-medium text-on-acid hover:bg-acid/85">Review the decision</Link>
        )}
      </div>
    </section>
  );
}

const REASON_TEXT: Record<string, string> = { breakdown: "breakdown", repair: "under repair", maintenance: "preventive maintenance", stop: "stopped by the operator" };

function Mini({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="bg-white px-3 py-3">
      <p className="eyebrow !text-[10px]">{label}</p>
      <p className={`mt-1.5 font-mono text-[17px] tabular-nums ${warn ? "text-ember" : ""}`}>{value}</p>
    </div>
  );
}

const ANDON: Record<string, string> = { green: "bg-emerald-500", orange: "bg-amber-500", red: "bg-red-500", blue: "bg-slate-500" };

function StationRow({ s, names }: { s: Record<string, unknown>; names: Record<string, string> }) {
  const pct = (v: unknown) => (typeof v === "number" ? `${v.toFixed(0)} %` : "–");
  const by = (id: unknown) => names[String(id)] ?? String(id);
  const cause = s.down_reason
    ? reasonLabel(String(s.down_reason))
    : s.blocked_by
      ? `blocked by ${by(s.blocked_by)}`
      : s.starved_by
        ? `starved (${by(s.starved_by)})`
        : reasonLabel(s.reason as string | null);
  const status = String(s.status ?? "–");
  const tone = status === "normal" ? "ok" : status === "warning" ? "warn" : status === "–" ? "neutral" : "bad";
  const health = typeof s.health_pct === "number" ? s.health_pct : null;
  return (
    <tr className="border-b border-line/70 last:border-0 hover:bg-slate-50">
      <td className="px-5 py-2.5">
        <span className="flex items-center gap-2.5">
          <span className={`size-2 ${ANDON[String(s.andon)] ?? "bg-slate-400"}`} />
          {String(s.name ?? s.id)}
        </span>
      </td>
      <td className="px-5 py-2.5"><Chip tone={tone}>{STATUS_LABEL[status] ?? status}</Chip></td>
      <td className="px-5 py-2.5 font-mono tabular-nums">{typeof s.throughput_vph === "number" ? `${s.throughput_vph.toFixed(0)} veh/h` : "–"}</td>
      <td className="px-5 py-2.5 font-mono tabular-nums">{pct(s.load_pct)}</td>
      <td className="px-5 py-2.5 font-mono tabular-nums">{pct(s.availability_pct)}</td>
      <td className="px-5 py-2.5">
        <span className="flex items-center gap-2 font-mono tabular-nums">
          <span className="h-1.5 w-14 bg-slate-200">
            <span className="block h-full" style={{ width: `${health ?? 0}%`, background: (health ?? 100) < 60 ? "#e5484d" : "var(--color-acid)" }} />
          </span>
          {pct(s.health_pct)}
        </span>
      </td>
      <td className="px-5 py-2.5 font-mono tabular-nums">{typeof s.buffer_out_veh === "number" ? `${s.buffer_out_veh.toFixed(0)} veh` : "–"}</td>
      <td className="px-5 py-2.5 text-[12px] text-muted">{cause ?? "–"}</td>
    </tr>
  );
}
