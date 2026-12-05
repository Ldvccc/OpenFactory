// The agent crew as shown in the web app. Display names only: the OpenClaw ids (of-chief…) stay as they
// are in agents/, so Sacha's and Antoine's setup keeps working. Everything listed here (skills, twin
// tools, actions) matches what the agent really has in agents/openclaw/open-factory.patch.json5 and
// its SOUL.md: no capability is advertised that the agent cannot use.

export type AgentAction = {
  label: string;
  /** Message sent to the agent. `{input}` is replaced by what the user typed (the action then asks for it). */
  prompt: string;
  input?: string; // placeholder of the input asked before sending
  web?: boolean; // run an Exa search first and give the sources to the agent
};

export type AgentDef = {
  code: string; // display name (ATLAS…)
  id: string; // OpenClaw agent id
  title: string;
  /** One sentence, shown on the agent card and at the top of its chat. */
  role: string;
  accent: string; // identity colour (CSS colour)
  responsibilities: string[];
  /** OpenClaw skills installed in its workspace (agents/skills, openclaw/). */
  skills: string[];
  /** Digital twin MCP tools it uses (see shared/AGENT_INTEGRATION.md). */
  twinTools: string[];
  /** Other services it calls. */
  services: string[];
  boundaries: string[];
  prompts: string[]; // suggested questions in the chat
  actions: AgentAction[]; // one-click tasks in the chat
  webDefault: boolean; // Exa web search on by default in its chat
  /**
   * crew: shown in the app (chat, Agents page). background: installed in OpenClaw and called by ATLAS
   * behind the scenes (see agents/workspaces/of-chief/SOUL.md); visible only on API & Connections.
   */
  tier: "crew" | "background";
  /** For background agents: when ATLAS calls it and what it brings back. */
  trigger?: string;
  owner: string;
  /** Prefix that puts the agent in its read-only chat mode (see its SOUL.md). */
  chatPrefix?: string;
};

const READ_TOOLS = ["get_state", "get_variables", "get_history", "get_forecast", "get_events"];

/** All six agents installed in OpenClaw (status checks, API & Connections). The app shows CREW. */
export const AGENTS: AgentDef[] = [
  {
    code: "ATLAS",
    id: "of-chief",
    title: "Plant Manager",
    role: "Oversees the whole plant, weighs the options and makes the strategic calls, always for a human to approve.",
    accent: "#1c1de6",
    responsibilities: [
      "Prioritises incidents by cost to the line",
      "Asks the engine to simulate the options before deciding",
      "Delegates to TITAN and MERCURY, and calls MEDIC, SENTINEL and ORACLE in the background",
      "Writes the shift summary and the decision log",
    ],
    skills: ["factory-twin", "twin-api", "factory-ops"],
    twinTools: [...READ_TOOLS, "simulate", "propose_action", "archive_similar", "archive_summary"],
    services: ["Ops service (tasks, memory, badges)"],
    boundaries: ["Cannot approve its own proposals", "Never touches safety signals", "Every figure comes from the engine"],
    prompts: [
      "Give me a plant briefing: OEE, gap to plan, open alarms and anything that needs a decision.",
      "What is the biggest risk to today's production target, and what would you do about it?",
      "Is there a pending decision? Recommend an option with its cost and risk.",
      "Compare this shift with last year's history: are we better or worse, and why?",
    ],
    actions: [
      { label: "Shift briefing", prompt: "Give me a concise shift briefing for the plant manager: KPIs, alarms, open faults, pending decisions and the next risk, with figures from the twin." },
      { label: "Handover report", prompt: "Write the shift handover report: what happened, what was decided and by whom, what is still open, what the next shift must watch." },
      { label: "Review a decision", prompt: "Review the pending decision in the twin. Simulate the options again if needed and recommend one, with vehicles lost, cost and risk." },
    ],
    webDefault: false,
    tier: "crew",
    owner: "Sacha",
    chatPrefix: "COPILOTE. ",
  },
  {
    code: "MERCURY",
    id: "of-market",
    title: "Procurement Manager",
    role: "Finds suppliers, prices and purchasing opportunities on the web with Exa, and always cites its sources.",
    accent: "#0f9d8a",
    responsibilities: [
      "Tracks raw material and spare part prices",
      "Finds alternative suppliers and their lead times",
      "Flags supply risks for the parts the line consumes",
      "Records market prices for ATLAS's decisions",
    ],
    skills: ["market-data"],
    twinTools: [],
    services: ["Exa web search", "Ops service (market prices)"],
    boundaries: ["Never places an order", "Every price comes with a source and a date"],
    prompts: [
      "Find European suppliers of spot-welding electrode caps, with lead times and indicative prices.",
      "What is the current hot-rolled steel coil price trend in Europe?",
      "Who could supply a replacement hydraulic pump seal kit for the marriage lift within a week?",
      "Are there supply risks this quarter for automotive paint resins?",
    ],
    actions: [
      { label: "Price watch", prompt: "Price watch for the plant: hot-rolled steel, aluminium and automotive paint. Current level, 3-month trend, what it means for us. Cite the sources.", web: true },
      { label: "Find a supplier", prompt: "Find 3 suppliers for: {input}. For each: company, country, lead time, indicative price if public, and the source.", input: "part or material, e.g. electrode caps CuCrZr", web: true },
      { label: "Supply risk check", prompt: "Check current supply risks (shortages, strikes, logistics) for: {input}. Summarise and cite the sources.", input: "part, material or region", web: true },
    ],
    webDefault: true,
    tier: "crew",
    owner: "Sacha",
  },
  {
    code: "TITAN",
    id: "of-machines",
    title: "Operations Manager",
    role: "Watches the 6 stations, the machines and the flow through the digital twin, and qualifies how serious an anomaly is.",
    accent: "#e8590c",
    responsibilities: [
      "Reads the live state of every station and machine",
      "Explains slowdowns: starved, blocked or broken down",
      "Uses the engine's forecasts to warn before a threshold",
      "Rates the criticality of a fault, taking the buffers into account",
    ],
    skills: ["factory-twin", "etat-machines"],
    twinTools: [...READ_TOOLS, "simulate"],
    services: [],
    boundaries: ["Read and diagnose only: no decision, no action", "Never touches safety signals"],
    prompts: [
      "Live status of the 6 stations: status, andon light and throughput, then the open alarms.",
      "Which machine is closest to a threshold? Give the engine's forecast.",
      "Why is the line below target right now? Name the station that causes it.",
      "Check the body-in-white cooling circuit: flow, temperatures and pump vibration.",
    ],
    actions: [
      { label: "Scan all stations", prompt: "Scan all 6 stations through the twin: one line per station with status, andon, throughput and buffer, then the open alarms and anything abnormal." },
      { label: "Forecast check", prompt: "Read the twin's forecasts (get_forecast): which variables will reach a threshold, when, and on which machine? Rate the criticality." },
      { label: "Inspect a station", prompt: "Inspect the {input} station in the twin: every machine, abnormal variables, trends over the last 60 minutes and the forecast.", input: "station: stamp, weld, paint, trim, marry or qc" },
    ],
    webDefault: false,
    tier: "crew",
    owner: "Antoine",
  },
  {
    code: "ORACLE",
    id: "of-coach",
    title: "Continuous Improvement",
    role: "Analyses finished incidents, scores how they were handled and turns mistakes into lessons the crew reuses.",
    accent: "#8b5cf6",
    responsibilities: [
      "Scores each finished incident with the rubric",
      "Writes short lessons that ATLAS rereads at the next alert",
      "Proposes changes when a mistake keeps coming back",
      "Tracks progress from one incident to the next",
    ],
    skills: ["run-review"],
    twinTools: [],
    services: ["Ops service (scores, memory, lessons)"],
    boundaries: ["Never edits an agent's files: a human applies its proposals"],
    prompts: [
      "Score the last finished incident and tell me what could have been done better.",
      "What lessons has the crew learned so far?",
      "Which mistake keeps coming back across incidents?",
      "How have the incident scores evolved over time?",
    ],
    actions: [
      { label: "Review last incident", prompt: "Review the last finished incident: read its score (GET /eval), explain each failed check and write the lessons." },
      { label: "Lessons learned", prompt: "List the lessons in the crew's memory (kind: lesson), most recent first, and group them by theme." },
      { label: "Progress report", prompt: "Read the score history (GET /eval/history) and summarise the trend: what improved, what did not." },
    ],
    webDefault: false,
    tier: "background",
    trigger: "After an alarm is resolved, ATLAS asks it to review the incident: it scores the handling and writes lessons ATLAS rereads at the next alert.",
    owner: "Sacha",
  },
  {
    code: "MEDIC",
    id: "of-maintenance",
    title: "Maintenance Specialist",
    role: "Ranks the repairs by urgency, impact and history, picks the right technician and prepares the work orders.",
    accent: "#16a34a",
    responsibilities: [
      "Ranks the open faults by urgency, impact and history",
      "Assigns a technician and a probable cause",
      "Prepares the work-order queue for ATLAS to send",
      "Uses last year's incidents to estimate repair times",
    ],
    skills: ["factory-twin", "priorisation-maintenance"],
    twinTools: [...READ_TOOLS, "simulate", "archive_similar", "archive_machines"],
    services: ["Ops service (technician feedback, read-only)"],
    boundaries: ["Read-only: ATLAS sends the work orders", "Never touches safety signals"],
    prompts: [
      "Rank the open faults by urgency and assign a technician to each.",
      "Which machine should get preventive maintenance first, based on last year's reliability?",
      "How long did similar repairs take last year on the weld cooling circuit?",
      "What did the technicians report on the last work orders?",
    ],
    actions: [
      { label: "Build the repair queue", prompt: "Build the repair queue from the twin: rank the open faults (urgency, impact, history), assign technicians and give the work-order queue." },
      { label: "Reliability ranking", prompt: "From the twin's history (archive_machines), rank the 5 least reliable machines with MTBF, MTTR and main cause, and recommend preventive actions." },
      { label: "Similar past repairs", prompt: "Look up similar past incidents (archive_similar) for: {input}. Give the count, average duration and cost, and what worked.", input: "station and machine, e.g. weld cooling" },
    ],
    webDefault: false,
    tier: "background",
    trigger: "When faults are open or a technician reports back, ATLAS asks it to rank the repairs: it returns the work-order queue ATLAS sends to the badges.",
    owner: "Antoine",
  },
  {
    code: "SENTINEL",
    id: "of-critic",
    title: "Risk Manager",
    role: "Challenges risky decisions before a human approves them, by re-simulating them over another horizon.",
    accent: "#dc2626",
    responsibilities: [
      "Re-simulates a proposed decision over another horizon",
      "Gives the strongest objection, with figures",
      "Flags hidden risks: overload, cascading stops, safety",
    ],
    skills: ["factory-twin", "twin-api"],
    twinTools: [...READ_TOOLS, "simulate"],
    services: [],
    boundaries: ["Advises only: cannot block or approve", "Called by ATLAS, never by the user directly"],
    prompts: [
      "Challenge the pending decision: what could go wrong?",
      "Re-simulate the recommended option over a longer horizon. Does it still hold?",
      "What is the worst case if we raise the line rate by 10 % today?",
    ],
    actions: [
      { label: "Challenge the decision", prompt: "Challenge the pending decision in the twin: re-simulate it over a longer horizon and give the strongest objection with figures." },
    ],
    webDefault: false,
    tier: "background",
    trigger: "When an action needing approval carries a medium or high risk, ATLAS asks it to challenge it: it re-simulates over another horizon and gives the strongest objection.",
    owner: "Sacha",
  },
];

/** Planned agents, not built yet (shown as such, never as available). */
export const COMING_AGENTS = [
  { code: "VIGIL", title: "Quality Manager" },
  { code: "PULSE", title: "Energy Manager" },
  { code: "LOGOS", title: "Logistics Manager" },
  { code: "NEXUS", title: "Data Analyst" },
  { code: "FORGE", title: "Production Planner" },
];

/** The three agents the user talks to: ATLAS, MERCURY, TITAN. */
export const CREW = AGENTS.filter((a) => a.tier === "crew");
/** Installed in OpenClaw and called by ATLAS behind the scenes: ORACLE, MEDIC, SENTINEL. */
export const BACKGROUND_AGENTS = AGENTS.filter((a) => a.tier === "background");

export const agentByCode = (code: string) => AGENTS.find((a) => a.code === code);
export const agentById = (id: string | null | undefined) => AGENTS.find((a) => a.id === id);
/** "of-chief" → "ATLAS" (unknown ids are shown as they are). */
export const agentName = (id: string | null | undefined) => agentById(id)?.code ?? id ?? "agent";
