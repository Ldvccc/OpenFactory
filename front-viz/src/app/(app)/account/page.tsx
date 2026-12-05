"use client";

// Account: parameters of this browser, and API & MCP access to the twin.

import { useEffect, useState } from "react";
import ConnectAgent from "@/components/ConnectAgent";
import ThemeToggle from "@/components/shell/ThemeToggle";
import { Card, PageHeader } from "@/components/ui";

const PREFS = [
  { key: "of.alarms.sound", label: "Beep on new critical alarms", help: "Played on the Alarms page while it is open." },
  { key: "of.sidebar.collapsed", label: "Collapsed menu", help: "Icons only, more room for the line (reload to apply)." },
] as const;

export default function AccountPage() {
  const [prefs, setPrefs] = useState<Record<string, boolean>>({});

  useEffect(() => {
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
      <PageHeader eyebrow="Account" title="Parameters" />

      <div className="grid grid-cols-1 gap-4 px-8 xl:grid-cols-2">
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

        <Card title="API & MCP">
          <div id="api" className="scroll-mt-20">
            <ul className="flex flex-col gap-2 text-[13px]">
              <li><b>Twin API</b> <code className="font-mono text-[12px]">/api/v1</code>: state, variables, history, alarms, audit, planning (read: open; write: agent key or human token).</li>
              <li><b>Live stream</b> <code className="font-mono text-[12px]">/api/v1/stream</code>: server-sent events, one message per simulated minute.</li>
              <li><b>MCP server</b> <code className="font-mono text-[12px]">POST /mcp</code> on the twin: 23 tools for agents (get_state, simulate, propose_action, planning_*, archive_*…). Agents can never approve or acknowledge.</li>
              <li><b>Human actions</b> from this app go through <code className="font-mono text-[12px]">/api/human</code> with the human token (TWIN_HUMAN_TOKEN on the server, or typed once in the browser).</li>
            </ul>
            <p className="mt-3 text-[12px] text-muted">Full reference: shared/API.md and shared/AGENT_INTEGRATION.md in the repository.</p>
          </div>
        </Card>
      </div>

      <div className="mt-4 px-8">
        <ConnectAgent />
      </div>
    </div>
  );
}
