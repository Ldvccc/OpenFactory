// Documentation: a short guide to OpenFactory, with every reference document linked to the repository on
// GitHub (NEXT_PUBLIC_REPO_URL, NEXT_PUBLIC_REPO_BRANCH).
import Link from "next/link";
import type { ReactNode } from "react";
import { Card, PageHeader } from "@/components/ui";
import { AGENTS } from "@/lib/agentRoster";

const REPO = (process.env.NEXT_PUBLIC_REPO_URL ?? "https://github.com/Ldvccc/OpenFactory").replace(/\/$/, "");
const BRANCH = process.env.NEXT_PUBLIC_REPO_BRANCH ?? "webapp-v5";
const gh = (path: string) => `${REPO}/blob/${BRANCH}/${path}`;

const REFERENCES: { path: string; title: string; about: string }[] = [
  { path: "README.md", title: "Project overview", about: "What is in the repository and how to run everything." },
  { path: "shared/API.md", title: "Twin API", about: "Every HTTP route of the digital twin, roles and formats." },
  { path: "shared/AGENT_INTEGRATION.md", title: "Agent integration", about: "Connecting OpenClaw to the twin: MCP, wake-up, data patterns." },
  { path: "agents/README.md", title: "Agent crew", about: "The OpenClaw agents, their skills, installation and tests." },
  { path: "openclaw/SKILL.md", title: "Twin skill", about: "The procedure an agent follows on an alarm or a forecast." },
  { path: "docs/maintenance-handoff.md", title: "Maintenance flow", about: "MEDIC, the technician app and the ops service." },
  { path: "backend/README.md", title: "Digital twin", about: "Simulation rules, Docker, Modbus, simulated history." },
  { path: "shared/REFERENCES.md", title: "Industrial references", about: "Reference equipment and the real measurements replayed." },
  { path: "backend/twin/data/README.md", title: "Real datasets", about: "ZeMA, SKAB and MetroPT-3: sources, licences, changes." },
  { path: "front-viz/README.md", title: "Web app", about: "Pages, environment variables and the server relays." },
];

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6">
      <h2 className="mb-3 text-[18px] font-medium tracking-tight">{title}</h2>
      <div className="flex flex-col gap-3 text-[14px] leading-relaxed text-ink-soft">{children}</div>
    </section>
  );
}

function Code({ children }: { children: string }) {
  return <pre className="overflow-x-auto border border-line bg-paper px-4 py-3 font-mono text-[12px] leading-relaxed text-ink">{children}</pre>;
}

export default function DocsPage() {
  return (
    <div className="pb-14">
      <PageHeader eyebrow="Workspace" title="Documentation">
        <a href={REPO} target="_blank" rel="noreferrer" className="border border-line px-3.5 py-2 text-[13px] hover:border-ink/40">View on GitHub ↗</a>
      </PageHeader>

      <div className="grid grid-cols-1 gap-10 px-8 lg:grid-cols-[180px_minmax(0,1fr)]">
        <nav aria-label="Documentation" className="lg:sticky lg:top-6 lg:self-start">
          <ul className="flex flex-wrap gap-1 text-[13px] lg:flex-col lg:border-l lg:border-line">
            {[["overview", "Overview"], ["start", "Getting started"], ["app", "Using the app"], ["agents", "The agents"], ["trouble", "Troubleshooting"], ["reference", "Reference"]].map(([id, label]) => (
              <li key={id}><a href={`#${id}`} className="-ml-px block border-l border-transparent px-3 py-1.5 text-ink-soft hover:border-acid hover:text-ink">{label}</a></li>
            ))}
          </ul>
        </nav>

        <div className="flex max-w-3xl flex-col gap-10">
          <Section id="overview" title="Overview">
            <p>
              OpenFactory is the digital twin of a car assembly plant, run by a crew of AI agents. The <b className="font-medium text-ink">twin</b> simulates
              the line minute by minute: 6 stations, 20 machines, 167 sensors, PLCs, faults and their propagation. The <b className="font-medium text-ink">agents</b>,
              running in OpenClaw on Claude, read the twin, anticipate, simulate options and propose. A <b className="font-medium text-ink">human</b> approves every action.
            </p>
            <p>Every figure you see comes from the twin&apos;s engine. When a service is unreachable, the app says so instead of showing invented data.</p>
          </Section>

          <Section id="start" title="Getting started">
            <p>Four processes, all local. From the repository root:</p>
            <Code>{`docker compose up -d --build                 # 1. digital twin: API :8080, Modbus :5020
agents/scripts/install.sh --apply            # 2. install the agents into OpenClaw (once)
openclaw gateway                             # 3. OpenClaw gateway (keeps the agents warm)
python agents/ops/server.py                  # 4. ops service :8001 (badges, work orders)
cd front-viz && npm ci && npm run dev        # web app: http://localhost:3000`}</Code>
            <p>
              Secrets stay on the servers: <code className="font-mono text-[12.5px]">ANTHROPIC_API_KEY</code>, <code className="font-mono text-[12.5px]">EXA_API_KEY</code> and the
              twin&apos;s agent key in <code className="font-mono text-[12.5px]">~/.openclaw/.env</code>; the human token and the Exa key for the chat in{" "}
              <code className="font-mono text-[12.5px]">front-viz/.env.local</code>. Check everything on <Link href="/connections" className="text-acid hover:underline">API &amp; Connections</Link>.
            </p>
          </Section>

          <Section id="app" title="Using the app">
            <ul className="flex flex-col gap-2">
              <li><b className="font-medium text-ink">Chat</b>: talk to one agent. Each has its own suggested questions and one-click actions; MERCURY searches the web. Conversations are kept in your browser and searchable.</li>
              <li><b className="font-medium text-ink">Console</b>: the twin itself. Clock, scenarios, the pending decision to approve or reject, and the agents&apos; activity.</li>
              <li><b className="font-medium text-ink">Supervision</b>: the line in 3D, performance, alarms (ISA-18.2), one year of history and the full instrumentation of every machine.</li>
              <li><b className="font-medium text-ink">Agents</b>: the crew you talk to (ATLAS, MERCURY, TITAN), their status in OpenClaw and a live test for each. ORACLE, MEDIC and SENTINEL run in the background: ATLAS calls them.</li>
            </ul>
            <p>Your name on the <Link href="/profile" className="text-acid hover:underline">Profile</Link> page signs your approvals in the twin&apos;s audit log.</p>
          </Section>

          <Section id="agents" title="The agents">
            <div className="overflow-x-auto border border-line bg-white">
              <table className="w-full text-[13px]">
                <tbody>
                  {AGENTS.map((a) => (
                    <tr key={a.id} className="border-b border-line/70 last:border-0">
                      <td className="whitespace-nowrap px-4 py-2.5"><span className="mr-2 inline-block size-2" style={{ background: a.accent }} /><b className="font-medium text-ink">{a.code}</b></td>
                      <td className="px-4 py-2.5">{a.title}{a.tier === "background" ? " · background, called by ATLAS" : ""}</td>
                      <td className="px-4 py-2.5 font-mono text-[12px] text-muted">{a.id}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              From a terminal, talk to an agent exactly as the web app does, for example TITAN:{" "}
              <code className="font-mono text-[12.5px]">openclaw agent --agent of-machines -m &quot;Live status of the 6 stations&quot;</code>. Without a running gateway, add{" "}
              <code className="font-mono text-[12.5px]">--local</code>.
            </p>
          </Section>

          <Section id="trouble" title="Troubleshooting">
            <ul className="flex flex-col gap-2">
              <li><b className="font-medium text-ink">An agent is “not installed”</b>: run <code className="font-mono text-[12.5px]">agents/scripts/install.sh --apply</code>, then reload the Agents page.</li>
              <li><b className="font-medium text-ink">Answers take several minutes</b>: the OpenClaw gateway is not running, so each turn starts OpenClaw from scratch. Start <code className="font-mono text-[12.5px]">openclaw gateway</code>.</li>
              <li><b className="font-medium text-ink">“Twin unreachable”</b>: start the twin with <code className="font-mono text-[12.5px]">docker compose up -d</code>; the banner shows since when data is cached.</li>
              <li><b className="font-medium text-ink">An approval asks for a token</b>: set <code className="font-mono text-[12.5px]">TWIN_HUMAN_TOKEN</code> in <code className="font-mono text-[12.5px]">front-viz/.env.local</code> (server side).</li>
            </ul>
          </Section>

          <Section id="reference" title="Reference">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {REFERENCES.map((r) => (
                <a key={r.path} href={gh(r.path)} target="_blank" rel="noreferrer" className="group">
                  <Card className="h-full transition-colors group-hover:border-ink/40" bodyClassName="p-4">
                    <p className="text-[14px] font-medium text-ink">{r.title} <span className="font-mono text-[11px] text-muted">↗</span></p>
                    <p className="mt-1 text-[12.5px] text-muted">{r.about}</p>
                    <p className="mt-2 font-mono text-[11px] text-acid">{r.path}</p>
                  </Card>
                </a>
              ))}
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
}
