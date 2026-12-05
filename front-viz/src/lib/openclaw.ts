// Server only. Talks to the local OpenClaw: runs an agent turn through the `openclaw agent` CLI and reads
// the installed agents from ~/.openclaw/openclaw.json (never its secrets).
// The child process never receives the web app's secrets (human token, Exa key).
import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { connect } from "node:net";
import { homedir } from "node:os";
import { join } from "node:path";

const SECRET_ENV = /^(TWIN_HUMAN_TOKEN|EXA_API_KEY)/;
const GATEWAY_PORT = Number(process.env.OPENCLAW_GATEWAY_PORT ?? 18789);
const OC_HOME = process.env.OPENCLAW_HOME ?? join(homedir(), ".openclaw");

export type AgentAnswer = { ok: boolean; text: string; durationMs: number; error?: string; mode?: "gateway" | "local" };

/**
 * How to start the CLI. On Windows, npm installs `openclaw` as a .cmd shim that Node cannot run without
 * a shell (and a shell would let a chat message inject commands), so we run its entry script with Node.
 */
function launcher(): { file: string; pre: string[] } {
  const bin = process.env.OPENCLAW_BIN;
  if (bin && /\.(c|m)?js$/.test(bin)) return { file: process.execPath, pre: [bin] };
  if (bin) return { file: bin, pre: [] };
  if (process.platform === "win32" && process.env.APPDATA) {
    const entry = join(process.env.APPDATA, "npm", "node_modules", "openclaw", "openclaw.mjs");
    if (existsSync(entry)) return { file: process.execPath, pre: [entry] };
  }
  return { file: "openclaw", pre: [] };
}

function run(args: string[], timeoutMs: number): Promise<{ ok: boolean; out: string; err: string }> {
  const { file, pre } = launcher();
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !SECRET_ENV.test(k))) as NodeJS.ProcessEnv;
  return new Promise((resolve) => {
    execFile(/*turbopackIgnore: true*/ file, [...pre, ...args], { timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024, env, windowsHide: true }, (error, stdout, stderr) =>
      resolve({ ok: !error, out: String(stdout), err: String(stderr || (error?.message ?? "")) }),
    );
  });
}

/** Is the OpenClaw gateway listening? (TCP probe, no request sent.) */
export function gatewayUp(timeoutMs = 600): Promise<boolean> {
  return new Promise((resolve) => {
    const sock = connect({ host: "127.0.0.1", port: GATEWAY_PORT });
    const done = (v: boolean) => {
      sock.destroy();
      resolve(v);
    };
    sock.setTimeout(timeoutMs, () => done(false));
    sock.once("connect", () => done(true));
    sock.once("error", () => done(false));
  });
}

/** Runs one agent turn. Through the gateway when it runs, otherwise embedded (`--local`, same config). */
export async function runAgent(agentId: string, message: string, session: string): Promise<AgentAnswer> {
  const mode: "gateway" | "local" = (await gatewayUp()) ? "gateway" : "local";
  const args = ["agent", "--agent", agentId, "--json", "--session-key", `agent:${agentId}:webapp-${session}`, "--timeout", "420", "-m", message];
  if (mode === "local") args.splice(1, 0, "--local");
  const started = Date.now();
  const result = await run(args, 450_000);
  const parsed = parseAnswer(result.out);
  if (parsed) return { ...parsed, durationMs: parsed.durationMs || Date.now() - started, mode };
  const reason = result.err.match(/Reason: (.*)/)?.[1] ?? (result.ok ? "unreadable answer" : result.err.split("\n").find((l) => l.trim()) ?? "no answer");
  return { ok: false, text: "", durationMs: Date.now() - started, mode, error: `OpenClaw: ${reason.slice(0, 300)}` };
}

function parseAnswer(out: string): Omit<AgentAnswer, "mode"> | null {
  const start = out.indexOf("{");
  if (start < 0) return null;
  try {
    const json = JSON.parse(out.slice(start));
    // Gateway: {status, result: {payloads, meta}} ; embedded (--local): {payloads, meta}.
    const body = json.result ?? json;
    const text: string =
      (body.payloads ?? []).map((p: { text?: string }) => p.text ?? "").join("\n\n").trim() || body.meta?.finalAssistantVisibleText || "";
    const ok = (json.status == null || json.status === "ok") && !!text;
    return { ok, text, durationMs: body.meta?.durationMs ?? 0, error: ok ? undefined : json.error?.message ?? json.summary ?? "The agent returned no text." };
  } catch {
    return null;
  }
}

export type InstalledAgent = { id: string; name: string; model: string | null; skills: string[]; workspace: boolean; description: string | null };
export type OpenClawInfo = {
  cli: boolean;
  version: string | null;
  gateway: boolean;
  configFound: boolean;
  agents: InstalledAgent[];
  mcpServers: string[];
  modelCredentials: boolean;
};

let infoCache: { at: number; value: OpenClawInfo } | null = null;

/** What is really installed: CLI version, gateway, agents and MCP servers from the config (no secret read). */
export async function openclawInfo(maxAgeMs = 30_000): Promise<OpenClawInfo> {
  if (infoCache && Date.now() - infoCache.at < maxAgeMs) return infoCache.value;
  const [ver, gateway] = await Promise.all([run(["--version"], 20_000), gatewayUp()]);
  let agents: InstalledAgent[] = [];
  let mcpServers: string[] = [];
  let configFound = false;
  try {
    const cfg = JSON.parse(readFileSync(join(OC_HOME, "openclaw.json"), "utf8"));
    configFound = true;
    const entries: Record<string, Record<string, unknown>> = cfg?.agents?.entries ?? {};
    agents = Object.entries(entries).map(([id, e]) => ({
      id,
      name: String(e.name ?? id),
      model: typeof e.model === "string" ? e.model : null,
      skills: Array.isArray(e.skills) ? (e.skills as string[]) : [],
      workspace: typeof e.workspace === "string" && existsSync(e.workspace),
      description: typeof e.description === "string" ? e.description : null,
    }));
    mcpServers = Object.keys(cfg?.mcp?.servers ?? {});
  } catch {
    /* no config: OpenClaw not set up on this machine */
  }
  // Presence of the model provider key only (the value is never read into the web app's responses).
  let modelCredentials = false;
  try {
    modelCredentials = /^ANTHROPIC_API_KEY=.+/m.test(readFileSync(join(OC_HOME, ".env"), "utf8"));
  } catch {}
  const value: OpenClawInfo = {
    cli: ver.ok,
    version: ver.out.match(/OpenClaw\s+([\w.-]+)/)?.[1] ?? null,
    gateway,
    configFound,
    agents,
    mcpServers,
    modelCredentials,
  };
  infoCache = { at: Date.now(), value };
  return value;
}
