"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Card, Chip, EmptyState, PageHeader } from "@/components/ui";
import { useTwinData } from "@/lib/TwinProvider";
import { humanPost } from "@/lib/humanApi";
import { STATIONS } from "@/lib/stations";
import { twinApi, type LiveVariable } from "@/lib/twinClient";
import { STATUS_LABEL } from "@/lib/labels";
import AgentJournal from "@/components/AgentJournal";
import DecisionPanel from "@/components/DecisionPanel";
import { useOps } from "@/lib/useOps";

const SPEEDS = [1, 10, 30, 60];

export default function ConsolePage() {
  const { state, events, actions } = useTwinData();
  const { opsEvents } = useOps();
  const [busy, setBusy] = useState(false);
  // Who did what: human actions signed in the twin (session name), latest first.
  const [team, setTeam] = useState<{ seq: number; min: number; text: string; actor?: string }[]>([]);
  useEffect(() => {
    const load = () =>
      twinApi<{ events: { seq: number; min: number; text: string; actor?: string }[] }>("/audit")
        .then((r) => setTeam(r.events.slice(-20).reverse()))
        .catch(() => {});
    const first = setTimeout(load, 0);
    const id = setInterval(load, 4000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [onlyAbnormal, setOnlyAbnormal] = useState(true);
  const clock = state?.clock;

  const run = async (label: string, path: string, body: Record<string, unknown> = {}) => {
    setBusy(true);
    const res = await humanPost(path, body);
    setBusy(false);
    setFeedback(res.ok ? { ok: true, text: `${label}: done.` } : { ok: false, text: `${label}: ${res.error}` });
  };

  const variables = useMemo(() => {
    const all = Object.values(state?.variables ?? {});
    return onlyAbnormal ? all.filter((v) => v.status !== "normal") : all;
  }, [state?.variables, onlyAbnormal]);

  return (
    <div className="pb-10">
      <PageHeader eyebrow="Digital twin" title="Console">
        <Chip tone={clock?.paused ? "warn" : "acid"}>
          {clock?.paused ? (clock.pauseReason === "auto" ? "clock frozen · agent analysing" : "clock paused") : "clock running"}
        </Chip>
        <Chip>t = {state?.t ?? 0} min · ×{clock?.speed ?? 1}</Chip>
        <Link href="/backend" className="rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-medium hover:border-ink/30">
          Advanced instrumentation →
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
                On-call commands: they are recorded in the twin under your name. Agents cannot use them.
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

      {/* Humans and agents on the same twin: decision to take, agents' reasoning, the team's signed actions. */}
      <div className="mt-4 grid grid-cols-1 gap-4 px-8 xl:grid-cols-3">
        <DecisionPanel state={state} actions={actions} />
        <div className="flex h-[440px] min-h-0 flex-col">
          <AgentJournal events={events} opsEvents={opsEvents} connected={state?.source === "live"} />
        </div>
        <Card title="Team actions (signed)" bodyClassName="p-0">
          {team.length === 0 ? (
            <EmptyState>No signed action yet. Approvals, acknowledgements and commands appear here with the person&apos;s name.</EmptyState>
          ) : (
            <ul className="max-h-[380px] divide-y divide-line overflow-y-auto">
              {team.map((e) => (
                <li key={e.seq} className="px-5 py-2.5 text-[13px]">
                  <p className="flex justify-between gap-2 text-[11px] text-muted">
                    <b className="text-ink">{e.actor?.split(" ")[0]}</b>
                    <span className="font-mono">t = {e.min}</span>
                  </p>
                  <p className="text-ink-soft">{e.text}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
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
