"use client";

// API & Connections: the real state of every integration, checked by the web server now (GET /api/status),
// with on-demand live tests (one agent turn, one Exa search). Nothing is shown as connected without a check.

import { useState, type ReactNode } from "react";
import ConnectAgent from "@/components/ConnectAgent";
import { AgentAvatar } from "@/components/shell/Pixel";
import { Card, Chip, PageHeader } from "@/components/ui";
import { AGENTS } from "@/lib/agentRoster";
import { ago, runTest, useStatus, type TestResult } from "@/lib/useStatus";

function Dot({ ok }: { ok: boolean | null }) {
  return <span className={`inline-block size-2 ${ok == null ? "bg-slate-400" : ok ? "bg-emerald-500" : "bg-red-500"}`} />;
}

function Tile({ title, ok, value, detail }: { title: string; ok: boolean | null; value: ReactNode; detail: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border border-line bg-white p-4">
      <p className="flex items-center gap-2 text-[13px] font-medium"><Dot ok={ok} />{title}</p>
      <p className="text-[15px] text-ink">{value}</p>
      <p className="font-mono text-[11px] text-muted">{detail}</p>
    </div>
  );
}

export default function ConnectionsPage() {
  const { status, refresh } = useStatus(15000);
  const [testing, setTesting] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, TestResult>>({});

  const test = async (key: string, target: "exa" | "agent", agent?: string) => {
    setTesting(key);
    try {
      const r = await runTest(target, agent);
      setResults((m) => ({ ...m, [key]: r }));
    } finally {
      setTesting(null);
      refresh();
    }
  };
  const s = status;
  const exaLast = results.exa ?? s?.exa.lastTest ?? null;

  return (
    <div className="pb-12">
      <PageHeader eyebrow="Workspace" title="API & Connections">
        <span className="font-mono text-[11px] text-muted">{s ? `checked ${ago(s.checkedAt)}` : "checking…"}</span>
        <button type="button" onClick={refresh} className="border border-line px-3 py-1.5 text-[13px] hover:border-ink/40">Check now</button>
      </PageHeader>

      <div className="grid grid-cols-1 gap-3 px-8 sm:grid-cols-2 xl:grid-cols-3">
        <Tile
          title="Digital twin API"
          ok={s ? s.twin.ok : null}
          value={s ? (s.twin.ok ? `Live · minute ${s.twin.minute}${s.twin.paused ? " · paused" : ""}` : "Unreachable") : "…"}
          detail={s ? `${s.twin.url}/api/v1 · ${s.twin.ok ? `${s.twin.latencyMs} ms` : s.twin.error}` : ""}
        />
        <Tile
          title="Twin MCP server"
          ok={s ? s.mcp.ok : null}
          value={s ? (s.mcp.ok ? "Up · agent key required" : "Not answering as expected") : "…"}
          detail={s ? `${s.mcp.url} · ${s.mcp.ok ? `refuses unauthenticated calls (HTTP 401) · ${s.mcp.latencyMs} ms` : s.mcp.error}` : ""}
        />
        <Tile
          title="OpenClaw"
          ok={s ? s.openclaw.cli && s.openclaw.configFound : null}
          value={s ? (s.openclaw.cli ? `v${s.openclaw.version} · gateway ${s.openclaw.gateway ? "running" : "not running"}` : "CLI not found") : "…"}
          detail={s ? `MCP servers: ${s.openclaw.mcpServers.join(", ") || "none"}${s.openclaw.gateway ? "" : " · agents run embedded (slower)"}` : ""}
        />
        <Tile
          title="Claude (model provider)"
          ok={s ? s.claude.credentials && s.claude.models.length > 0 : null}
          value={s ? s.claude.models.join(", ") || "no model configured" : "…"}
          detail={s ? (s.claude.credentials ? "API key present in OpenClaw's environment (value never read here)" : "No ANTHROPIC_API_KEY in ~/.openclaw/.env") : ""}
        />
        <Tile
          title="Exa web search"
          ok={s ? (exaLast ? exaLast.ok : s.exa.configured) : null}
          value={s ? (s.exa.configured ? (exaLast ? (exaLast.ok ? "Working" : "Last test failed") : "Key configured · not tested yet") : "No key") : "…"}
          detail={exaLast ? `test ${ago(exaLast.at)} · ${exaLast.ms} ms · ${exaLast.detail}` : "EXA_API_KEY on the web server"}
        />
        <Tile
          title="Agents ops service"
          ok={s ? s.ops.ok : null}
          value={s ? (s.ops.ok ? `Up · ${s.ops.badges} technician badges` : "Unreachable") : "…"}
          detail={s ? `${s.ops.url} · ${s.ops.ok ? `${s.ops.latencyMs} ms` : "start: agents/ops/server.py"}` : ""}
        />
      </div>
      <div className="mt-2 px-8">
        <button type="button" disabled={testing != null || !s?.exa.configured} onClick={() => test("exa", "exa")} className="border border-line bg-white px-3 py-1.5 text-[12.5px] hover:border-ink/40 disabled:opacity-50">
          {testing === "exa" ? "Searching…" : "Test Exa with a real search"}
        </button>
      </div>

      <div className="mt-6 px-8">
        <Card title="Agents in OpenClaw" bodyClassName="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-[13px]">
              <thead>
                <tr className="eyebrow border-b border-line text-left !text-[10px]">
                  {["Agent", "OpenClaw id", "Installed", "Model", "Skills", "Last answer", "Live test", ""].map((h) => <th key={h} className="px-4 py-2.5 font-normal">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {[...AGENTS].sort((x, y) => (x.tier === y.tier ? 0 : x.tier === "crew" ? -1 : 1)).map((a) => {
                  const st = s?.agents.find((x) => x.id === a.id);
                  const last = results[a.id] ?? st?.lastTest ?? null;
                  return (
                    <tr key={a.id} className="border-b border-line/70 align-top">
                      <td className="px-4 py-2.5">
                        <span className="flex items-center gap-2"><AgentAvatar seed={a.id} size={22} color={a.accent} /><b className="font-medium">{a.code}</b></span>
                        {a.tier === "background" && <span className="mt-0.5 block font-mono text-[10.5px] text-muted">background · via ATLAS</span>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[12px]">{a.id}</td>
                      <td className="px-4 py-2.5">{st ? <Chip tone={st.installed ? "ok" : "bad"}>{st.installed ? "yes" : "no"}</Chip> : "…"}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[12px]">{st?.model ?? "–"}</td>
                      <td className="px-4 py-2.5 font-mono text-[11.5px] text-muted">{st?.skills.join(", ") || "–"}</td>
                      <td className="px-4 py-2.5 font-mono text-[11.5px]">{st?.lastActivity ? ago(st.lastActivity.at) : "–"}</td>
                      <td className="max-w-[260px] px-4 py-2.5 text-[12px]">
                        {last ? (
                          <span className={last.ok ? "text-emerald-700" : "text-red-700"} title={last.detail}>
                            {last.ok ? "passed" : "failed"} · {ago(last.at)} · {(last.ms / 1000).toFixed(0)} s
                            <span className="block truncate text-muted">{last.detail}</span>
                          </span>
                        ) : (
                          <span className="text-muted">not run</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button type="button" disabled={testing != null || !st?.installed} onClick={() => test(a.id, "agent", a.id)} className="border border-line px-2.5 py-1 text-[12px] hover:border-ink/40 disabled:opacity-50">
                          {testing === a.id ? "Testing…" : "Test"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="border-t border-line px-4 py-2.5 text-[11.5px] text-muted">
            A live test runs one real turn: Claude through OpenClaw, with the agent&apos;s skills and the twin&apos;s MCP tools. It takes 30 s to a few minutes and uses model tokens.
          </p>
        </Card>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 px-8 xl:grid-cols-2">
        <Card title="API reference">
          <ul className="flex flex-col gap-2.5 text-[13px] leading-relaxed">
            <li><b className="font-medium">Twin API</b> <code className="font-mono text-[12px]">/api/v1</code>: state, variables, history, alarms, audit, history archive (read: open; write: agent key or human token).</li>
            <li><b className="font-medium">Live stream</b> <code className="font-mono text-[12px]">/api/v1/stream</code>: server-sent events, one message per simulated minute.</li>
            <li><b className="font-medium">MCP server</b> <code className="font-mono text-[12px]">POST /mcp</code> on the twin: 23 tools for agents (get_state, simulate, propose_action, archive_*…). Agents can never approve or acknowledge.</li>
            <li><b className="font-medium">Human actions</b> <code className="font-mono text-[12px]">/api/human</code>: relay of this web app, adds the human token on the server and signs with your profile name.</li>
            <li><b className="font-medium">Ops service</b> <code className="font-mono text-[12px]">:8001</code>: technician badges, work orders, crew memory and scores.</li>
            <li><b className="font-medium">Status</b> <code className="font-mono text-[12px]">/api/status</code>: the checks shown on this page, as JSON.</li>
          </ul>
        </Card>
        <ConnectAgent />
      </div>
    </div>
  );
}
