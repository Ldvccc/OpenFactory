"use client";

// Account: profile, parameters, API & MCP access, and the person's own recent actions (twin audit log).

import { useEffect, useState } from "react";
import ConnectAgent from "@/components/ConnectAgent";
import ThemeToggle from "@/components/shell/ThemeToggle";
import { Card, Chip, EmptyState, PageHeader } from "@/components/ui";
import { twinApi } from "@/lib/twinClient";

type User = { name: string; email: string };
type AuditEvent = { seq: number; min: number; type: string; text: string; actor: string };

const PREFS = [
  { key: "of.alarms.sound", label: "Beep on new critical alarms", help: "Played on the Alarms page while it is open." },
  { key: "of.sidebar.collapsed", label: "Collapsed menu", help: "Icons only, more room for the line (reload to apply)." },
] as const;

export default function AccountPage() {
  const [user, setUser] = useState<User | null>(null);
  const [audit, setAudit] = useState<AuditEvent[] | null>(null);
  const [prefs, setPrefs] = useState<Record<string, boolean>>({});

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!j.ok) return;
        setUser(j.user);
        twinApi<{ events: AuditEvent[] }>(`/audit?actor=${encodeURIComponent(j.user.name)}`)
          .then((r) => setAudit([...r.events].reverse()))
          .catch(() => setAudit([]));
      })
      .catch(() => {});
    const read: Record<string, boolean> = {};
    try {
      for (const p of PREFS) read[p.key] = localStorage.getItem(p.key) === "1";
    } catch {}
    setTimeout(() => setPrefs(read), 0);
  }, []);

  const setPref = (key: string, on: boolean) => {
    setPrefs((p) => ({ ...p, [key]: on }));
    try {
      localStorage.setItem(key, on ? "1" : "0");
    } catch {}
  };

  return (
    <div className="pb-10">
      <PageHeader eyebrow="Account" title={user ? user.name : "Account"}>
        {user && <Chip tone="acid">on-call operator · actions signed</Chip>}
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 px-8 xl:grid-cols-2">
        <Card title="Profile">
          {user ? (
            <dl className="grid grid-cols-[140px_1fr] gap-y-2 text-[14px]">
              <dt className="text-muted">Name</dt>
              <dd>{user.name}</dd>
              <dt className="text-muted">Email</dt>
              <dd className="font-mono text-[13px]">{user.email}</dd>
              <dt className="text-muted">Role</dt>
              <dd>On-call operator: approves or rejects the agents&apos; proposals, acknowledges alarms, controls the twin.</dd>
              <dt className="text-muted">Traceability</dt>
              <dd>Every action is recorded in the twin under your name.</dd>
            </dl>
          ) : (
            <EmptyState>Loading…</EmptyState>
          )}
        </Card>

        <Card title="Parameters">
          <div className="flex flex-col gap-4 text-[14px]">
            <div className="flex items-center justify-between gap-3">
              <span>
                Theme
                <span className="block text-[12px] text-muted">Light or dark, remembered in this browser.</span>
              </span>
              <ThemeToggle />
            </div>
            {PREFS.map((p) => (
              <label key={p.key} className="flex cursor-pointer items-center justify-between gap-3">
                <span>
                  {p.label}
                  <span className="block text-[12px] text-muted">{p.help}</span>
                </span>
                <input type="checkbox" checked={!!prefs[p.key]} onChange={(e) => setPref(p.key, e.target.checked)} className="size-4" />
              </label>
            ))}
          </div>
        </Card>
      </div>

      <div id="api" className="mt-4 grid scroll-mt-20 grid-cols-1 gap-4 px-8">
        <Card title="API & MCP">
          <ul className="flex flex-col gap-2 text-[13px]">
            <li><b>Twin API</b> <code className="font-mono text-[12px]">/api/v1</code>: state, variables, history, alarms, audit, planning (read: open; write: agent key or human session).</li>
            <li><b>Live stream</b> <code className="font-mono text-[12px]">/api/v1/stream</code>: server-sent events, one message per simulated minute.</li>
            <li><b>MCP server</b> <code className="font-mono text-[12px]">POST /mcp</code> on the twin: 18 tools for agents (get_state, simulate, propose_action, planning_*…). Agents can never approve or acknowledge.</li>
            <li><b>Human actions</b> from this app go through <code className="font-mono text-[12px]">/api/human</code>: your session, no token in the browser.</li>
          </ul>
          <p className="mt-3 text-[12px] text-muted">Full reference: shared/API.md and shared/AGENT_INTEGRATION.md in the repository.</p>
        </Card>
        <ConnectAgent />
      </div>

      <div className="mt-4 px-8">
        <Card title="My recent actions (twin audit log)" bodyClassName="p-0">
          {audit == null ? (
            <EmptyState>Loading…</EmptyState>
          ) : audit.length === 0 ? (
            <EmptyState>No action recorded under your name yet.</EmptyState>
          ) : (
            <ul className="max-h-[360px] divide-y divide-line overflow-y-auto">
              {audit.map((e) => (
                <li key={e.seq} className="flex items-baseline gap-3 px-5 py-2.5 text-[13px]">
                  <span className="w-20 shrink-0 font-mono text-[11px] text-muted">t = {e.min}</span>
                  <span className="min-w-0 flex-1">{e.text}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
