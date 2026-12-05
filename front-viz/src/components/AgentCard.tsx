"use client";

// Detail card of one agent: role, responsibilities, tools, limits and its real OpenClaw status.
import Link from "next/link";
import { useState } from "react";
import { AgentAvatar } from "@/components/shell/Pixel";
import { Chip } from "@/components/ui";
import type { AgentDef } from "@/lib/agentRoster";
import { ago, runTest, type AgentStatus, type TestResult } from "@/lib/useStatus";

export function agentState(s: AgentStatus | undefined): { label: string; tone: "ok" | "warn" | "bad" | "neutral" } {
  if (!s) return { label: "checking…", tone: "neutral" };
  if (!s.installed) return { label: "not installed", tone: "bad" };
  const last = s.lastActivity ?? s.lastTest;
  if (s.lastTest && !s.lastTest.ok && (!s.lastActivity || s.lastTest.at > s.lastActivity.at)) return { label: "last test failed", tone: "bad" };
  if (last?.ok) return { label: `answered ${ago(last.at)}`, tone: "ok" };
  return { label: "installed · not tested yet", tone: "warn" };
}

export default function AgentCard({ agent, status, onClose, onTested }: { agent: AgentDef; status?: AgentStatus; onClose: () => void; onTested: () => void }) {
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<TestResult | null>(null);
  const st = agentState(status);
  const test = async () => {
    setTesting(true);
    setResult(null);
    try {
      setResult(await runTest("agent", agent.id));
    } finally {
      setTesting(false);
      onTested();
    }
  };
  const last = result ?? status?.lastTest ?? null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-ink/30" onClick={onClose} role="dialog" aria-modal="true" aria-label={`${agent.code} details`}>
      <aside className="flex h-full w-full max-w-[520px] flex-col overflow-y-auto border-l border-line bg-paper shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-4 border-b border-line px-6 py-5" style={{ borderTop: `3px solid ${agent.accent}` }}>
          <AgentAvatar seed={agent.id} size={52} color={agent.accent} />
          <div className="min-w-0 flex-1">
            <p className="text-[22px] font-semibold leading-tight tracking-tight">{agent.code}</p>
            <p className="text-[13.5px] text-ink-soft">{agent.title}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Chip tone={st.tone}>{st.label}</Chip>
              {agent.tier === "background" && <Chip>background</Chip>}
            </div>
          </div>
          <button type="button" onClick={onClose} className="px-2 text-[20px] leading-none text-muted hover:text-ink" aria-label="Close">×</button>
        </div>

        <div className="flex flex-col gap-5 px-6 py-5 text-[13.5px]">
          <p className="text-[15px] leading-relaxed text-ink">{agent.role}</p>
          {agent.trigger && <p className="mt-2 border-l-2 border-line pl-3 text-[12.5px] leading-relaxed text-ink-soft">{agent.trigger}</p>}

          <Section title="Responsibilities">
            <ul className="flex flex-col gap-1.5">
              {agent.responsibilities.map((r) => (
                <li key={r} className="flex gap-2"><span style={{ color: agent.accent }}>▪</span>{r}</li>
              ))}
            </ul>
          </Section>

          <Section title="Tools">
            {agent.twinTools.length > 0 && (
              <p className="mb-2">
                <span className="text-muted">Digital twin (MCP): </span>
                {agent.twinTools.map((t) => <code key={t} className="mr-1.5 font-mono text-[11.5px]">{t}</code>)}
              </p>
            )}
            {agent.services.length > 0 && <p className="mb-2"><span className="text-muted">Services: </span>{agent.services.join(", ")}</p>}
            <p><span className="text-muted">OpenClaw skills: </span>{agent.skills.map((s) => <code key={s} className="mr-1.5 font-mono text-[11.5px]">{s}</code>)}</p>
          </Section>

          <Section title="Boundaries">
            <ul className="flex flex-col gap-1 text-ink-soft">
              {agent.boundaries.map((b) => <li key={b}>· {b}</li>)}
            </ul>
          </Section>

          <Section title="Status in OpenClaw">
            <dl className="grid grid-cols-[130px_1fr] gap-y-1.5 font-mono text-[12px]">
              <dt className="text-muted">OpenClaw id</dt><dd>{agent.id}</dd>
              <dt className="text-muted">Installed</dt><dd>{status ? (status.installed ? "yes" : "no — run agents/scripts/install.sh --apply") : "…"}</dd>
              <dt className="text-muted">Model</dt><dd>{status?.model ?? "–"}</dd>
              <dt className="text-muted">Workspace</dt><dd>{status ? (status.workspace ? "present" : "missing") : "…"}</dd>
              <dt className="text-muted">Last answer</dt><dd>{status?.lastActivity ? `${ago(status.lastActivity.at)} · ${(status.lastActivity.ms / 1000).toFixed(0)} s` : "none since the server started"}</dd>
              <dt className="text-muted">Owner</dt><dd>{agent.owner}</dd>
            </dl>
            {last && (
              <div className={`mt-3 border-l-2 pl-3 text-[12.5px] ${last.ok ? "border-emerald-500" : "border-red-500"}`}>
                <p className="font-mono text-[11px] text-muted">Live test {ago(last.at)} · {(last.ms / 1000).toFixed(0)} s{last.mode ? ` · ${last.mode}` : ""}</p>
                <p className="mt-1 whitespace-pre-line text-ink-soft">{last.detail}</p>
              </div>
            )}
          </Section>
        </div>

        <div className="mt-auto flex gap-2 border-t border-line px-6 py-4">
          {agent.tier === "crew" && (
            <Link href={`/chat?agent=${agent.code}`} className="bg-acid px-4 py-2 text-[13px] font-medium text-on-acid hover:bg-acid/85">Open chat</Link>
          )}
          <button type="button" onClick={test} disabled={testing || !status?.installed} className="border border-line px-4 py-2 text-[13px] hover:border-ink/40 disabled:opacity-50" title="Runs one real turn: model, OpenClaw and the twin">
            {testing ? "Testing… (up to a few minutes)" : "Run a live test"}
          </button>
        </div>
      </aside>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <p className="eyebrow mb-2 !text-[10px]">{title}</p>
      {children}
    </section>
  );
}
