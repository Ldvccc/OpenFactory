import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import path from "node:path";
import { byokEnabled, checkKey, copilotOn, dropKey, fail, readKey } from "@/lib/byok";
import { exaEnabled, webSearch, withWebSources, type WebSource } from "@/lib/exa";

// Copilot bridge to the OpenClaw agents. Two ways to run a turn:
// 1. Personal key (default): the user saved their own Anthropic key (see ./key/route.ts). The turn runs
//    with `openclaw agent exec --auth-env-only` in the agent's workspace, so it keeps the agent's
//    SOUL.md, skills and twin MCP access but bills only that user's key.
// 2. Shared gateway: only when OPENCLAW_SHARED=1 (the host's own laptop); uses the host's OpenClaw login.
// Disabled entirely unless OPENCLAW_COPILOT=1.

const AGENTS = new Set(["of-chief", "of-market", "of-critic", "of-coach", "of-machines"]);
const MAX_QUESTION = 2000;
const MAX_HISTORY = 6;
const MAX_TURN_CHARS = 1500;
// Only these reach a personal run: no server secret, no other provider credential, no OpenClaw token.
// HOME stays so OpenClaw finds its config; the agents' own tool permissions keep them out of it.
const ENV_ALLOW = /^(PATH|HOME|USER|LOGNAME|SHELL|LANG|LC_[A-Z]+|TMPDIR|TZ|OPENCLAW_STATE_DIR|OPENCLAW_CONFIG_PATH|OPENCLAW_PROFILE)$/;

type Turn = { role: "user" | "agent"; text: string };
type Body = { question?: string; agent?: string; session?: string; mode?: "copilot" | "raw"; history?: Turn[]; web?: boolean };
type Extra = { sources: WebSource[]; webError: string | null };
type Payload = { text?: string };

/** Runs the OpenClaw CLI. `stdin` carries the user's text, so it can never be read as a CLI option. */
function run(args: string[], env: NodeJS.ProcessEnv, stdin?: string): Promise<{ ok: boolean; out: string; err: string }> {
  return new Promise((resolve) => {
    const child = execFile(/*turbopackIgnore: true*/ process.env.OPENCLAW_BIN ?? "openclaw", args, { timeout: 260_000, maxBuffer: 8 * 1024 * 1024, env }, (error, stdout, stderr) =>
      resolve({ ok: !error, out: stdout, err: stderr || (error?.message ?? "") }),
    );
    child.stdin?.end(stdin ?? "");
  });
}

function parseJson<T>(out: string): T | null {
  try {
    return JSON.parse(out) as T;
  } catch {
    return null;
  }
}

const joinPayloads = (p: Payload[] | undefined) => (p ?? []).map((x) => x.text ?? "").join("\n\n").trim();

function envWithKey(apiKey: string): NodeJS.ProcessEnv {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => ENV_ALLOW.test(k))) as NodeJS.ProcessEnv;
  env.ANTHROPIC_API_KEY = apiKey;
  return env;
}

/** exec turns are isolated, so the last exchanges travel after the question (keywords like COPILOTE. stay first). */
function withHistory(message: string, history: Turn[] | undefined): string {
  const turns = (Array.isArray(history) ? history : [])
    .filter((t) => (t?.role === "user" || t?.role === "agent") && typeof t.text === "string")
    .slice(-MAX_HISTORY)
    .map((t) => `${t.role === "user" ? "Utilisateur" : "Agent"} : ${t.text.slice(0, MAX_TURN_CHARS)}`);
  return turns.length ? `${message}\n\n(Contexte : échanges précédents de cette conversation, du plus ancien au plus récent.)\n${turns.join("\n")}` : message;
}

async function runPersonal(req: Request, apiKey: string, agent: string, session: string, message: string, history: Turn[] | undefined, extra: Extra) {
  const started = Date.now();
  const wsRoot = process.env.OPENCLAW_WORKSPACES ?? path.join(homedir(), ".openclaw", "workspaces-openfactory");
  const model = process.env.COPILOT_MODEL ?? "anthropic/claude-sonnet-5-5";
  const args = ["agent", "exec", "--auth-env-only", "--cwd", path.join(wsRoot, agent), "--model", model, "--json", "--timeout", "240", "--message-file", "-"];
  const r = await run(args, envWithKey(apiKey), withHistory(message, history));
  const json = parseJson<{ ok?: boolean; final?: string; payloads?: Payload[]; model?: string; error?: { message?: string } }>(r.out);
  if (!json) return fail("The agent did not answer (is OpenClaw installed on the server?).", 502, { detail: r.err.slice(-300) });
  if (!json.ok) {
    // Ask Anthropic directly whether the key is the problem rather than guessing from the message.
    if ((await checkKey(apiKey)).rejected) {
      await dropKey(req);
      return fail("Anthropic refused your key (revoked). Add a new one in the copilot.", 401, { needKey: true });
    }
    return fail(json.error?.message ?? "Agent error.", 502);
  }
  const text = json.final || joinPayloads(json.payloads);
  return Response.json({ ok: true, agent, session, text, durationMs: Date.now() - started, model: json.model ?? model, billing: "personal", ...extra });
}

async function runShared(agent: string, session: string, message: string, extra: Extra) {
  const started = Date.now();
  const args = ["agent", "--agent", agent, "--json", "--session-key", `agent:${agent}:webapp-${session}`, "--timeout", "240", `--message=${message}`]; // inline form: text starting with "--" stays a value
  const r = await run(args, process.env);
  if (!r.ok) return fail("The agent did not answer (is the OpenClaw gateway running?).", 502, { detail: r.err.slice(-400) });
  type Shared = { status?: string; result?: { payloads?: Payload[]; meta?: { finalAssistantVisibleText?: string; durationMs?: number; systemPromptReport?: { model?: string } } } };
  const json = parseJson<Shared>(r.out);
  if (!json) return fail("Unreadable answer from the agent.", 502);
  const meta = json.result?.meta;
  if (json.status !== "ok") return fail(`The agent run ended with status "${json.status ?? "unknown"}".`, 502);
  return Response.json({
    ok: true,
    agent,
    session,
    text: joinPayloads(json.result?.payloads) || meta?.finalAssistantVisibleText || "",
    durationMs: meta?.durationMs ?? Date.now() - started,
    model: meta?.systemPromptReport?.model ?? null,
    billing: "shared",
    ...extra,
  });
}

export async function POST(req: Request) {
  if (!copilotOn()) return fail("Copilot disabled: add OPENCLAW_COPILOT=1 to front-viz/.env.local.", 503);
  const body = (await req.json().catch(() => ({}))) as Body;
  const question = String(body.question ?? "").trim().slice(0, MAX_QUESTION);
  const agent = AGENTS.has(String(body.agent)) ? String(body.agent) : "of-chief";
  const session = typeof body.session === "string" && /^[a-z0-9-]{4,64}$/i.test(body.session) ? body.session : randomUUID();
  if (!question) return fail("Empty question.", 400);

  // Keyword routes the chief to its read-only "COPILOTE." mode (see agents/workspaces/of-chief/SOUL.md).
  const base = agent === "of-chief" && body.mode !== "raw" ? `COPILOTE. ${question}` : question;

  // Optional web search (Exa): results go to the agent as numbered external sources, and back to the UI.
  const extra: Extra = { sources: [], webError: null };
  if (body.web) {
    if (!exaEnabled()) extra.webError = "Web search is off: set EXA_API_KEY in front-viz/.env.local.";
    else extra.sources = await webSearch(question).catch((e: Error) => ((extra.webError = `Web search failed: ${e.message}`), []));
  }
  const message = withWebSources(base, extra.sources);
  const apiKey = await readKey();
  if (apiKey) return runPersonal(req, apiKey, agent, session, message, body.history, extra);
  if (process.env.OPENCLAW_SHARED === "1") return runShared(agent, session, message, extra);
  if (!byokEnabled()) return fail("No way to run the agents: set COPILOT_COOKIE_SECRET (personal keys) or OPENCLAW_SHARED=1 in front-viz/.env.local.", 503);
  return fail("Add your Anthropic API key to use the agents.", 401, { needKey: true });
}
