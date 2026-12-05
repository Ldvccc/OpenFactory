// The agent team as shown in the web app. Display names only: the OpenClaw ids (of-chief…) stay as
// they are in agents/, so Sacha's and Antoine's setup keeps working.

export type AgentDef = {
  code: string; // display name (ATLAS…)
  id: string | null; // OpenClaw agent id, null = not built yet
  title: string;
  mission: string;
  web?: boolean; // searches the web (Exa)
  owner?: string;
};

// Shown in the web app (cards and chat): the agents a human talks to.
export const AGENTS: AgentDef[] = [
  { code: "ATLAS", id: "of-chief", title: "Plant Manager", mission: "Runs the plant and makes the strategic decisions.", owner: "Sacha" },
  { code: "MERCURY", id: "of-market", title: "Procurement Manager", mission: "Watches prices, suppliers and supply. Searches the web (Exa).", web: true, owner: "Sacha" },
  { code: "TITAN", id: "of-machines", title: "Operations Manager", mission: "Watches the machines, the stations and the production flows.", owner: "Antoine" },
  { code: "MEDIC", id: "of-maintenance", title: "Maintenance Specialist", mission: "Ranks the repairs, picks the technician and sends the work orders to the mobile app (via ATLAS).", owner: "Antoine" },
];

// Run in the background, launched by ATLAS: not shown as cards nor in the chat, but their journal lines
// still get a readable name. They make the team improve run after run.
export const BACKGROUND_AGENTS: AgentDef[] = [
  { code: "ORACLE", id: "of-coach", title: "Continuous Improvement", mission: "Scores each incident and writes the lessons ATLAS rereads next time.", owner: "Sacha" },
  { code: "SENTINEL", id: "of-critic", title: "Risk Manager", mission: "Challenges risky actions before human approval.", owner: "Sacha" },
];

export const COMING_AGENTS: AgentDef[] = [
  { code: "VIGIL", id: null, title: "Quality Manager", mission: "Detects defects and controls quality." },
  { code: "PULSE", id: null, title: "Energy Manager", mission: "Monitors energy and optimises consumption." },
  { code: "LOGOS", id: null, title: "Logistics Manager", mission: "Manages stocks, flows and deliveries." },
  { code: "NEXUS", id: null, title: "Data Analyst", mission: "Analyses the data and identifies anomalies." },
  { code: "FORGE", id: null, title: "Production Planner", mission: "Plans the orders and optimises production." },
];

export const agentByCode = (code: string) => AGENTS.find((a) => a.code === code);
export const agentById = (id: string | null | undefined) => [...AGENTS, ...BACKGROUND_AGENTS].find((a) => a.id === id);
/** "of-chief" → "ATLAS" (unknown ids are shown as they are). */
export const agentName = (id: string | null | undefined) => agentById(id)?.code ?? id ?? "agent";
