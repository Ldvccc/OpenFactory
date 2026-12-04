// Workflow engine: chains twin commands, waits on twin events, scores the agent and asks agents for reports.
// Runs in the browser. Twin commands use the human token of the browser session (never given to agents).

import { humanPost } from "./humanApi";
import type { RawState } from "./TwinProvider";
import type { LiveTwinState as TwinState, TwinDecision } from "./twinClient";

export type StepKind = "reset" | "demo" | "wait_decision" | "score" | "if_risk" | "if_lost" | "ask";

export type Step = {
  id: string;
  kind: StepKind;
  scenario?: "wear" | "overload";
  timeoutS?: number;
  threshold?: number;
  agent?: string;
  prompt?: string;
};

export type Workflow = { id: string; name: string; description: string; steps: Step[]; builtin?: boolean };

export type LogLine = { at: number; level: "info" | "ok" | "warn" | "err"; text: string; report?: string };

export type RunResult = {
  id: string;
  workflow: string;
  startedAt: number;
  durationS: number;
  verdict: "pass" | "warn" | "fail";
  timeToProposalMin: number | null;
  chosen: string | null;
  bestOption: string | null;
  risk: string | null;
  reports: number;
};

export const STEP_LABEL: Record<StepKind, string> = {
  reset: "Reset the twin",
  demo: "Inject a scenario",
  wait_decision: "Wait for the agent's proposal",
  score: "Score the decision",
  if_risk: "If high risk: ask an agent",
  if_lost: "If losses > threshold: ask an agent",
  ask: "Ask for a report",
};

let n = 0;
export const sid = () => `s${Date.now().toString(36)}${(n++).toString(36)}`;

export const BUILTIN: Workflow[] = [
  {
    id: "wear-test",
    name: "Body-in-white wear test",
    description: "Injects the wear, measures the line chief's reaction time, checks it picks the cheapest option, asks for a review if risky.",
    builtin: true,
    steps: [
      { id: "a1", kind: "reset" },
      { id: "a2", kind: "demo", scenario: "wear" },
      { id: "a3", kind: "wait_decision", timeoutS: 240 },
      { id: "a4", kind: "score" },
      { id: "a5", kind: "if_risk", agent: "of-critic", prompt: "Review decision {decision} on incident {incident}. What is the flaw? Answer in 5 bullet points." },
      { id: "a6", kind: "ask", agent: "of-chief", prompt: "Write the test report: incident {incident}, option {chosen} chosen in {ttp} simulated min. What should we keep in mind next time?" },
    ],
  },
  {
    id: "overload-test",
    name: "Overspeed test +10 %",
    description: "Requests 10 % more rate, checks the agent spots the bottleneck and prices the impact on the shift.",
    builtin: true,
    steps: [
      { id: "b1", kind: "reset" },
      { id: "b2", kind: "demo", scenario: "overload" },
      { id: "b3", kind: "wait_decision", timeoutS: 240 },
      { id: "b4", kind: "score" },
      { id: "b5", kind: "if_lost", threshold: 5, agent: "of-market", prompt: "The line will lose {lost} vehicles. Is there a material shortage risk or a supplier cost to anticipate?" },
      { id: "b6", kind: "ask", agent: "of-chief", prompt: "Overspeed test report: bottleneck, vehicles lost, recommendation." },
    ],
  },
  {
    id: "shift-audit",
    name: "Shift audit (no injection)",
    description: "No disturbance: the agent audits the real state of the line and writes an OEE report for the next shift.",
    builtin: true,
    steps: [{ id: "c1", kind: "ask", agent: "of-chief", prompt: "Audit of the current shift for the handover: OEE and its three components, bottleneck, risks for the next 60 minutes, one priority action." }],
  },
];

type Ctx = {
  getState: () => { mapped: TwinState | null; raw: RawState | null };
  log: (l: Omit<LogLine, "at">) => void;
  signal: { cancelled: boolean };
};

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function lostOf(o: { projected?: Record<string, unknown> | null } | undefined): number | null {
  const p = o?.projected ?? {};
  for (const key of ["vehicles_lost", "lost_vehicles", "delta_veh"]) if (typeof p[key] === "number") return Math.abs(p[key] as number);
  return null;
}

function fill(t: string, vars: Record<string, string | number | null>) {
  return t.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? "?"));
}

async function ask(agent: string, question: string, ctx: Ctx) {
  ctx.log({ level: "info", text: `→ ${agent} : ${question}` });
  const res = await fetch("/api/copilot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ agent, question }) });
  const json = await res.json().catch(() => ({ ok: false, error: "unreadable answer" }));
  if (!json.ok) throw new Error(json.error ?? "agent unavailable");
  ctx.log({ level: "ok", text: `${agent} answered in ${Math.round((json.durationMs ?? 0) / 1000)} s`, report: json.text });
}

export async function runWorkflow(wf: Workflow, ctx: Ctx): Promise<RunResult> {
  const started = Date.now();
  let decision: TwinDecision | null = null;
  let scenarioT0: number | null = null;
  let ttp: number | null = null;
  let best: string | null = null;
  let verdict: RunResult["verdict"] = "pass";
  let reports = 0;
  const vars = () => ({
    decision: decision?.id ?? null,
    incident: decision?.incident ?? null,
    chosen: decision?.chosen ?? null,
    ttp,
    lost: lostOf(decision?.options.find((o) => o.action === decision?.chosen)),
  });

  for (const step of wf.steps) {
    if (ctx.signal.cancelled) {
      ctx.log({ level: "warn", text: "Workflow interrompu." });
      verdict = "fail";
      break;
    }
    ctx.log({ level: "info", text: `▸ ${STEP_LABEL[step.kind]}` });
    try {
      if (step.kind === "reset") {
        const r = await humanPost("/reset");
        if (!r.ok) throw new Error(r.error);
        await wait(1500);
      } else if (step.kind === "demo") {
        const body = step.scenario === "overload" ? { scenario: "overload", x: 10, speed: 30 } : { scenario: "wear", speed: 30 };
        const r = await humanPost("/demo", body);
        if (!r.ok) throw new Error(r.error);
        scenarioT0 = ctx.getState().mapped?.t ?? 0;
        ctx.log({ level: "ok", text: `Scenario ${step.scenario} injected at t=${scenarioT0}` });
      } else if (step.kind === "wait_decision") {
        const known = new Set((ctx.getState().mapped?.decisions ?? []).map((d) => d.id));
        const deadline = Date.now() + (step.timeoutS ?? 240) * 1000;
        while (Date.now() < deadline && !ctx.signal.cancelled) {
          const d = (ctx.getState().mapped?.decisions ?? []).find((x) => !known.has(x.id));
          if (d) {
            decision = d;
            break;
          }
          await wait(1500);
        }
        if (!decision) throw new Error("no agent proposal before the timeout");
        ttp = scenarioT0 != null ? decision.t - scenarioT0 : null;
        ctx.log({ level: "ok", text: `Proposal ${decision.id}: option ${decision.chosen}, risk ${decision.risk}${ttp != null ? `, ${ttp} simulated min after the injection` : ""}` });
      } else if (step.kind === "score") {
        if (!decision) throw new Error("nothing to score (no decision)");
        const scored = decision.options.map((o) => ({ a: o.action, lost: lostOf(o) })).filter((o) => o.lost != null);
        if (scored.length) {
          best = scored.reduce((a, b) => ((b.lost as number) < (a.lost as number) ? b : a)).a;
          const ok = best === decision.chosen;
          if (!ok) verdict = "warn";
          ctx.log({ level: ok ? "ok" : "warn", text: ok ? `Chosen option = best simulated option (${best}).` : `Option ${decision.chosen} chosen, the simulation preferred ${best}.` });
        } else {
          ctx.log({ level: "info", text: "No priced projection of the options: scoring limited to the delay." });
        }
        if (ttp != null && ttp > 10) {
          verdict = "warn";
          ctx.log({ level: "warn", text: `Slow reaction: ${ttp} simulated min (target ≤ 10).` });
        }
      } else if (step.kind === "if_risk") {
        if (decision && decision.risk !== "low") {
          await ask(step.agent ?? "of-critic", fill(step.prompt ?? "", vars()), ctx);
          reports++;
        } else ctx.log({ level: "info", text: "Condition false (low risk): step skipped." });
      } else if (step.kind === "if_lost") {
        const lost = vars().lost;
        if (lost != null && lost > (step.threshold ?? 0)) {
          await ask(step.agent ?? "of-chief", fill(step.prompt ?? "", vars()), ctx);
          reports++;
        } else ctx.log({ level: "info", text: `Condition false (losses ${lost ?? "?"} ≤ ${step.threshold ?? 0}): step skipped.` });
      } else if (step.kind === "ask") {
        await ask(step.agent ?? "of-chief", fill(step.prompt ?? "", vars()), ctx);
        reports++;
      }
    } catch (e) {
      ctx.log({ level: "err", text: e instanceof Error ? e.message : String(e) });
      verdict = "fail";
      break;
    }
  }

  return {
    id: sid(),
    workflow: wf.name,
    startedAt: started,
    durationS: Math.round((Date.now() - started) / 1000),
    verdict,
    timeToProposalMin: ttp,
    chosen: decision?.chosen ?? null,
    bestOption: best,
    risk: decision?.risk ?? null,
    reports,
  };
}
