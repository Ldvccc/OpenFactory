"use client";

// The OpenClaw team (agents/, installed by agents/scripts/install.sh) shown with its display names.
// Click an agent to open its card: what it does, how it reasons, its tools and its limits.

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import AgentJournal from "@/components/AgentJournal";
import { AgentAvatar } from "@/components/shell/Pixel";
import { Card, Chip, EmptyState, PageHeader } from "@/components/ui";
import { profileOf } from "@/lib/agentProfiles";
import { AGENTS, BACKGROUND_AGENTS, COMING_AGENTS, type AgentDef } from "@/lib/agentRoster";
import { INCIDENT_LABEL, INCIDENT_STATUS_LABEL } from "@/lib/status";
import { useTwinData } from "@/lib/TwinProvider";
import { useOps as useOpsFeed } from "@/lib/useOps";

const OPS_URL = (process.env.NEXT_PUBLIC_OPS_URL ?? "http://127.0.0.1:8001").replace(/\/$/, "");
const ACTIVE_WINDOW_MS = 10 * 60_000; // an agent seen in the last 10 real minutes counts as active

type Task = {
  id: string;
  badge: string;
  priority: number | null;
  instruction: string;
  status: string;
  decision_id: string | null;
  incident_id: string | null;
  created_at: string;
  updated_at: string | null;
  done_by: string | null;
  note: string | null;
};
type Badge = { id: string; name: string; role: string };

// Badge roles come from the ops service (agents/ops); shown in English here.
const ROLE_LABEL: Record<string, string> = {
  maintenance: "Maintenance technician",
  logistique: "Supply",
  qualite: "Quality technician",
  production: "Line leader",
};
const TASK_STATUS: Record<string, { label: string; tone: "warn" | "acid" | "ok" | "bad" | "neutral" }> = {
  sent: { label: "sent", tone: "warn" },
  ack: { label: "received", tone: "acid" },
  en_cours: { label: "in progress", tone: "acid" },
  done: { label: "done", tone: "ok" },
  refused: { label: "refused", tone: "bad" },
};
const ACTIVE = new Set(["sent", "ack", "en_cours"]);

function useBadgeTasks() {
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

const ago = (iso: string | null | undefined) => {
  if (!iso) return "";
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
};

export default function AgentsPage() {
  const { state, events, raw } = useTwinData();
  const { tasks, badges } = useBadgeTasks();
  const { opsEvents } = useOpsFeed();
  const [open, setOpen] = useState<AgentDef | null>(null);
  const [showAll, setShowAll] = useState(false);
  const live = state?.source === "live";
  const alerts = [...(state?.incidents ?? [])].reverse();
  const openCount = alerts.filter((a) => a.status !== "resolved").length;
  const pendingId: string | null = raw?.pending_action?.id ?? null;

  // Last sign of life of each agent: the twin journal for ATLAS, the ops service for the others.
  const lastSeen = useMemo(() => {
    const seen: Record<string, number> = {};
    for (const e of opsEvents) {
      const id = (e as { agent?: string }).agent;
      const at = Date.parse((e as { created_at?: string }).created_at ?? "");
      if (id && !Number.isNaN(at)) seen[id] = Math.max(seen[id] ?? 0, at);
    }
    return seen;
  }, [opsEvents]);
  const lastChief = [...events].reverse().find((e) => e.type === "agent_log" && e.agent === "openclaw");

  const status = (a: AgentDef): { label: string; tone: "acid" | "neutral" } => {
    if (a.id === "of-chief" && live && lastChief) return { label: `active · T+${lastChief.t}`, tone: "acid" };
    const at = a.id ? lastSeen[a.id] : undefined;
    // eslint-disable-next-line react-hooks/purity -- relative time, recomputed on each 3 s refresh
    if (at && Date.now() - at < ACTIVE_WINDOW_MS) return { label: "active", tone: "acid" };
    return { label: "on call", tone: "neutral" };
  };

  const shown = (tasks ?? []).filter((t) => showAll || ACTIVE.has(t.status)).reverse();
  const activeCount = (tasks ?? []).filter((t) => ACTIVE.has(t.status)).length;

  return (
    <div className="pb-10">
      <PageHeader eyebrow="OpenClaw · agent team" title="Agents">
        <Chip tone={openCount ? "bad" : "ok"}>
          {openCount} open incident{openCount === 1 ? "" : "s"}
        </Chip>
        <Link href="/chat" className="bg-acid px-3.5 py-2 text-[13px] font-medium text-on-acid hover:bg-acid/85">
          Talk to an agent →
        </Link>
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 px-8 sm:grid-cols-2 xl:grid-cols-4">
        {AGENTS.map((a) => {
          const st = status(a);
          return (
            <button
              key={a.code}
              type="button"
              onClick={() => setOpen(a)}
              className="group flex flex-col border border-line bg-white p-5 text-left transition-colors hover:border-acid focus-visible:border-acid focus-visible:outline-none"
            >
              <span className="flex w-full items-center justify-between">
                <AgentAvatar seed={a.id ?? a.code} size={44} color="var(--color-acid)" />
                <Chip tone={st.tone}>{st.label}</Chip>
              </span>
              <span className="mt-4 text-[17px] font-semibold tracking-tight">{a.code}</span>
              <span className="text-[13px] font-medium text-ink-soft">{a.title}</span>
              <span className="mt-2 flex-1 text-sm text-muted">{a.mission}</span>
              <span className="mt-4 font-mono text-[11px] text-muted transition-colors group-hover:text-acid">How it works →</span>
            </button>
          );
        })}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 px-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div>
          <p className="eyebrow mb-2">In the background</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {BACKGROUND_AGENTS.map((a) => (
              <button
                key={a.code}
                type="button"
                onClick={() => setOpen(a)}
                className="flex items-start gap-3 border border-line bg-white/70 p-4 text-left transition-colors hover:border-acid"
              >
                <AgentAvatar seed={a.id ?? a.code} size={28} />
                <span className="min-w-0">
                  <span className="block text-[14px] font-semibold">{a.code}</span>
                  <span className="block text-[12px] text-muted">{a.title}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="eyebrow mb-2">Coming next</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-5">
            {COMING_AGENTS.map((a) => (
              <div key={a.code} className="border border-dashed border-ink/25 bg-white/50 p-4" title={a.mission}>
                <p className="text-[14px] font-semibold text-ink-soft">{a.code}</p>
                <p className="text-[12px] text-muted">{a.title}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 px-8 xl:grid-cols-2">
        <Card title="Incidents handled by the agents" bodyClassName="p-0">
          {alerts.length === 0 ? (
            <EmptyState>No incident in this shift yet.</EmptyState>
          ) : (
            <ul className="max-h-[340px] divide-y divide-line overflow-y-auto">
              {alerts.map((a) => (
                <li key={a.id} className="flex items-start gap-3 px-5 py-3.5">
                  <span className={`mt-1.5 size-2 shrink-0 ${a.status === "resolved" ? "bg-emerald-500" : a.type === "breakdown" ? "bg-red-500" : "bg-amber-500"}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{(a.details.title as string) ?? INCIDENT_LABEL[a.type] ?? a.type}</p>
                    <p className="font-mono text-[11px] text-muted">
                      {INCIDENT_LABEL[a.type] ?? a.type} · {a.details.station ?? "line"} · T+{a.t_open}
                      {a.t_closed != null ? ` → T+${a.t_closed}` : ""}
                    </p>
                  </div>
                  <Chip tone={a.status === "resolved" ? "ok" : "warn"}>{INCIDENT_STATUS_LABEL[a.status] ?? a.status}</Chip>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title={`Badge instructions · ${activeCount} open`}
          bodyClassName="p-0"
          action={
            <div className="inline-flex border border-line bg-paper p-0.5 text-[12px]" role="group" aria-label="Show instructions">
              {([["Open", false], ["All", true]] as const).map(([label, all]) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={showAll === all}
                  onClick={() => setShowAll(all)}
                  className={`px-2.5 py-0.5 ${showAll === all ? "bg-white font-medium text-ink shadow-sm" : "text-muted hover:text-ink"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          }
        >
          {tasks === null ? (
            <EmptyState>Badge service unreachable ({OPS_URL}).</EmptyState>
          ) : shown.length === 0 ? (
            <EmptyState>{showAll ? "No instruction sent yet." : "No open instruction: every badge is clear."}</EmptyState>
          ) : (
            <ul className="max-h-[340px] divide-y divide-line overflow-y-auto">
              {shown.map((t) => {
                const badge = badges.find((b) => b.id === t.badge);
                // An approval request is settled on screen: once the twin no longer waits for that
                // decision, the request is over even if no badge pressed its button.
                const settled = !!t.decision_id && ACTIVE.has(t.status) && pendingId !== t.decision_id;
                const st = settled ? { label: "settled on screen", tone: "neutral" as const } : (TASK_STATUS[t.status] ?? { label: t.status, tone: "neutral" as const });
                return (
                  <li key={t.id} className={`flex items-start gap-3 px-5 py-3.5 ${settled ? "opacity-60" : ""}`}>
                    <span className="mt-0.5 grid size-7 shrink-0 place-items-center bg-paper font-mono text-[11px] text-ink-soft ring-1 ring-line">P{t.priority ?? "–"}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm">{t.instruction}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-muted">
                        {badge ? (ROLE_LABEL[badge.role] ?? badge.name) : t.badge} · {t.badge} · {ago(t.updated_at ?? t.created_at)}
                        {t.note ? ` · “${t.note}”` : ""}
                      </p>
                      {t.decision_id && pendingId === t.decision_id && (
                        <Link href="/console" className="mt-1.5 inline-block font-mono text-[11px] text-acid hover:underline">
                          Review decision {t.decision_id} in Console →
                        </Link>
                      )}
                    </div>
                    <Chip tone={st.tone}>{st.label}</Chip>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="border-t border-line px-5 py-2 text-[11px] text-muted">
            Instructions are confirmed by the badge or the technician app, never from this screen.
          </p>
        </Card>
      </div>

      <div className="mt-4 h-[460px] px-8">
        <AgentJournal events={events} opsEvents={opsEvents} connected={live} />
      </div>

      {open && <AgentCard agent={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** Pop-up card: what the agent does and how it reasons. Closes with Escape or a click outside. */
function AgentCard({ agent, onClose }: { agent: AgentDef; onClose: () => void }) {
  const p = profileOf(agent.id);
  const background = BACKGROUND_AGENTS.some((b) => b.id === agent.id);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4 backdrop-blur-[2px]" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="agent-card-title"
        onMouseDown={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-2xl flex-col border border-line bg-white shadow-2xl"
      >
        <header className="flex items-start gap-4 border-b border-line px-6 py-5">
          <AgentAvatar seed={agent.id ?? agent.code} size={48} />
          <div className="min-w-0 flex-1">
            <h2 id="agent-card-title" className="text-[20px] font-semibold tracking-tight">
              {agent.code}
            </h2>
            <p className="text-[13px] text-ink-soft">
              {agent.title}
              {agent.owner ? <span className="text-muted"> · built by {agent.owner}</span> : null}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Chip>{agent.id}</Chip>
              {background && <Chip>background agent</Chip>}
              {agent.web && <Chip tone="acid">web search · Exa</Chip>}
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="font-mono text-[14px] text-muted hover:text-ink">
            ✕
          </button>
        </header>

        <div className="flex flex-col gap-6 overflow-y-auto px-6 py-5 text-[13.5px] leading-relaxed">
          <p className="text-ink">{p?.summary ?? agent.mission}</p>

          {p && (
            <>
              <section>
                <h3 className="eyebrow mb-2">How it thinks</h3>
                <ol className="flex flex-col gap-2">
                  {p.thinking.map((step, i) => (
                    <li key={step} className="flex gap-3">
                      <span className="grid size-5 shrink-0 place-items-center bg-acid/10 font-mono text-[11px] text-acid">{i + 1}</span>
                      <span className="text-ink-soft">{step}</span>
                    </li>
                  ))}
                </ol>
              </section>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <section>
                  <h3 className="eyebrow mb-2">When it runs</h3>
                  <p className="text-ink-soft">{p.trigger}</p>
                </section>
                <section>
                  <h3 className="eyebrow mb-2">Tools</h3>
                  <ul className="flex flex-col gap-1 text-ink-soft">
                    {p.tools.map((t) => (
                      <li key={t}>· {t}</li>
                    ))}
                  </ul>
                </section>
                <section>
                  <h3 className="eyebrow mb-2">It can</h3>
                  <ul className="flex flex-col gap-1 text-ink-soft">
                    {p.can.map((t) => (
                      <li key={t}>
                        <span className="text-emerald-600">✓</span> {t}
                      </li>
                    ))}
                  </ul>
                </section>
                <section>
                  <h3 className="eyebrow mb-2">It never</h3>
                  <ul className="flex flex-col gap-1 text-ink-soft">
                    {p.never.map((t) => (
                      <li key={t}>
                        <span className="text-red-600">✕</span> {t}
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            </>
          )}
        </div>

        <footer className="flex items-center justify-between gap-3 border-t border-line px-6 py-3.5">
          <p className="text-[11.5px] text-muted">Every action on the line waits for human approval.</p>
          {background ? (
            <span className="text-[12px] text-muted">Launched by ATLAS, not in the Chat.</span>
          ) : (
            <Link href={`/chat?agent=${agent.code}`} className="bg-acid px-3.5 py-2 text-[13px] font-medium text-on-acid hover:bg-acid/85">
              Ask {agent.code} in Chat →
            </Link>
          )}
        </footer>
      </div>
    </div>
  );
}
