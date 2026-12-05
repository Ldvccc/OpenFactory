"use client";

// Real connection status (GET /api/status), shared by the Agents, Connections and Settings pages.
import { useCallback, useEffect, useState } from "react";

export type TestResult = { ok: boolean; at: number; ms: number; detail: string; mode?: string };
export type AgentStatus = {
  id: string;
  code: string;
  installed: boolean;
  model: string | null;
  skills: string[];
  workspace: boolean;
  lastTest: TestResult | null;
  lastActivity: TestResult | null;
};
export type Status = {
  checkedAt: number;
  twin: { ok: boolean; url: string; latencyMs: number; minute: number | null; paused: boolean | null; speed: number | null; schemaVersion: string | null; error: string | null };
  mcp: { ok: boolean; url: string; status: number | null; latencyMs: number; error: string | null };
  ops: { ok: boolean; url: string; badges: number | null; latencyMs: number; error: string | null };
  openclaw: { cli: boolean; version: string | null; gateway: boolean; configFound: boolean; mcpServers: string[] };
  claude: { provider: string | null; models: string[]; credentials: boolean };
  exa: { configured: boolean; lastTest: TestResult | null };
  humanToken: boolean;
  agentsEnabled: boolean;
  agents: AgentStatus[];
};

export function useStatus(intervalMs = 20000) {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState(false);
  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/status", { cache: "no-store" });
      setStatus(await res.json());
      setError(false);
    } catch {
      setError(true);
    }
  }, []);
  useEffect(() => {
    // First load after mount, then a steady refresh (statuses are real checks, not cached forever).
    const first = setTimeout(refresh, 0);
    const id = setInterval(refresh, intervalMs);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [refresh, intervalMs]);
  return { status, error, refresh };
}

export async function runTest(target: "exa" | "agent", agent?: string): Promise<TestResult> {
  const res = await fetch("/api/status/test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ target, agent }) });
  return res.json();
}

/** "12 s ago", "3 min ago"… for timestamps of real checks. */
export function ago(at: number | null | undefined): string {
  if (!at) return "never";
  const s = Math.max(0, Math.round((Date.now() - at) / 1000));
  if (s < 60) return `${s} s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return `${Math.round(s / 3600)} h ago`;
}
