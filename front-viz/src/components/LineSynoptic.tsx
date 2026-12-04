"use client";

// Production line synoptic (high-performance HMI, ISA-101 style): normal states are grey and calm,
// colour is reserved for what needs attention. Six stations left to right, buffers drawn between them,
// each station with its throughput, load, health, machines (with their 3D thumbnail), alarms and faults.

import { useState } from "react";
import type { RawState } from "@/lib/TwinProvider";
import { FLOW_LABEL, reasonLabel } from "@/lib/labels";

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

function statusText(st: any, names: Record<string, string>, variables: any[]): string {
  if (st.interlock) return st.interlock.kind === "safety" ? "Safety fault" : "PLC interlock";
  if (st.down_reason) return reasonLabel(st.down_reason) ?? "Stopped";
  if (st.flow_state === "starved" && st.starved_by) return `Starved · waiting for ${names[st.starved_by] ?? st.starved_by}`;
  if (st.flow_state === "blocked" && st.blocked_by) return `Blocked · ${names[st.blocked_by] ?? st.blocked_by} is full`;
  if (st.status === "warning" && st.reason) return `Drift · ${reasonLabel(st.reason, variables)}`;
  return FLOW_LABEL[st.flow_state] ?? "Running";
}

function Bar({ pct, tone = "bg-slate-500", warnAt, critAt, invert }: { pct: number; tone?: string; warnAt?: number; critAt?: number; invert?: boolean }) {
  const v = Math.max(0, Math.min(100, pct));
  let color = tone;
  if (warnAt != null && critAt != null) {
    const bad = invert ? v <= critAt : v >= critAt;
    const warn = invert ? v <= warnAt : v >= warnAt;
    color = bad ? "bg-red-600" : warn ? "bg-amber-500" : tone;
  }
  return (
    <div className="h-1.5 w-full bg-slate-200">
      <div className={`h-1.5 ${color}`} style={{ width: `${v}%` }} />
    </div>
  );
}

function Thumb({ src }: { src: string }) {
  const [ok, setOk] = useState(true);
  if (!ok) return <span className="h-9 w-12 shrink-0 border border-line bg-slate-50" />;
  // eslint-disable-next-line @next/next/no-img-element -- small static image
  return <img src={src} alt="" width={48} height={36} onError={() => setOk(false)} className="h-9 w-12 shrink-0 border border-line bg-slate-50 object-contain" />;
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
  const impacts: any[] = raw.impacts ?? [];
  const bufferAfter: Record<string, any> = Object.fromEntries((raw.buffers ?? []).map((b: any) => [b.from, b]));
  const k = raw.kpis ?? {};

  return (
    <div className="flex h-full flex-col">
      {/* Line header: flow direction and line output */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
        <p className="eyebrow !text-ink-soft">Assembly line · material flow →</p>
        <p className="font-mono text-[12px] text-ink-soft">
          Line output <b className="text-ink">{Math.round(k.throughput_vph ?? 0)}</b> veh/h · target{" "}
          <b className="text-ink">{Math.round(k.target_rate_vph ?? 60)}</b> veh/h · produced{" "}
          <b className="text-ink">{Math.round(k.vehicles_produced ?? 0)}</b> / {Math.round(k.reference_veh ?? 0)}
        </p>
      </div>

      <div className="min-h-0 flex-1 overflow-auto p-5">
        <div className="flex min-w-[1180px] items-stretch">
          {stations.map((st, i) => {
            const stAlarms = alarms.filter((a) => a.station === st.id);
            const unacked = stAlarms.filter((a) => !a.acknowledged).length;
            const tone = stationTone(st, stAlarms);
            const t = TONE[tone];
            const fault = faults.find((f) => f.station === st.id);
            const impact = impacts.find((x) => x.station === st.id);
            const buf = bufferAfter[st.id];
            const cap = st.capacity_limit_vph ?? st.capacity_vph;
            const selected = selectedId === st.id;
            return (
              <div key={st.id} className="flex min-w-0 flex-1 items-stretch">
                <section
                  className={`relative flex min-w-0 flex-1 cursor-pointer flex-col border-2 bg-white transition-shadow hover:shadow-md ${
                    selected ? "border-acid" : t.ring
                  }`}
                  onClick={() => onSelect(st.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelect(st.id)}
                  aria-label={`${st.name}: ${statusText(st, names, variables)}`}
                >
                  <div className={`h-1.5 ${t.bar} ${tone === "alarm" ? "animate-pulse" : ""}`} />
                  <header className="flex items-start justify-between gap-2 px-3 pt-2.5">
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] uppercase tracking-wider text-muted">Station {i + 1}</p>
                      <h3 className="truncate text-[15px] font-semibold leading-tight text-ink">{st.name}</h3>
                    </div>
                    <div className="flex flex-col gap-0.5" title={`Stack light: ${st.andon}`}>
                      {["red", "orange", "green"].map((c) => (
                        <span key={c} className={`size-2 ${st.andon === c ? ANDON[c] : "bg-slate-200"}`} />
                      ))}
                    </div>
                  </header>

                  <p className={`px-3 pt-1 text-[12px] font-medium ${t.text}`}>{statusText(st, names, variables)}</p>

                  <div className="px-3 pt-2">
                    <p className="font-mono text-[26px] font-semibold leading-none tabular-nums text-ink">
                      {Math.round(st.throughput_vph ?? 0)}
                      <span className="ml-1 text-[12px] font-normal text-muted">/ {Math.round(cap)} veh/h</span>
                    </p>
                    {st.capacity_limit_vph && <p className="mt-0.5 text-[11px] text-amber-700">Rate limited to {st.capacity_limit_vph} veh/h</p>}
                  </div>

                  <div className="space-y-1.5 px-3 pt-3 text-[11px] text-muted">
                    <div>
                      <div className="mb-0.5 flex justify-between">
                        <span>Load</span>
                        <span className="font-mono tabular-nums text-ink-soft">{Math.round(st.load_pct ?? 0)} %</span>
                      </div>
                      <Bar pct={st.load_pct ?? 0} warnAt={100} critAt={110} />
                    </div>
                    <div>
                      <div className="mb-0.5 flex justify-between">
                        <span>Health</span>
                        <span className="font-mono tabular-nums text-ink-soft">{Math.round(st.health_pct ?? 100)} %</span>
                      </div>
                      <Bar pct={st.health_pct ?? 100} warnAt={60} critAt={30} invert />
                    </div>
                  </div>

                  {(stAlarms.length > 0 || fault || impact) && (
                    <div className="space-y-1 px-3 pt-3">
                      {stAlarms.length > 0 && (
                        <p
                          className={`flex items-center gap-1.5 px-1.5 py-1 text-[11px] font-medium ${
                            stAlarms.some((a) => a.severity === "critical") ? "bg-red-600 text-white" : "bg-amber-100 text-amber-900"
                          } ${unacked ? "animate-pulse" : ""}`}
                          title={stAlarms.map((a) => a.title).join("\n")}
                        >
                          ▲ {stAlarms.length} alarm{stAlarms.length > 1 ? "s" : ""}
                          {unacked ? ` · ${unacked} unacknowledged` : ""}
                        </p>
                      )}
                      {fault && (
                        <p className="bg-red-50 px-1.5 py-1 text-[11px] text-red-800">
                          Fault: {fault.machine_label}
                          {fault.effect === "data" ? ` · ${fault.mode_label}` : fault.effect === "degraded" ? ` · rate ${fault.capacity_pct} %` : ""}
                        </p>
                      )}
                      {impact && !fault && (
                        <p className={`px-1.5 py-1 text-[11px] ${impact.already ? "bg-amber-50 text-amber-900" : "bg-slate-50 text-ink-soft"}`}>
                          {impact.already ? "Now " : `In ~${Math.round(impact.eta_min)} min `}
                          {impact.effect === "blocked" ? "blocked" : impact.effect === "starved" ? "starved" : "slowed"} by {names[impact.cause_station]}
                        </p>
                      )}
                    </div>
                  )}

                  <ul className="mt-auto space-y-1 border-t border-line px-2 py-2 pt-2" aria-label={`${st.name} machines`}>
                    {(st.machines ?? []).map((m: any) => {
                      const worst = (m.variables ?? []).reduce((acc: string, id: string) => {
                        const s = varStatus[id];
                        return s && RANK[s] > RANK[acc] ? s : acc;
                      }, "normal");
                      const dot = worst === "critical" ? "bg-red-600" : worst === "warning" ? "bg-amber-500" : "bg-slate-300";
                      const faulty = fault && (fault.machine === m.id || (!fault.machine && m.id !== "plc"));
                      return (
                        <li key={m.id}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectMachine(st.id, m.id);
                            }}
                            className={`flex w-full items-center gap-2 px-1 py-0.5 text-left hover:bg-slate-50 ${faulty ? "bg-red-50" : ""}`}
                            title={`Open ${m.label}`}
                          >
                            <Thumb src={m.id === "plc" ? "/machines/plc.png" : `/machines/${st.id}-${m.id}.png`} />
                            <span className="line-clamp-2 min-w-0 flex-1 text-[11px] leading-tight text-ink-soft">{m.label}</span>
                            <span className={`size-2 shrink-0 ${faulty ? "animate-pulse bg-red-600" : dot}`} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>

                {buf && <Buffer buf={buf} />}
              </div>
            );
          })}
        </div>

        <p className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-muted">
          <span className="flex items-center gap-1.5"><span className="size-2 bg-slate-300" /> Normal</span>
          <span className="flex items-center gap-1.5"><span className="size-2 bg-amber-500" /> Needs attention</span>
          <span className="flex items-center gap-1.5"><span className="size-2 bg-red-600" /> Alarm · stopped</span>
          <span className="flex items-center gap-1.5"><span className="size-2 bg-sky-300" /> Shift break</span>
          <span>Flashing: not yet acknowledged. Click a station or a machine for details.</span>
        </p>
      </div>
    </div>
  );
}

/** Buffer between two stations: level against capacity, coloured only when empty or full. */
function Buffer({ buf }: { buf: any }) {
  const pct = buf.max_veh ? (100 * buf.level_veh) / buf.max_veh : 0;
  const tone = pct >= 95 ? "bg-amber-500" : pct <= 5 ? "bg-amber-500" : "bg-slate-500";
  const note = pct >= 95 ? "full" : pct <= 5 ? "empty" : null;
  return (
    <div className="flex w-16 shrink-0 flex-col items-center justify-center gap-1 px-1" title={`Buffer: ${Math.round(buf.level_veh)} of ${buf.max_veh} vehicles`}>
      <span className="text-lg leading-none text-slate-400">→</span>
      <div className="relative h-24 w-5 border border-slate-300 bg-slate-100">
        <div className={`absolute inset-x-0 bottom-0 ${tone}`} style={{ height: `${Math.min(100, pct)}%` }} />
      </div>
      <span className="font-mono text-[11px] tabular-nums text-ink-soft">
        {Math.round(buf.level_veh)}/{buf.max_veh}
      </span>
      <span className={`h-3 text-[10px] font-medium ${note ? "text-amber-700" : ""}`}>{note ?? ""}</span>
    </div>
  );
}
