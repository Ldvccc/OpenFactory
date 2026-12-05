"use client";

import { useEffect, useState } from "react";
import AgentCard, { agentState } from "@/components/AgentCard";
import AgentJournal from "@/components/AgentJournal";
import Link from "next/link";
import { AgentAvatar } from "@/components/shell/Pixel";
import { Card, Chip, EmptyState, PageHeader } from "@/components/ui";
import { useTwinData } from "@/lib/TwinProvider";
import { useOps as useOpsFeed } from "@/lib/useOps";
import { INCIDENT_LABEL, INCIDENT_STATUS_LABEL } from "@/lib/status";
import { BACKGROUND_AGENTS, COMING_AGENTS, CREW, type AgentDef } from "@/lib/agentRoster";
import { useStatus } from "@/lib/useStatus";

// The OpenClaw crew (agents/, installed by agents/scripts/install.sh) with its display names. Statuses are
// real: installed in ~/.openclaw, and the last answer or live test since the web server started.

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

// Task statuses of the ops service (agents/ops/server.py).
const TASK_TONE: Record<string, "warn" | "acid" | "ok" | "bad" | "neutral"> = { sent: "warn", ack: "acid", en_cours: "acid", done: "ok", refused: "bad" };
const TASK_LABEL: Record<string, string> = { sent: "sent", ack: "received", en_cours: "in progress", done: "done", refused: "not done" };

export default function AgentsPage() {
  const { state, events } = useTwinData();
  const { tasks, badges } = useOps();
  const { opsEvents } = useOpsFeed();
  const { status, refresh } = useStatus();
  const [open, setOpen] = useState<AgentDef | null>(null);
  const live = state?.source === "live";
  const alerts = [...(state?.incidents ?? [])].reverse();
  const installed = status?.agents.filter((a) => a.installed && CREW.some((c) => c.id === a.id)).length;
  const byId = new Map((status?.agents ?? []).map((a) => [a.id, a]));

  return (
    <div className="pb-10">
      <PageHeader eyebrow="OpenClaw crew · Claude" title="Agents">
        {status && (
          <>
            <Chip tone={installed === CREW.length ? "ok" : "warn"}>{installed}/{CREW.length} installed</Chip>
            <Chip tone={status.openclaw.gateway ? "ok" : "warn"} title="Without the gateway, agents run in embedded mode (slower)">
              gateway {status.openclaw.gateway ? "running" : "not running"}
            </Chip>
          </>
        )}
        <Link href="/chat" className="bg-acid px-3.5 py-2 text-[13px] font-medium text-on-acid hover:bg-acid/85">Open chat →</Link>
      </PageHeader>

      <div className="grid grid-cols-1 gap-3 px-8 md:grid-cols-3">
        {CREW.map((a) => {
          const st = agentState(byId.get(a.id));
          return (
            <button
              key={a.code}
              type="button"
              onClick={() => setOpen(a)}
              className="group flex items-start gap-4 border border-line bg-white p-4 text-left transition-colors hover:border-ink/40"
              style={{ borderTop: `3px solid ${a.accent}` }}
            >
              <AgentAvatar seed={a.id} size={44} color={a.accent} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="text-[16px] font-semibold tracking-tight">{a.code}</span>
                  <Chip tone={st.tone}>{st.label}</Chip>
                </span>
                <span className="block text-[12.5px] text-ink-soft">{a.title}</span>
                <span className="mt-2 block text-[12.5px] leading-snug text-muted">{a.role}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-2 px-8 text-[12px] text-muted">
        In the background, called by ATLAS: {BACKGROUND_AGENTS.map((a) => `${a.code} (${a.title.toLowerCase()})`).join(" · ")}. Their status is on{" "}
        <Link href="/connections" className="underline underline-offset-2 hover:text-ink">API &amp; Connections</Link>. Planned:{" "}
        {COMING_AGENTS.map((a) => a.code).join(", ")}.
      </p>

      <div className="mt-4 grid grid-cols-1 gap-4 px-8 xl:grid-cols-2">
        <Card title="Incidents handled by the agents" bodyClassName="p-0">
          {alerts.length === 0 ? (
            <EmptyState>{live ? "No incident since the start of the run." : "Twin unreachable: incidents unavailable."}</EmptyState>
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
      {open && <AgentCard agent={open} status={byId.get(open.id)} onClose={() => setOpen(null)} onTested={refresh} />}
    </div>
  );
}
