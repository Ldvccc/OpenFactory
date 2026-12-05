"use client";

// About & Legal (Settings page): what OpenFactory is, a short user guide, architecture, versions, limits of
// the demonstrator, where the data comes from, credits. Facts only: taken from the repository (README,
// docs/vision.md, public/factorynet/README.md, package.json of each library). Nothing here is a legal
// commitment: no licence, certification or privacy policy exists for the project yet, and it says so.

import type { ReactNode } from "react";
import { useTwinData } from "@/lib/TwinProvider";
import pkg from "../../package.json";
import { PixelIcon, type PixelIconName } from "./shell/Pixel";
import { Card, Chip } from "./ui";

const GUIDE: { icon: PixelIconName; page: string; href: string; what: string }[] = [
  { icon: "supervision", page: "Supervision", href: "/supervision", what: "Start here: the line synoptic and the 3D plant. Click a station, then a machine, to open its live sheet. Tabs: Performance (OEE, output, reliability), History (one simulated year), Backend (instrumentation)." },
  { icon: "alert", page: "Alarms", href: "/alarms", what: "Alarm list (ISA-18.2). Acknowledge to confirm an alarm was seen: it never clears it and executes nothing. Optional beep for new critical alarms." },
  { icon: "console", page: "Console", href: "/console", what: "The digital twin at work: commands, variables, event stream and the pending decision. Agents propose, you approve or reject." },
  { icon: "chat", page: "Chat", href: "/chat", what: "Ask the agents in plain language. With web search enabled, sources are cited under each answer." },
  { icon: "agents", page: "Agents", href: "/agents", what: "Who is who in the OpenClaw agent team and what each agent is in charge of." },
];

const DATA_SOURCES: { tag: string; tone: "acid" | "neutral" | "ok" | "warn"; text: string }[] = [
  { tag: "Simulation", tone: "acid", text: "Every plant value (stations, machines, stocks, costs, rates) comes from the twin's simulation engine. Parameters are fictitious; their realism is documented in shared/REFERENCES.md." },
  { tag: "KPI computed", tone: "neutral", text: "Indicators (OEE, MTBF, MTTR, losses) are computed from the simulated values, never typed in." },
  { tag: "History", tone: "neutral", text: "The History tab shows one year of production simulated by the twin, not a real plant record." },
  { tag: "FactoryNet", tone: "ok", text: "Two real robot screwdriving cycles (AURSAD subset of FactoryNet), replayed as a visual reference on some machine sheets. They are not measurements of this plant and no decision depends on them." },
  { tag: "N/A", tone: "warn", text: "Shown when a value is not available (twin offline, service not running). No value is ever made up to fill the gap." },
];

const LIBRARIES: [string, string, string][] = [
  ["Next.js", pkg.dependencies.next, "MIT"],
  ["React", pkg.dependencies.react, "MIT"],
  ["three.js", pkg.dependencies.three, "MIT"],
  ["React Three Fiber", pkg.dependencies["@react-three/fiber"], "MIT"],
  ["drei", pkg.dependencies["@react-three/drei"], "MIT"],
  ["Tailwind CSS", pkg.devDependencies.tailwindcss, "MIT"],
];

function Block({ icon, title, children }: { icon: PixelIconName; title: string; children: ReactNode }) {
  return (
    <div className="border-t border-line py-5 first:border-t-0 first:pt-0 last:pb-0">
      <h3 className="flex items-center gap-2 text-[15px] font-medium">
        <PixelIcon name={icon} size={13} className="text-acid" />
        {title}
      </h3>
      <div className="mt-2.5 space-y-2.5 text-[13px] leading-relaxed text-ink-soft">{children}</div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line/70 py-2 last:border-0">
      <span className="text-muted">{label}</span>
      <span className="font-mono text-[12px] text-ink">{children}</span>
    </div>
  );
}

export default function AboutLegal() {
  const { raw, link } = useTwinData();
  const schema: string | undefined = raw?.schema_version;

  return (
    <Card>
      <Block icon="info" title="What is OpenFactory">
        <p>
          OpenFactory connects a team of OpenClaw AI agents to the digital twin of an automotive assembly plant. The twin simulates
          the plant, the agents analyse it and propose actions, and a human approves anything that matters.
        </p>
        <p>
          Its goal: not only detect a problem, but understand it, simulate the possible answers before acting, pick the least costly
          one and explain the choice with the simulated figures.
        </p>
        <p>
          OpenFactory is a <b className="font-medium text-ink">demonstrator</b> built during the Claw Hack Shenzhen hackathon
          (4–5 December 2026). It is not a certified industrial system and not a commercial product.
        </p>
      </Block>

      <Block icon="book" title="Getting started">
        <ol className="flex flex-col gap-2">
          {GUIDE.map((g, i) => (
            <li key={g.href} className="grid grid-cols-[22px_1fr] gap-2">
              <span className="font-mono text-[11px] text-muted">{String(i + 1).padStart(2, "0")}</span>
              <span>
                <a href={g.href} className="inline-flex items-center gap-1.5 font-medium text-ink hover:text-acid">
                  <PixelIcon name={g.icon} size={11} className="text-muted" />
                  {g.page}
                </a>{" "}
                — {g.what}
              </span>
            </li>
          ))}
        </ol>
        <p className="text-[12px] text-muted">
          Tip: press <kbd className="border border-line px-1 font-mono text-[10px]">Ctrl K</kbd> (
          <kbd className="border border-line px-1 font-mono text-[10px]">⌘K</kbd> on macOS) anywhere to search a page or a setting.
        </p>
      </Block>

      <Block icon="flow" title="How it works">
        <ul className="flex list-disc flex-col gap-1.5 pl-4 marker:text-muted">
          <li><b className="font-medium text-ink">Web app</b> (this interface, Next.js): the browser only talks to it; it relays the twin API.</li>
          <li><b className="font-medium text-ink">Digital twin</b> (Python): simulation engine, HTTP API v1 with roles, live event stream and an MCP server for agents.</li>
          <li><b className="font-medium text-ink">OpenClaw agents</b>: read the twin and simulate options through MCP. They can propose but never approve or acknowledge.</li>
          <li><b className="font-medium text-ink">Human in the loop</b>: approvals and acknowledgements need the human token, which is never given to an agent.</li>
        </ul>
        <p className="text-[12px] text-muted">Technical references in the repository: shared/API.md, shared/AGENT_INTEGRATION.md, docs/architecture.md.</p>
      </Block>

      <Block icon="cube" title="Version">
        <div>
          <Row label="Web app">{pkg.version}</Row>
          <Row label="Twin API">v1</Row>
          <Row label="Twin state schema">{schema ?? (link.status === "live" ? "N/A" : "N/A · twin offline")}</Row>
        </div>
      </Block>

      <Block icon="alert" title="Limits of the demonstrator">
        <ul className="flex list-disc flex-col gap-1.5 pl-4 marker:text-muted">
          <li>The plant is simulated. Costs, rates and stocks are simulation parameters, not data from a real factory.</li>
          <li>OpenFactory controls no real equipment. Agent actions are limited to the twin&apos;s closed catalogue.</li>
          <li>It is not a safety system: alarms and recommendations do not replace the plant&apos;s own protections and procedures.</li>
          <li>Agent answers can be wrong. Decisions with risk always wait for a human.</li>
        </ul>
      </Block>

      <Block icon="dashboard" title="Where the data comes from">
        <ul className="flex flex-col gap-2.5">
          {DATA_SOURCES.map((d) => (
            <li key={d.tag} className="grid grid-cols-1 gap-1.5 sm:grid-cols-[116px_1fr]">
              <span>
                <Chip tone={d.tone}>{d.tag}</Chip>
              </span>
              <span>{d.text}</span>
            </li>
          ))}
        </ul>
      </Block>

      <Block icon="plug" title="Your data in this browser">
        <p>
          Preferences (theme, menu, alarm sound) are stored in this browser only. A human token typed in the app is kept for the
          browser session and erased when it ends. With web search enabled, Chat questions are sent to Exa by the server.
        </p>
      </Block>

      <Block icon="book" title="Legal & credits">
        <p>
          No licence, terms of use or privacy policy has been published for OpenFactory yet. Until then, the project&apos;s code and
          content remain subject to the team&apos;s decision.
        </p>
        <p>
          <b className="font-medium text-ink">Team</b> — Ludo (digital twin, hardware), Mathieu (web app), Sacha and Antoine (agents,
          showcase site).
        </p>
        <p>
          <b className="font-medium text-ink">Dataset</b> — FactoryNet (Petersen et al., arXiv:2605.09081, 2026), AURSAD subset
          (Leporowski et al., 2021), licence CC BY 4.0.
        </p>
        <p>
          <b className="font-medium text-ink">Services</b> — OpenClaw (agents), Exa (web search in Chat).
        </p>
        <div className="mt-1 overflow-x-auto border border-line">
          <table className="w-full text-left text-[12px]">
            <thead>
              <tr className="border-b border-line bg-paper">
                {["Open-source library", "Version", "Licence"].map((h) => (
                  <th key={h} className="px-3 py-1.5 font-mono text-[10px] font-normal uppercase tracking-wider text-muted">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {LIBRARIES.map(([name, version, licence]) => (
                <tr key={name} className="border-b border-line/70 last:border-0">
                  <td className="px-3 py-1.5 text-ink">{name}</td>
                  <td className="px-3 py-1.5 font-mono">{version}</td>
                  <td className="px-3 py-1.5 font-mono">{licence}</td>
                </tr>
              ))}
              <tr>
                <td className="px-3 py-1.5 text-ink">Geist, Geist Mono, Silkscreen (fonts)</td>
                <td className="px-3 py-1.5 font-mono">Google Fonts</td>
                <td className="px-3 py-1.5 font-mono">SIL OFL 1.1</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Block>
    </Card>
  );
}
