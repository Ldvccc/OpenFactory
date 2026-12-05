"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Card, Chip, EmptyState, PageHeader } from "@/components/ui";
import { useTwinData } from "@/lib/TwinProvider";
import { humanPost } from "@/lib/humanApi";
import { STATIONS } from "@/lib/stations";
import type { LiveVariable } from "@/lib/twinClient";
import { STATUS_LABEL } from "@/lib/labels";
import AgentJournal from "@/components/AgentJournal";
import DecisionPanel from "@/components/DecisionPanel";
import { useOps } from "@/lib/useOps";

const SPEEDS = [1, 10, 30, 60];

export default function ConsolePage() {
  const { state, events, actions } = useTwinData();
  const { opsEvents } = useOps();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [onlyAbnormal, setOnlyAbnormal] = useState(true);
  const clock = state?.clock;

  const run = async (label: string, path: string, body: Record<string, unknown> = {}) => {
    setBusy(true);
    const res = await humanPost(path, body);
    setBusy(false);
    setFeedback(res.ok ? { ok: true, text: `${label}: done.` } : { ok: false, text: `${label}: ${res.error}` });
  };

  const allVariables = useMemo(() => Object.values(state?.variables ?? {}), [state?.variables]);
  const abnormalCount = allVariables.filter((v) => v.status !== "normal").length;
  const variables = useMemo(() => (onlyAbnormal ? allVariables.filter((v) => v.status !== "normal") : allVariables), [allVariables, onlyAbnormal]);

  return (
    <div className="pb-10">
      <PageHeader eyebrow="Digital twin" title="Console">
        <Chip tone={clock?.paused ? "warn" : "acid"}>
          {clock?.paused ? (clock.pauseReason === "auto" ? "clock frozen · agent analysing" : "clock paused") : "clock running"}
        </Chip>
        <Chip>{state ? `t = ${state.t} min · ×${clock?.speed ?? 1}` : "twin unreachable"}</Chip>
        <Link
          href="/backend"
          className="group flex items-center gap-3 border border-line bg-white px-3.5 py-2 hover:border-ink/40"
          title="Every machine of the line: sensors, thresholds, trends and fault injection"
        >
          <span className="flex flex-col leading-tight">
            <span className="text-[13px] font-medium">Instrumentation</span>
            <span className="font-mono text-[10.5px] text-muted">{allVariables.length ? `${allVariables.length} sensors` : "machines · sensors"}</span>
          </span>
          {abnormalCount > 0 && <span className="bg-amber-500 px-1.5 font-mono text-[10px] font-semibold text-white">{abnormalCount} abnormal</span>}
          <span className="text-muted transition-transform group-hover:translate-x-0.5">→</span>
        </Link>
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 px-8 xl:grid-cols-[380px_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <Card title="On-call commands">
            <div className="flex flex-col gap-5">
              <Group label="Scenario">
                <Button tone="ink" disabled={busy} onClick={() => run("Wear demo", "/demo", { scenario: "wear", speed: 30 })}>
                  ▶ Wear demo
                </Button>
                <Button disabled={busy} onClick={() => run("Overspeed demo", "/demo", { scenario: "overload", x: 10, speed: 30 })}>
                  ▶ Overspeed demo
                </Button>
                <Button tone="danger" disabled={busy} onClick={() => run("Reset", "/reset")}>
                  Reset
                </Button>
              </Group>
              <Group label="Clock">
                <Button disabled={busy} onClick={() => run(clock?.paused ? "Resume" : "Pause", "/clock", { mode: clock?.paused ? "resume" : "pause" })}>
                  {clock?.paused ? "▶ Resume" : "❚❚ Pause"}
                </Button>
                <Button disabled={busy} onClick={() => run("Advance 10 min", "/tick", { minutes: 10 })}>
                  +10 min
                </Button>
              </Group>
              <Group label="Speed (simulated min per real min)">
                <div className="inline-flex rounded-xl border border-line bg-paper p-1">
                  {SPEEDS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      disabled={busy}
                      onClick={() => run(`Speed ×${s}`, "/clock", { speed: s })}
                      className={`rounded-lg px-3 py-1.5 font-mono text-xs ${clock?.speed === s ? "bg-white text-ink shadow-sm ring-1 ring-line" : "text-muted hover:text-ink"}`}
                    >
                      ×{s}
                    </button>
                  ))}
                </div>
              </Group>
              {feedback && (
                <p className={`rounded-xl px-3 py-2 font-mono text-xs ${feedback.ok ? "bg-acid/25 text-acid-deep" : "bg-red-50 text-red-700"}`}>{feedback.text}</p>
              )}
              <p className="text-xs text-muted">
                On-call commands (human token): agents cannot use them.
              </p>
            </div>
          </Card>

          <Card title="Engine forecasts">
            {(state?.forecasts ?? []).length === 0 ? (
              <EmptyState>No drift forecast.</EmptyState>
            ) : (
              <ul className="flex flex-col gap-3">
                {state!.forecasts!.map((f, i) => (
                  <li key={i} className="text-sm">
                    <div className="flex items-center gap-2">
                      <Chip tone={f.level === "critical" ? "bad" : "warn"}>{f.variable}</Chip>
                      <span className="font-mono text-[11px] text-muted">in ~{Math.round(f.eta_min)} min</span>
                    </div>
                    <p className="mt-1.5 text-muted">{f.text}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Card
            title={`Variables · ${variables.length}`}
            action={
              <div className="inline-flex rounded-lg border border-line bg-paper p-0.5 font-mono text-[11px]">
                {[true, false].map((v) => (
                  <button key={String(v)} type="button" onClick={() => setOnlyAbnormal(v)} className={`rounded-md px-2 py-1 ${onlyAbnormal === v ? "bg-white text-ink shadow-sm" : "text-muted"}`}>
                    {v ? "off nominal" : "all"}
                  </button>
                ))}
              </div>
            }
            bodyClassName="p-0"
          >
            {variables.length === 0 ? (
              <EmptyState>All variables are within their nominal range.</EmptyState>
            ) : (
              <div className="max-h-[360px] overflow-auto">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 bg-white">
                    <tr className="eyebrow border-b border-line">
                      <th className="px-5 py-2.5 font-normal">Station</th>
                      <th className="px-3 py-2.5 font-normal">Variable</th>
                      <th className="px-3 py-2.5 text-right font-normal">Value</th>
                      <th className="px-3 py-2.5 text-right font-normal">Thresholds</th>
                      <th className="px-5 py-2.5 font-normal">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {variables.map((v) => (
                      <VariableRow key={v.id} v={v} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Terminal lines={events.map((e) => ({ id: e.id, t: e.t, type: e.type, text: e.text ?? "" }))} />
        </div>
      </div>

      {/* Humans and agents on the same twin: the decision to take and the agents' reasoning. */}
      <div className="mt-4 grid grid-cols-1 gap-4 px-8 xl:grid-cols-2">
        <DecisionPanel state={state} actions={actions} />
        <div className="flex h-[440px] min-h-0 flex-col">
          <AgentJournal events={events} opsEvents={opsEvents} connected={state?.source === "live"} />
        </div>
      </div>
    </div>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="eyebrow mb-2">{label}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

const STATUS_TONE = { normal: "ok", warning: "warn", critical: "bad", unknown: "neutral" } as const;

function VariableRow({ v }: { v: LiveVariable }) {
  const stationId = v.id.split(".")[0];
  const station = STATIONS.find((s) => s.id === stationId)?.name ?? stationId;
  const fmt = (x: unknown) => (typeof x === "boolean" ? (x ? "yes" : "no") : x == null ? "–" : String(x));
  const value = v.type === "enum" && v.values ? (v.values[String(v.value)] ?? fmt(v.value)) : fmt(v.value);
  return (
    <tr className="border-b border-line/70 last:border-0">
      <td className="px-5 py-2.5 text-muted">{station}</td>
      <td className="px-3 py-2.5">
        <p className="font-medium">{v.label}</p>
        <p className="font-mono text-[11px] text-muted">{v.id}</p>
      </td>
      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
        {value}
        {v.unit ? ` ${v.unit}` : ""}
      </td>
      <td className="px-3 py-2.5 text-right font-mono text-[11px] text-muted">
        {v.warn != null ? `${fmt(v.warn)} / ${fmt(v.crit)}` : "–"}
      </td>
      <td className="px-5 py-2.5">
        <Chip tone={STATUS_TONE[v.status] ?? "neutral"}>{STATUS_LABEL[v.status] ?? v.status}</Chip>
      </td>
    </tr>
  );
}

function Terminal({ lines }: { lines: { id: number; t: number; type: string; text: string }[] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines.length]);
  return (
    <section className="overflow-hidden border border-line bg-[#08090b] text-[#e9e6dc]">
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">Event stream · /api/v1/events</p>
        <span className="flex gap-1.5">
          <span className="size-2 bg-slate-300" />
          <span className="size-2 bg-slate-300" />
          <span className="size-2 bg-acid" />
        </span>
      </div>
      <div ref={ref} className="h-[300px] overflow-y-auto px-5 py-4 font-mono text-[12px] leading-relaxed">
        {lines.slice(-200).map((l) => (
          <p key={l.id} className="whitespace-pre-wrap">
            <span className="text-muted">t={String(l.t).padStart(3, "0")} </span>
            <span className={l.type.startsWith("alarm") || l.type === "breakdown" ? "text-[#ff8a5c]" : l.type === "agent_log" ? "text-acid" : "text-muted"}>
              {l.type.padEnd(18)}
            </span>
            {l.text}
          </p>
        ))}
        <p>
          <span className="text-acid">$</span> <span className="cursor-blink">▌</span>
        </p>
      </div>
    </section>
  );
}
