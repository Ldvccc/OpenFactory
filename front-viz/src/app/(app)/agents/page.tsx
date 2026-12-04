"use client";

import { useEffect, useState } from "react";
import AgentJournal from "@/components/AgentJournal";
import Link from "next/link";
import { AgentAvatar } from "@/components/shell/Pixel";
import { Card, Chip, EmptyState, PageHeader } from "@/components/ui";
import { useTwinData } from "@/lib/TwinProvider";
import { useOps as useOpsFeed } from "@/lib/useOps";
import { INCIDENT_LABEL, INCIDENT_STATUS_LABEL } from "@/lib/status";
import { AGENTS, COMING_AGENTS } from "@/lib/agentRoster";

// The OpenClaw team (agents/, installed by agents/scripts/install.sh) shown with its display names.
const TWIN_AGENTS = new Set(["of-chief", "of-machines"]);

const OPS_URL = (process.env.NEXT_PUBLIC_OPS_URL ?? "http://127.0.0.1:8001").replace(/\/$/, "");

type Task = { id: string; badge: string; priority: number; instruction: string; status: string; created_at?: string };
type Badge = { id: string; name: string; role: string };

function useOps() {
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [badges, setBadges] = useState<Badge[]>([]);
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [t, b] = await Promise.all([
          fetch(`${OPS_URL}/tasks`, { cache: "no-store", signal: AbortSignal.timeout(2500) }).then((r) => r.json()),
          fetch(`${OPS_URL}/badges`, { cache: "no-store", signal: AbortSignal.timeout(2500) }).then((r) => r.json()),
        ]);
        if (active) {
          setTasks(t);
          setBadges(b);
        }
      } catch {
        if (active) setTasks(null);
      }
    };
    load();
    const id = setInterval(load, 3000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);
  return { tasks, badges };
}

const TASK_TONE: Record<string, "warn" | "acid" | "ok" | "neutral"> = { sent: "warn", acked: "acid", done: "ok" };
const TASK_LABEL: Record<string, string> = { sent: "sent", acked: "received", done: "done" };

export default function AgentsPage() {
  const { state, events } = useTwinData();
  const { tasks, badges } = useOps();
  const { opsEvents } = useOpsFeed();
  const live = state?.source === "live";
  const lastChief = [...events].reverse().find((e) => e.type === "agent_log" && e.agent === "openclaw");
  const alerts = [...(state?.incidents ?? [])].reverse();
  const openCount = alerts.filter((a) => a.status !== "resolved").length;

  return (
    <div className="pb-10">
      <PageHeader eyebrow="OpenClaw · agent team" title="Agents">
        <Chip tone={openCount ? "bad" : "ok"}>{openCount} open incident{openCount > 1 ? "s" : ""}</Chip>
        <Link href="/chat" className="bg-acid px-3.5 py-2 text-[13px] font-medium text-on-acid hover:bg-acid/85">Talk to an agent →</Link>
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 px-8 sm:grid-cols-2 2xl:grid-cols-5">
        {AGENTS.map((a) => {
          const active = TWIN_AGENTS.has(a.id ?? "") && live && lastChief;
          return (
            <div key={a.code} className="flex flex-col border border-line bg-white p-5">
              <div className="flex items-center justify-between">
                <AgentAvatar seed={a.id ?? a.code} size={44} color="var(--color-acid)" />
                {active ? <Chip tone="acid">active · t={lastChief.t}</Chip> : <Chip>idle</Chip>}
              </div>
              <p className="mt-4 text-[17px] font-semibold tracking-tight">{a.code}</p>
              <p className="text-[13px] font-medium text-ink-soft">{a.title}</p>
              <p className="mt-2 flex-1 text-sm text-muted">{a.mission}</p>
              <p className="mt-3 font-mono text-[10px] uppercase tracking-wider text-muted">
                {a.id} · owner {a.owner}
                {a.web ? " · web (Exa)" : ""}
              </p>
            </div>
          );
        })}
      </div>

      <div className="mt-4 px-8">
        <p className="eyebrow mb-2">Coming next</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-6">
          {COMING_AGENTS.map((a) => (
            <div key={a.code} className="border border-dashed border-ink/25 bg-white/50 p-4">
              <p className="flex items-center justify-between text-[14px] font-semibold text-ink-soft">
                {a.code} <Chip>soon</Chip>
              </p>
              <p className="text-[12px] font-medium text-muted">{a.title}</p>
              <p className="mt-1 text-[12px] text-muted">{a.mission}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 px-8 xl:grid-cols-2">
        <Card title="Incidents handled by the agents" bodyClassName="p-0">
          {alerts.length === 0 ? (
            <EmptyState>No alert since the start of the run.</EmptyState>
          ) : (
            <ul className="max-h-[340px] divide-y divide-line overflow-y-auto">
              {alerts.map((a) => (
                <li key={a.id} className="flex items-start gap-3 px-5 py-3.5">
                  <span className={`mt-1.5 size-2 shrink-0 ${a.status === "resolved" ? "bg-emerald-500" : a.type === "breakdown" ? "bg-red-500" : "bg-amber-500"}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{(a.details.title as string) ?? INCIDENT_LABEL[a.type] ?? a.type}</p>
                    <p className="font-mono text-[11px] text-muted">
                      {a.id} · {INCIDENT_LABEL[a.type] ?? a.type} · {a.details.station ?? "line"} · t={a.t_open}
                      {a.t_closed != null ? ` → ${a.t_closed}` : ""}
                    </p>
                  </div>
                  <Chip tone={a.status === "resolved" ? "ok" : "warn"}>{INCIDENT_STATUS_LABEL[a.status] ?? a.status}</Chip>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Badge instructions · ops service" bodyClassName="p-0">
          {tasks === null ? (
            <EmptyState>Badge service unreachable ({OPS_URL}).</EmptyState>
          ) : tasks.length === 0 ? (
            <EmptyState>No instruction sent.</EmptyState>
          ) : (
            <ul className="max-h-[340px] divide-y divide-line overflow-y-auto">
              {[...tasks].reverse().map((t) => (
                <li key={t.id} className="flex items-start gap-3 px-5 py-3.5">
                  <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-paper font-mono text-[11px] text-ink-soft ring-1 ring-line">P{t.priority}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm">{t.instruction}</p>
                    <p className="font-mono text-[11px] text-muted">
                      {t.id} · {badges.find((b) => b.id === t.badge)?.name ?? t.badge}
                    </p>
                  </div>
                  <Chip tone={TASK_TONE[t.status] ?? "neutral"}>{TASK_LABEL[t.status] ?? t.status}</Chip>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>


      <div className="mt-4 h-[460px] px-8">
        <AgentJournal events={events} opsEvents={opsEvents} connected={live} />
      </div>
    </div>
  );
}
