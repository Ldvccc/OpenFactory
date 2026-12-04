"use client";

import { useEffect, useState } from "react";
import AgentJournal from "@/components/AgentJournal";
import ConnectAgent from "@/components/ConnectAgent";
import { AgentAvatar } from "@/components/shell/Pixel";
import { Card, Chip, EmptyState, PageHeader } from "@/components/ui";
import { useTwinData } from "@/lib/TwinProvider";
import { useOps as useOpsFeed } from "@/lib/useOps";
import { INCIDENT_LABEL, INCIDENT_STATUS_LABEL } from "@/lib/status";
import { CREW, CREW_PLANNED } from "@/lib/crew";
import { useT } from "@/lib/i18n";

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
  const t = useT();
  const { tasks, badges } = useOps();
  const { opsEvents } = useOpsFeed();
  const live = state?.source === "live";
  const lastChief = [...events].reverse().find((e) => e.type === "agent_log" && e.agent === "openclaw");
  const alerts = [...(state?.incidents ?? [])].reverse();
  const openCount = alerts.filter((a) => a.status !== "resolved").length;

  return (
    <div className="pb-10">
      <PageHeader eyebrow={t({ en: "BID crew · OpenClaw", fr: "Équipe BID · OpenClaw", zh: "BID 团队 · OpenClaw" })} title={t({ en: "Agents", fr: "Agents", zh: "智能体" })}>
        <Chip tone={openCount ? "bad" : "ok"}>{openCount} {t({ en: "open alerts", fr: "alertes ouvertes", zh: "未结警报" })}</Chip>
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 px-8 sm:grid-cols-2 2xl:grid-cols-5">
        {CREW.map((a) => {
          const active = a.usesTwin && live && lastChief;
          return (
            <div key={a.id} className="flex flex-col border border-line bg-white p-5">
              <div className="flex items-center justify-between">
                <AgentAvatar seed={a.id} size={44} />
                {active ? <Chip tone="acid">{t({ en: "active", fr: "actif", zh: "运行中" })} · t={lastChief.t}</Chip> : <Chip>{t({ en: "idle", fr: "en veille", zh: "待命" })}</Chip>}
              </div>
              <p className="mt-4 font-mono text-[15px] font-semibold tracking-wider">{a.name}</p>
              <p className="text-[12.5px] text-ink-soft">{t(a.title)} <span className="font-mono text-[10.5px] text-muted">· {a.id}</span></p>
              <p className="mt-2 flex-1 text-sm text-muted">{t(a.mission)}</p>
              <p className="mt-3 flex flex-wrap gap-1.5">
                {a.usesTwin && <Chip tone="acid">{t({ en: "live twin", fr: "jumeau live", zh: "实时孪生" })}</Chip>}
                {a.usesWeb && <Chip>Exa web</Chip>}
              </p>
              <p className="mt-3 font-mono text-[10px] uppercase tracking-wider text-muted">{t({ en: "Owner", fr: "Responsable", zh: "负责人" })} · {a.owner}</p>
            </div>
          );
        })}
      </div>

      <div className="mt-6 px-8">
        <p className="eyebrow mb-3">{t({ en: "Next agents · once the first five run perfectly", fr: "Prochains agents · quand les cinq premiers tournent parfaitement", zh: "后续智能体 · 前五个稳定运行后上线" })}</p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
          {CREW_PLANNED.map((a) => (
            <div key={a.id} className="border border-dashed border-ink/25 bg-white/50 p-4">
              <p className="font-mono text-[13px] font-semibold tracking-wider text-ink-soft">{a.name}</p>
              <p className="text-[12px] text-muted">{t(a.title)}</p>
              <p className="mt-1.5 text-[12px] text-muted">{t(a.mission)}</p>
              <p className="mt-2"><Chip>{t({ en: "planned", fr: "prévu", zh: "计划中" })}</Chip></p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 px-8 xl:grid-cols-2">
        <Card title="Alerts" bodyClassName="p-0">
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

      <div className="mt-4 px-8">
        <ConnectAgent />
      </div>

      <div className="mt-4 h-[460px] px-8">
        <AgentJournal events={events} opsEvents={opsEvents} connected={live} />
      </div>
    </div>
  );
}
