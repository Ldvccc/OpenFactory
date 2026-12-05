# OpenFactory web app: user guide

The web app (`front-viz/`, http://localhost:3000) is the supervisor screen of a simulated car assembly
plant. It reads the digital twin (`backend/`) and works with the OpenClaw agent team (`agents/`).
How to start everything: [README](../README.md).

## Pages

| Page | What it is for |
| --- | --- |
| **Supervision** | Start here: line synoptic and 3D plant. Click a station, then a machine, for its live sheet. Tabs: Performance (OEE, output, reliability), History (one simulated year, searchable by cause, station or machine), Backend (instrumentation). |
| **Alarms** | Alarm list (ISA-18.2). Acknowledging confirms an alarm was seen: it never clears it and executes nothing. Optional beep for new critical alarms. |
| **Console** | The twin at work: clock, commands, variables, event stream and the pending decision. Agents propose, the on-call operator approves or rejects. |
| **Chat** | Ask an agent in plain language. Each agent has its own suggested questions and actions. With web search on, Exa sources are cited under the answer. Plant alerts (alarms, breakdowns, approval requests, ATLAS's messages) appear in the conversation as they happen. Commands: `/sources`, `/web <query>`, `/clear`, `/help`. The conversation is kept in this browser. |
| **Agents** | The agent team. Click an agent for its card: what it does, how it reasons, tools, limits. Also the incidents handled and the badge instructions sent by the agents. |
| **Settings** | General, Notifications, Appearance, Connections, Security, System information. Browser preferences only; server values are read-only. |

## A typical incident

1. The twin raises an alarm (an incident is drawn at random once per shift in the Docker setup, or a
   human injects one from the Console). It appears in Alarms, in the Chat and on the Supervision screen.
2. The twin wakes ATLAS and freezes its clock while the agents analyse (at most 120 real seconds).
3. ATLAS asks TITAN (machine state, criticality) and, for a machine fault, MEDIC (repair order). It
   simulates options A/B/C and proposes one.
4. The operator approves or rejects it in the Console. Agents can never approve.
5. ATLAS sends the instruction to the right badge or to the technician app (`mobile-app/`). When the
   technician confirms, ORACLE scores the incident and writes the lessons ATLAS rereads next time.

A shift lasts 480 simulated minutes (8 real minutes at ×60). When it ends, a new shift starts on its own
after 30 seconds; the Chat conversation is kept.

## Where the data comes from

- **Simulated by the twin**: every plant value (stations, machines, stocks, costs, rates). Parameters are
  fictitious; their realism is documented in [shared/REFERENCES.md](../shared/REFERENCES.md).
- **Computed**: indicators (OEE, MTBF, MTTR, losses) come from the simulated values, never typed in.
- **Simulated history**: the History tab is one year of production replayed by the twin, not a plant record.
- **External reference**: two real robot screwdriving cycles (AURSAD subset of FactoryNet) are replayed as a
  visual reference on some machine sheets. They are not measurements of this plant; no decision depends on them.
- **Not available**: shown when a value cannot be read (twin offline, service stopped). No value is invented.

## Limits

- The plant is simulated. OpenFactory controls no real equipment; agent actions are limited to the twin's
  closed catalogue of actions.
- It is not a safety system: alarms and recommendations do not replace a plant's own protections.
- Agent answers can be wrong. Any decision with risk waits for a human.
- No licence, terms of use or privacy policy has been published for the project yet.

## Credits

- Dataset: FactoryNet (Petersen et al., arXiv:2605.09081, 2026), AURSAD subset (Leporowski et al., 2021), CC BY 4.0.
- Open-source libraries (MIT): Next.js, React, three.js, React Three Fiber, drei, Tailwind CSS. Versions: `front-viz/package.json`.
- Fonts: Geist, Geist Mono, Silkscreen.

## Technical references

[shared/API.md](../shared/API.md) (HTTP API and roles), [shared/AGENT_INTEGRATION.md](../shared/AGENT_INTEGRATION.md)
(MCP: OpenClaw, Claude Code, any client), [agents/README.md](../agents/README.md) (agents),
[docs/architecture.md](architecture.md), [backend/README.md](../backend/README.md) (simulation and clock).
