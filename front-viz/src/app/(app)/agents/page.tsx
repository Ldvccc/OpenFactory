"use client";

import { useEffect, useState } from "react";
import AgentJournal from "@/components/AgentJournal";
import ConnectAgent from "@/components/ConnectAgent";
import { AgentAvatar } from "@/components/shell/Pixel";
import { Card, Chip, EmptyState, PageHeader } from "@/components/ui";
import { useTwinData } from "@/lib/TwinProvider";
import { useOps as useOpsFeed } from "@/lib/useOps";
import { INCIDENT_LABEL, INCIDENT_STATUS_LABEL } from "@/lib/status";

// The OpenClaw team, as installed by agents/scripts/install.sh (see docs/architecture.md).
const TEAM: { id: string; name: string; role: string; owner: string; twin?: boolean; planned?: boolean }[] = [
  { id: "of-chief", name: "Agent C · CEO", role: "Priorise par le coût simulé, propose, envoie les consignes aux badges.", owner: "Sacha", twin: true },
  { id: "of-market", name: "Agent A · Marché", role: "Prix des matières et fournisseurs alternatifs, toujours sourcés (Exa).", owner: "Sacha" },
  { id: "of-machines", name: "Agent B · Machines", role: "État des 6 postes, criticité dynamique par les tampons.", owner: "Antoine", twin: true },
  { id: "of-critic", name: "Avocat du diable", role: "Conteste les décisions à risque avant la validation humaine.", owner: "Sacha" },
  { id: "of-coach", name: "Coach", role: "Note chaque incident et écrit des leçons pour la fois suivante.", owner: "Sacha" },
];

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
const TASK_LABEL: Record<string, string> = { sent: "envoyée", acked: "reçue", done: "terminée" };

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
      <PageHeader eyebrow="OpenClaw" title="Agents & Alertes">
        <Chip tone={openCount ? "bad" : "ok"}>{openCount} alerte{openCount > 1 ? "s" : ""} ouverte{openCount > 1 ? "s" : ""}</Chip>
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 px-8 sm:grid-cols-2 2xl:grid-cols-5">
        {TEAM.map((a) => {
          const active = a.twin && live && lastChief;
          return (
            <div
              key={a.id}
              className={`flex flex-col border bg-white p-5 ${a.planned ? "border-dashed border-ink/25 bg-white/50" : "border-line"}`}
            >
              <div className="flex items-center justify-between">
                <AgentAvatar seed={a.id} size={44} color={a.planned ? "#b8b2a6" : "var(--color-acid)"} />
                {a.planned ? <Chip>à créer</Chip> : active ? <Chip tone="acid">actif · t={lastChief.t}</Chip> : <Chip>en veille</Chip>}
              </div>
              <p className="mt-4 font-medium">{a.name}</p>
              <p className="font-mono text-[11px] text-muted">{a.id}</p>
              <p className="mt-2 flex-1 text-sm text-muted">{a.role}</p>
              <p className="mt-3 font-mono text-[10px] uppercase tracking-wider text-muted">Responsable · {a.owner}</p>
            </div>
          );
        })}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 px-8 xl:grid-cols-2">
        <Card title="Alertes" bodyClassName="p-0">
          {alerts.length === 0 ? (
            <EmptyState>Aucune alerte depuis le début de la répétition.</EmptyState>
          ) : (
            <ul className="max-h-[340px] divide-y divide-line overflow-y-auto">
              {alerts.map((a) => (
                <li key={a.id} className="flex items-start gap-3 px-5 py-3.5">
                  <span className={`mt-1.5 size-2 shrink-0 ${a.status === "resolved" ? "bg-emerald-500" : a.type === "breakdown" ? "bg-red-500" : "bg-amber-500"}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{(a.details.title as string) ?? INCIDENT_LABEL[a.type] ?? a.type}</p>
                    <p className="font-mono text-[11px] text-muted">
                      {a.id} · {INCIDENT_LABEL[a.type] ?? a.type} · {a.details.station ?? "ligne"} · t={a.t_open}
                      {a.t_closed != null ? ` → ${a.t_closed}` : ""}
                    </p>
                  </div>
                  <Chip tone={a.status === "resolved" ? "ok" : "warn"}>{INCIDENT_STATUS_LABEL[a.status] ?? a.status}</Chip>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Consignes aux badges · service ops" bodyClassName="p-0">
          {tasks === null ? (
            <EmptyState>Service des badges injoignable ({OPS_URL}).</EmptyState>
          ) : tasks.length === 0 ? (
            <EmptyState>Aucune consigne envoyée.</EmptyState>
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
