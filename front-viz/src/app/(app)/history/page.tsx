"use client";

// Plant history: one simulated year replayed by the twin (archive.db). What the agents use as memory:
// monthly results, machine reliability (MTBF, MTTR), past incidents with the decision taken at the time.

import { useEffect, useMemo, useState } from "react";
import { LineChart, Legend } from "@/components/charts";
import TimeSeriesChart from "@/components/TimeSeriesChart";
import { Card, Chip, EmptyState, PageHeader } from "@/components/ui";
import { PixelIcon } from "@/components/shell/Pixel";
import { twinApi } from "@/lib/twinClient";
import { formatEuro } from "@/lib/status";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = Record<string, any>;

const KINDS: Record<string, string> = {
  "": "All incidents",
  stop: "Machine breakdown",
  degraded: "Degraded machine",
  real_degradation: "Real degradation (ZeMA)",
  cooling_wear: "Cooling wear",
  overload_request: "Rate increase request",
  overspeed_breakdown: "Overspeed breakdown",
};
const QUALITY: Record<string, { label: string; cls: string }> = {
  best: { label: "best option", cls: "text-emerald-700" },
  second: { label: "2nd option", cls: "text-amber-700" },
  worst: { label: "worst option", cls: "text-red-600" },
  none: { label: "no decision", cls: "text-red-600" },
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const GENERIC_VARS = /\.(heartbeat|scan_ms|health_pct|load_pct|plc_state|andon)$/;
const QUALITY_ORDER = ["best", "second", "worst", "none"];
const n0 = (v: number | null | undefined) => (v == null ? "–" : Math.round(v).toLocaleString("en-GB"));

export default function HistoryPage() {
  const [status, setStatus] = useState<string | null>(null);
  const [summary, setSummary] = useState<Any | null>(null);
  const [machines, setMachines] = useState<Any[]>([]);
  const [incidents, setIncidents] = useState<Any[]>([]);
  const [station, setStation] = useState("");
  const [kind, setKind] = useState("");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Any | null>(null);
  const [traceVar, setTraceVar] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const st = await twinApi<{ status: string }>("/archive/status");
        if (!alive) return;
        setStatus(st.status);
        if (st.status !== "ready") return;
        const [s, m] = await Promise.all([twinApi<{ archive: Any }>("/archive/summary"), twinApi<{ machines: Any[] }>("/archive/machines")]);
        if (!alive) return;
        setSummary(s.archive);
        setMachines(m.machines);
      } catch {
        if (alive) setStatus("unreachable");
      }
    };
    load();
    const id = setInterval(() => status !== "ready" && load(), 10000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [status]);

  useEffect(() => {
    if (status !== "ready") return;
    const params = new URLSearchParams({ limit: "120" });
    if (station) params.set("station", station);
    if (kind) params.set("kind", kind);
    if (q.trim()) params.set("q", q.trim());
    const t = setTimeout(() => {
      twinApi<{ incidents: Any[] }>(`/archive/incidents?${params}`)
        .then((r) => setIncidents(r.incidents))
        .catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [status, station, kind, q]);

  const openIncident = (id: string) =>
    twinApi<{ incident: Any }>(`/archive/incidents/${id}`)
      .then((r) => {
        setOpen(r.incident);
        // Par défaut, une mesure du procédé plutôt qu'un diagnostic d'automate ou un indicateur calculé.
        const keys = Object.keys(r.incident.trace ?? {});
        setTraceVar(keys.find((k) => !GENERIC_VARS.test(k)) ?? keys[0] ?? null);
      })
      .catch(() => {});

  const stations = useMemo(() => {
    const m = new Map<string, string>();
    machines.forEach((r) => m.set(r.station, r.station_name));
    return [...m.entries()];
  }, [machines]);

  if (status !== "ready") {
    return (
      <div className="pb-10">
        <PageHeader eyebrow="Plant memory · simulated year" title="History" />
        <div className="px-8">
          <Card>
            <EmptyState>
              {status === "building"
                ? "The twin is generating one year of production history (a few minutes). This page refreshes on its own."
                : status === "unreachable"
                  ? "Twin unreachable."
                  : "No history yet. Run `python -m twin archive-build` on the twin (about 5 minutes for one year)."}
            </EmptyState>
          </Card>
        </div>
      </div>
    );
  }

  const tot = summary?.totals ?? {};
  const monthly: Any[] = summary?.monthly ?? [];
  const meta = summary?.meta ?? {};

  return (
    <div className="pb-10">
      <PageHeader eyebrow={`Plant memory · ${meta.start} → ${meta.end}`} title="History">
        <Chip tone="warn" title={meta.note}>simulated by the twin · not measured data</Chip>
      </PageHeader>

      <div className="mx-8 grid grid-cols-2 border border-line bg-white lg:grid-cols-5">
        <Tile label="Shifts" value={n0(tot.shifts)} note="2 shifts per working day" />
        <Tile label="Produced / plan" value={n0(tot.produced)} note={`of ${n0(tot.reference)} planned`} />
        <Tile label="Average OEE" value={`${(tot.oee_pct ?? 0).toFixed(1)} %`} note="world class: 85 %" />
        <Tile label="Value lost" value={formatEuro(tot.lost_eur ?? 0)} note={`${n0(tot.lost_veh)} vehicles`} bad />
        <Tile label="Incidents" value={n0(summary?.incidents?.n)} note={`${n0((summary?.incidents?.downtime_min ?? 0) / 60)} h of stops`} last />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 px-8 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card title="Month by month">
          <LineChart
            xs={monthly.map((_, i) => i)}
            height={220}
            series={[
              { label: "OEE %", values: monthly.map((m) => m.oee_pct), color: "var(--color-acid)", area: true },
            ]}
            unit="%"
            yMin={80}
            yMax={100}
            xLabel={(i) => MONTHS[Number(monthly[i]?.month.slice(5, 7)) - 1] ?? ""}
          />
          <Legend items={[{ label: "average OEE per month (simulated)", color: "var(--color-acid)" }]} />
        </Card>
        <Card title="Decisions taken at the time">
          <ul className="flex flex-col gap-2 text-[13px]">
            {[...(summary?.decisions ?? [])]
              .sort((a: Any, b: Any) => QUALITY_ORDER.indexOf(a.quality) - QUALITY_ORDER.indexOf(b.quality))
              .map((d: Any) => (
              <li key={d.quality ?? "x"} className="flex items-center justify-between border-t border-line pt-2">
                <span className={QUALITY[d.quality]?.cls}>{QUALITY[d.quality]?.label ?? d.quality}</span>
                <span className="font-mono text-[12px]">
                  {d.n} · avg {formatEuro(d.avg_cost_eur ?? 0)}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[12px] text-muted">
            On wear and rate-increase incidents, the team did not always pick the best simulated option: this is what ORACLE learns from and what
            SENTINEL compares new decisions with.
          </p>
        </Card>
      </div>

      <div className="mt-4 px-8">
        <Card title="Machine reliability over the year" bodyClassName="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-[13px]">
              <thead>
                <tr className="eyebrow border-b border-line text-left !text-[10px]">
                  {["Machine", "Failures", "MTBF", "MTTR", "Stopped", "Vehicles lost", "Cost", "Main cause"].map((h) => (
                    <th key={h} className="px-4 py-2.5 font-normal">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {machines.map((r) => (
                  <tr key={`${r.station}.${r.machine}`} className="border-b border-line/70 hover:bg-slate-50">
                    <td className="px-4 py-2">
                      <b className="font-medium">{r.machine_label}</b>
                      <span className="block text-[11px] text-muted">{r.station_name}</span>
                    </td>
                    <td className="px-4 py-2 font-mono">{r.failures}</td>
                    <td className="whitespace-nowrap px-4 py-2 font-mono">{r.mtbf_h} h</td>
                    <td className="whitespace-nowrap px-4 py-2 font-mono">{r.mttr_min} min</td>
                    <td className="whitespace-nowrap px-4 py-2 font-mono">{n0(r.downtime_min)} min</td>
                    <td className="px-4 py-2 font-mono">{r.line_loss_veh}</td>
                    <td className="px-4 py-2 font-mono font-medium">{formatEuro(r.cost_eur ?? 0)}</td>
                    <td className="px-4 py-2 text-[12px] text-muted">{r.top_causes?.[0]?.cause}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 px-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card
          title={incidents.length >= 120 ? "Past incidents · 120 most recent" : `Past incidents (${incidents.length})`}
          bodyClassName="p-0"
          action={
            <div className="flex flex-wrap gap-2 text-[12px]">
              <select value={station} onChange={(e) => setStation(e.target.value)} className="border border-line bg-paper px-2 py-1">
                <option value="">All stations</option>
                {stations.map(([id, name]) => (
                  <option key={id} value={id}>{name}</option>
                ))}
              </select>
              <select value={kind} onChange={(e) => setKind(e.target.value)} className="border border-line bg-paper px-2 py-1">
                {Object.entries(KINDS).map(([k, l]) => (
                  <option key={k} value={k}>{l}</option>
                ))}
              </select>
              <label className="flex w-52 items-center gap-1.5 border border-line bg-paper px-2 py-1 focus-within:border-acid">
                <PixelIcon name="search" size={11} className="shrink-0 text-muted" />
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search cause, station, machine…"
                  aria-label="Search past incidents"
                  className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden"
                />
                {q && (
                  <button type="button" onClick={() => setQ("")} aria-label="Clear the search" className="font-mono text-[11px] text-muted hover:text-ink">
                    ✕
                  </button>
                )}
              </label>
            </div>
          }
        >
          {incidents.length === 0 && <EmptyState>{q || station || kind ? "No incident matches these filters." : "No incident recorded."}</EmptyState>}
          <ul className="max-h-[560px] divide-y divide-line overflow-y-auto">
            {incidents.map((i) => (
              <li key={i.id}>
                <button
                  type="button"
                  onClick={() => openIncident(i.id)}
                  className={`w-full px-5 py-2.5 text-left text-[13px] hover:bg-slate-50 ${open?.id === i.id ? "bg-slate-100" : ""}`}
                >
                  <span className="flex justify-between gap-2">
                    <b className="font-medium">{i.machine_label} · {i.station_name}</b>
                    <span className="font-mono text-[11px] text-muted">{i.start_ts.replace("T", " ")}</span>
                  </span>
                  <span className="block text-ink-soft">{i.cause}</span>
                  <span className="block font-mono text-[11px] text-muted">
                    {i.kind_label} · {Math.round(i.downtime_min)} min · {i.line_loss_veh} veh · {formatEuro(i.cost_eur)}
                    {i.decision_quality && <span className={QUALITY[i.decision_quality]?.cls}> · {QUALITY[i.decision_quality]?.label}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Card>

        <Card title={open ? `Incident ${open.id}` : "Incident detail"}>
          {!open ? (
            <EmptyState>Select an incident to see what happened, what the team decided and the measurements around it.</EmptyState>
          ) : (
            <div className="flex flex-col gap-3 text-[13px]">
              <p>
                <b>{open.machine_label}</b> ({open.station_name}) · {open.kind_label}
                <span className="block text-muted">{open.start_ts.replace("T", " ")} → {open.end_ts.slice(11)}</span>
              </p>
              <p><span className="text-muted">Cause:</span> {open.cause}</p>
              <p><span className="text-muted">Outcome:</span> {open.outcome}</p>
              <p className="font-mono text-[12px]">
                response {open.response_min ?? "–"} min · repair {open.repair_min ?? "–"} min · stopped {Math.round(open.downtime_min)} min ·{" "}
                {open.line_loss_veh} veh lost · {formatEuro(open.cost_eur)}
                {open.early_warning_min != null && ` · early warning at t = ${open.early_warning_min}`}
              </p>
              {open.options?.length > 0 && (
                <table className="w-full text-[12px]">
                  <thead>
                    <tr className="text-left text-muted">
                      <th className="font-normal">Option simulated at the time</th>
                      <th className="text-right font-normal">Gap</th>
                      <th className="text-right font-normal">Cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {open.options.map((o: Any) => (
                      <tr key={o.option_id} className={`border-t border-line ${o.chosen ? "bg-acid/10" : ""}`}>
                        <td className="py-1">
                          <b>{o.option_id}</b> {o.label}
                          {o.chosen ? <Chip tone="acid">chosen</Chip> : null} {o.best ? <Chip tone="ok">best</Chip> : null}
                        </td>
                        <td className="py-1 text-right font-mono">{o.delta_veh}</td>
                        <td className="py-1 text-right font-mono">{formatEuro(o.total_cost_eur)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {traceVar && open.trace?.[traceVar] && (
                <div>
                  <select value={traceVar} onChange={(e) => setTraceVar(e.target.value)} className="mb-1 border border-line bg-paper px-2 py-1 text-[12px]">
                    {Object.keys(open.trace).map((v) => (
                      <option key={v} value={v}>{v}</option>
                    ))}
                  </select>
                  <TimeSeriesChart
                    series={[{ label: traceVar, color: "#1c1de6", points: open.trace[traceVar].map(([x, y]: [number, number]) => ({ x, y })) }]}
                    xLabel="min from start"
                    cursorX={0}
                    height={120}
                  />
                </div>
              )}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

function Tile({ label, value, note, bad, last }: { label: string; value: string; note?: string; bad?: boolean; last?: boolean }) {
  return (
    <div className={`border-b border-line px-5 py-4 lg:border-b-0 ${last ? "" : "border-r"}`}>
      <p className="eyebrow !text-[10px]">{label}</p>
      <p className={`mt-2.5 text-[26px] font-light leading-none tabular-nums ${bad ? "text-ember" : ""}`}>{value}</p>
      {note && <p className="mt-2 font-mono text-[10.5px] text-muted">{note}</p>}
    </div>
  );
}
