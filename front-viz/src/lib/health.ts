// Server only. Real connection checks for the API & Connections page, Settings and the agent cards.
// Nothing here is assumed: every status comes from a request made now, or from the last real test
// (with its time), and says so.
import { exaConfigured, exaSearch } from "./exa";
import { openclawInfo, runAgent } from "./openclaw";
import { AGENTS } from "./agentRoster";

const TWIN = (process.env.TWIN_API_URL ?? "http://127.0.0.1:8080").replace(/\/$/, "");
const OPS = (process.env.OPS_API_URL ?? process.env.NEXT_PUBLIC_OPS_URL ?? "http://127.0.0.1:8001").replace(/\/$/, "");

export type TestResult = { ok: boolean; at: number; ms: number; detail: string; mode?: string };
type Store = { agentTests: Record<string, TestResult>; agentActivity: Record<string, TestResult>; exa: TestResult | null };

// One store per server process (survives hot reloads in development).
const g = globalThis as unknown as { __ofHealth?: Store };
const store: Store = (g.__ofHealth ??= { agentTests: {}, agentActivity: {}, exa: null });

export function recordActivity(agentId: string, r: TestResult) {
  store.agentActivity[agentId] = r;
}

async function timed<T>(fn: () => Promise<T>): Promise<{ ms: number; value?: T; error?: string }> {
  const t0 = Date.now();
  try {
    const value = await fn();
    return { ms: Date.now() - t0, value };
  } catch (e) {
    return { ms: Date.now() - t0, error: e instanceof Error ? e.message : String(e) };
  }
}

async function checkTwin() {
  const r = await timed(async () => {
    const res = await fetch(`${TWIN}/api/v1/state?view=summary`, { cache: "no-store", signal: AbortSignal.timeout(3000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()).state;
  });
  const s = r.value;
  return {
    ok: !!s,
    url: TWIN,
    latencyMs: r.ms,
    minute: s?.clock?.sim_minute ?? null,
    paused: s?.clock?.paused ?? null,
    speed: s?.clock?.speed ?? null,
    schemaVersion: s?.schema_version ?? null,
    error: r.error ?? null,
  };
}

/** The MCP server must answer and refuse a request without the agent key (the web app never holds it). */
async function checkMcp() {
  const r = await timed(async () => {
    const res = await fetch(`${TWIN}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      signal: AbortSignal.timeout(3000),
    });
    return res.status;
  });
  return { ok: r.value === 401, url: `${TWIN}/mcp`, status: r.value ?? null, latencyMs: r.ms, error: r.error ?? (r.value != null && r.value !== 401 ? `unexpected HTTP ${r.value}` : null) };
}

async function checkOps() {
  const r = await timed(async () => {
    const res = await fetch(`${OPS}/badges`, { cache: "no-store", signal: AbortSignal.timeout(2500) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return ((await res.json()) as unknown[]).length;
  });
  return { ok: r.value != null, url: OPS, badges: r.value ?? null, latencyMs: r.ms, error: r.error ?? null };
}

export async function status() {
  const [twin, mcp, ops, oc] = await Promise.all([checkTwin(), checkMcp(), checkOps(), openclawInfo()]);
  const installed = new Map(oc.agents.map((a) => [a.id, a]));
  const models = [...new Set(oc.agents.filter((a) => AGENTS.some((x) => x.id === a.id)).map((a) => a.model).filter(Boolean))];
  return {
    checkedAt: Date.now(),
    twin,
    mcp,
    ops,
    openclaw: { cli: oc.cli, version: oc.version, gateway: oc.gateway, configFound: oc.configFound, mcpServers: oc.mcpServers },
    claude: { provider: models[0]?.split("/")[0] ?? null, models, credentials: oc.modelCredentials },
    exa: { configured: exaConfigured(), lastTest: store.exa },
    humanToken: !!process.env.TWIN_HUMAN_TOKEN,
    agentsEnabled: process.env.OPENCLAW_COPILOT === "1",
    agents: AGENTS.map((a) => {
      const i = installed.get(a.id);
      return {
        id: a.id,
        code: a.code,
        installed: !!i,
        model: i?.model ?? null,
        skills: i?.skills ?? [],
        workspace: i?.workspace ?? false,
        lastTest: store.agentTests[a.id] ?? null,
        lastActivity: store.agentActivity[a.id] ?? null,
      };
    }),
  };
}

const HEALTH_PROMPT =
  "Connection test from the OpenFactory web app. Reply in English, two lines at most: your role, then, if you can read the digital twin, the current simulated minute and the number of open alarms.";

export async function testAgent(agentId: string): Promise<TestResult> {
  const a = AGENTS.find((x) => x.id === agentId);
  if (!a) return { ok: false, at: Date.now(), ms: 0, detail: "Unknown agent." };
  const r = await runAgent(a.id, `${a.chatPrefix ?? ""}${HEALTH_PROMPT}`, `health-${Date.now()}`);
  const res: TestResult = { ok: r.ok, at: Date.now(), ms: r.durationMs, detail: (r.ok ? r.text : r.error ?? "No answer.").slice(0, 400), mode: r.mode };
  store.agentTests[a.id] = res;
  if (r.ok) store.agentActivity[a.id] = res;
  return res;
}

export async function testExa(): Promise<TestResult> {
  const t0 = Date.now();
  try {
    const s = await exaSearch("automotive spot welding electrode caps supplier");
    store.exa = { ok: s.length > 0, at: Date.now(), ms: Date.now() - t0, detail: s.length ? `${s.length} results, e.g. ${new URL(s[0].url).hostname}` : "No result." };
  } catch (e) {
    store.exa = { ok: false, at: Date.now(), ms: Date.now() - t0, detail: e instanceof Error ? e.message : "Search failed." };
  }
  return store.exa;
}
