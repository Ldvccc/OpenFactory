"use client";

// Production line synoptic (high-performance HMI, ISA-101 style): normal states are grey and calm,
// colour is reserved for what needs attention. Six stations left to right, buffers drawn between them,
// each station with its throughput, load, health, machines (with their 3D thumbnail), alarms and faults.

import { useState } from "react";
import type { RawState } from "@/lib/TwinProvider";
import { reasonLabel } from "@/lib/labels";

/* eslint-disable @typescript-eslint/no-explicit-any */

type Tone = "normal" | "attention" | "alarm" | "idle";

const TONE: Record<Tone, { bar: string; ring: string; text: string }> = {
  normal: { bar: "bg-slate-300", ring: "border-line", text: "text-ink-soft" },
  attention: { bar: "bg-amber-500", ring: "border-amber-400", text: "text-amber-700" },
  alarm: { bar: "bg-red-600", ring: "border-red-500", text: "text-red-700" },
  idle: { bar: "bg-sky-300", ring: "border-sky-300", text: "text-sky-800" },
};
const ANDON: Record<string, string> = { green: "bg-emerald-500", orange: "bg-amber-500", red: "bg-red-600", blue: "bg-sky-500" };
const RANK: Record<string, number> = { normal: 0, unknown: 0, warning: 1, critical: 2 };

function stationTone(st: any, alarms: any[]): Tone {
  if (st.status === "critical" || st.down_reason === "breakdown" || st.interlock) return "alarm";
  if (st.flow_state === "break") return "idle";
  if (st.status === "stopped") return "alarm";
  if (st.status === "warning" || st.flow_state === "starved" || st.flow_state === "blocked" || alarms.length) return "attention";
  return "normal";
}

function statusParts(st: any, names: Record<string, string>, variables: any[]): { main: string; detail: string | null } {
  if (st.interlock) return { main: st.interlock.kind === "safety" ? "Safety fault" : "PLC interlock", detail: st.interlock.labels?.join(", ") ?? null };
  if (st.down_reason) return { main: reasonLabel(st.down_reason) ?? "Stopped", detail: st.down_reason === "breakdown" ? "Waiting for repair" : null };
  if (st.flow_state === "starved") return { main: "Starved", detail: st.starved_by ? `Waiting for ${names[st.starved_by] ?? st.starved_by}` : "Waiting for parts" };
  if (st.flow_state === "blocked") return { main: "Blocked", detail: st.blocked_by ? `${names[st.blocked_by] ?? st.blocked_by} is full` : "Downstream is full" };
  if (st.flow_state === "break") return { main: "Shift break", detail: null };
  if (st.status === "warning") return { main: "Drift", detail: reasonLabel(st.reason, variables) };
  return { main: "Running", detail: null };
}

function Thumb({ src }: { src: string }) {
  const [ok, setOk] = useState(true);
  if (!ok) return <span className="block aspect-[4/3] w-full border border-line bg-slate-50" />;
  // eslint-disable-next-line @next/next/no-img-element -- small static image
  return <img src={src} alt="" width={64} height={48} onError={() => setOk(false)} className="block aspect-[4/3] w-full border border-line bg-slate-50 object-contain" />;
}

export default function LineSynoptic({
  raw,
  selectedId,
  onSelect,
  onSelectMachine,
}: {
  raw: RawState | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onSelectMachine: (station: string, machine: string) => void;
}) {
  if (!raw?.stations) {
    return <div className="flex h-full items-center justify-center text-sm text-muted">Waiting for the twin…</div>;
  }
  const stations: any[] = raw.stations;
  const names: Record<string, string> = Object.fromEntries(stations.map((s) => [s.id, s.name]));
  const variables: any[] = raw.variables ?? [];
  const varStatus: Record<string, string> = Object.fromEntries(variables.map((v) => [v.id, v.status]));
  const alarms: any[] = (raw.alarms ?? []).filter((a: any) => a.status === "open");
  const faults: any[] = (raw.faults ?? []).filter((f: any) => f.status === "active");
  const bufferAfter: Record<string, any> = Object.fromEntries((raw.buffers ?? []).map((b: any) => [b.from, b]));

  return (
    <div className="flex h-full flex-col">
      {/* Line header: the few numbers that matter, readable from a distance */}
      <LineFigures raw={raw} />

      <div className="min-h-0 flex-1 overflow-auto px-6 py-6">
        <div className="flex min-w-[900px] items-stretch">
          {stations.map((st, i) => {
            const stAlarms = alarms.filter((a) => a.station === st.id);
            const unacked = stAlarms.filter((a) => !a.acknowledged).length;
            const tone = stationTone(st, stAlarms);
            const t = TONE[tone];
            const fault = faults.find((f) => f.station === st.id);
            const buf = bufferAfter[st.id];
            const cap = st.capacity_limit_vph ?? st.capacity_vph;
            const selected = selectedId === st.id;
            const { main, detail } = statusParts(st, names, variables);
            const load = Math.round(st.load_pct ?? 0);
            const health = Math.round(st.health_pct ?? 100);
            return (
              <div key={st.id} className="flex min-w-0 flex-1 items-stretch">
                <section
                  className={`relative flex min-w-0 flex-1 cursor-pointer flex-col border-2 bg-white transition-shadow hover:shadow-lg ${
                    selected ? "border-acid" : t.ring
                  }`}
                  onClick={() => onSelect(st.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelect(st.id)}
                  aria-label={`${st.name}: ${main}${detail ? `, ${detail}` : ""}`}
                  title="Open the station card"
                >
                  <div className={`h-2 ${t.bar} ${tone === "alarm" ? "animate-pulse" : ""}`} />
                  <header className="px-3 pt-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Station {i + 1}</p>
                      <div className="flex gap-0.5" title={`Stack light: ${st.andon}`}>
                        {["red", "orange", "green"].map((c) => (
                          <span key={c} className={`size-2 ${st.andon === c ? ANDON[c] : "bg-slate-200"}`} />
                        ))}
                      </div>
                    </div>
                    <h3 className="mt-0.5 line-clamp-2 min-h-[2.6em] text-[17px] font-semibold leading-tight text-ink">{st.name}</h3>
                  </header>

                  <div className="px-3 pt-1.5">
                    <p className={`text-[14px] font-semibold leading-tight ${t.text}`}>{main}</p>
                    <p className="min-h-[1.1rem] text-[12px] leading-snug text-muted">{detail ?? ""}</p>
                  </div>

                  <p className="px-3 pt-2.5 font-mono text-[32px] font-semibold leading-none tabular-nums text-ink">
                    {Math.round(st.throughput_vph ?? 0)}
                  </p>
                  <p className="px-3 pt-0.5 text-[12px] text-muted">of {Math.round(cap)} veh/h</p>

                  <dl className="grid grid-cols-2 gap-x-2 px-3 pt-2.5 text-[12px]">
                    <dt className="text-muted">Load</dt>
                    <dd className={`text-right font-semibold tabular-nums ${load > 100 ? "text-amber-700" : "text-ink-soft"}`}>{load} %</dd>
                    <dt className="text-muted">Health</dt>
                    <dd className={`text-right font-semibold tabular-nums ${health < 30 ? "text-red-600" : health < 60 ? "text-amber-700" : "text-ink-soft"}`}>{health} %</dd>
                  </dl>

                  {stAlarms.length > 0 && (
                    <p
                      className={`mx-3 mt-2.5 px-2 py-1 text-[12px] font-semibold ${
                        stAlarms.some((a) => a.severity === "critical") ? "bg-red-600 text-white" : "bg-amber-100 text-amber-900"
                      } ${unacked ? "animate-pulse" : ""}`}
                      title={stAlarms.map((a) => a.title).join("\n")}
                    >
                      ▲ {stAlarms.length} alarm{stAlarms.length > 1 ? "s" : ""}
                      {unacked ? " · not acknowledged" : ""}
                    </p>
                  )}

                  {/* Machines: icons only, name on hover; click for the machine card */}
                  <div className="mt-auto grid grid-cols-2 gap-1.5 border-t border-line p-2.5" aria-label={`${st.name} machines`}>
                    {(st.machines ?? []).map((m: any) => {
                      const worst = (m.variables ?? []).reduce((acc: string, id: string) => {
                        const s = varStatus[id];
                        return s && RANK[s] > RANK[acc] ? s : acc;
                      }, "normal");
                      const faulty = fault && (fault.machine === m.id || (!fault.machine && m.id !== "plc"));
                      const ring = faulty || worst === "critical" ? "ring-2 ring-red-500" : worst === "warning" ? "ring-2 ring-amber-400" : "";
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectMachine(st.id, m.id);
                          }}
                          className={`relative block hover:opacity-80 ${ring}`}
                          title={`${m.label}${faulty ? " · fault" : worst !== "normal" ? ` · ${worst}` : ""}`}
                          aria-label={m.label}
                        >
                          <Thumb src={m.id === "plc" ? "/machines/plc.png" : `/machines/${st.id}-${m.id}.png`} />
                          {(faulty || worst !== "normal") && (
                            <span className={`absolute -right-1 -top-1 size-2.5 ${faulty || worst === "critical" ? "animate-pulse bg-red-600" : "bg-amber-500"}`} />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </section>

                {buf ? <Buffer buf={buf} /> : <div className="w-[56px] shrink-0" />}
              </div>
            );
          })}
        </div>

        <p className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-1 text-[12px] text-muted">
          <span className="flex items-center gap-1.5"><span className="size-2.5 bg-slate-300" /> Normal</span>
          <span className="flex items-center gap-1.5"><span className="size-2.5 bg-amber-500" /> Needs attention</span>
          <span className="flex items-center gap-1.5"><span className="size-2.5 bg-red-600" /> Alarm · stopped</span>
          <span className="flex items-center gap-1.5"><span className="size-2.5 bg-sky-300" /> Shift break</span>
          <span>Flashing = not acknowledged yet. Click a station or a machine icon for details.</span>
        </p>
      </div>
    </div>
  );
}

/** Key line figures on one row (also shown above the 3D view instead of the big KPI cards). */
export function LineFigures({ raw }: { raw: RawState | null }) {
  const k = raw?.kpis ?? {};
  const delta = k.delta_veh ?? 0;
  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-2 border-b border-line bg-white px-6 py-3">
      <p className="eyebrow !text-ink-soft">Assembly line · flow →</p>
      <Figure label="Output" value={`${Math.round(k.throughput_vph ?? 0)}`} unit={`/ ${Math.round(k.target_rate_vph ?? 60)} veh/h`} />
      <Figure label="Produced" value={`${Math.round(k.vehicles_produced ?? 0)}`} unit={`/ ${Math.round(k.reference_veh ?? 0)} planned`} />
      <Figure label="Gap to plan" value={`${delta > 0 ? "+" : ""}${Math.round(delta)}`} unit="veh" bad={delta < -0.5} />
      {k.oee_pct != null && <Figure label="OEE" value={`${Math.round(k.oee_pct)}`} unit="%" />}
      {(k.lost_value_eur ?? 0) > 0 && <Figure label="Value lost" value={`€${Math.round(k.lost_value_eur).toLocaleString("en-GB")}`} bad />}
    </div>
  );
}

function Figure({ label, value, unit, bad }: { label: string; value: string; unit?: string; bad?: boolean }) {
  return (
    <p className="flex items-baseline gap-1.5">
      <span className="text-[12px] text-muted">{label}</span>
      <b className={`font-mono text-[20px] tabular-nums ${bad ? "text-red-600" : "text-ink"}`}>{value}</b>
      {unit && <span className="text-[12px] text-muted">{unit}</span>}
    </p>
  );
}

/** Buffer between two stations: level against capacity, coloured only when empty or full. */
function Buffer({ buf }: { buf: any }) {
  const pct = buf.max_veh ? (100 * buf.level_veh) / buf.max_veh : 0;
  const tone = pct >= 95 ? "bg-amber-500" : pct <= 5 ? "bg-amber-500" : "bg-slate-500";
  const note = pct >= 95 ? "full" : pct <= 5 ? "empty" : null;
  return (
    <div className="flex w-[56px] shrink-0 flex-col items-center justify-center gap-1.5 px-0.5" title={`Buffer: ${Math.round(buf.level_veh)} of ${buf.max_veh} vehicles`}>
      <span className="text-2xl leading-none text-slate-400">→</span>
      <div className="relative h-28 w-5 border border-slate-300 bg-slate-100">
        <div className={`absolute inset-x-0 bottom-0 ${tone}`} style={{ height: `${Math.min(100, pct)}%` }} />
      </div>
      <span className="font-mono text-[13px] tabular-nums text-ink-soft">
        {Math.round(buf.level_veh)}/{buf.max_veh}
      </span>
      <span className={`h-4 text-[12px] font-semibold ${note ? "text-amber-700" : ""}`}>{note ?? ""}</span>
    </div>
  );
}
