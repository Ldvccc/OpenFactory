<div align="center">

<img src="site/src/app/icon.svg" width="72" alt="OpenFactory logo" />

# OpenFactory

**The factory your AI agents can read.**<br/>
A real-time digital twin of a car assembly line, run by a crew of OpenClaw agents.<br/>
The twin simulates, the agents propose, a human decides.

[![CI](https://github.com/Ldvccc/OpenFactory/actions/workflows/ci.yml/badge.svg)](https://github.com/Ldvccc/OpenFactory/actions/workflows/ci.yml)
![Next.js 16](https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs)
![Python 3.11](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white)
![MCP](https://img.shields.io/badge/agents-MCP-1c1de6)
![Built at ClawHack Shenzhen](https://img.shields.io/badge/built%20at-ClawHack%20Shenzhen%202026-e5484d)

[Quick start](#quick-start) · [How it works](#how-it-works) · [The agents](#the-agents) · [API](shared/API.md) · [Docs](#documentation)

<br/>

<img src="docs/screenshots/landing.jpg" alt="OpenFactory landing page: an isometric assembly line with live counters read from the digital twin" />

</div>

## What's inside

One repository, five building blocks that talk through a single contract: the twin is the only source of truth.

| Block | What it does | Folder |
| --- | --- | --- |
| **Digital twin** | Simulates 6 stations and 160 sensors minute by minute, with faults, wear and alarms. Serves an HTTP API with roles, a live event stream, an MCP server for agents and Modbus for industrial clients. Replays real sensor recordings and holds one simulated year of history. | [`backend/`](backend) |
| **Web app** | The operator's screen: chat with the agents, a console to drive the twin, line synoptic and 3D plant, performance, alarms (ISA-18.2), history and instrumentation. | [`front-viz/`](front-viz) |
| **OpenClaw agents** | A crew of [OpenClaw](https://github.com/openclaw/openclaw) agents running on Claude. They read the twin, search the web, weigh options and propose actions that a human approves. | [`agents/`](agents) |
| **Website** | Landing page with live counters, sign-in, docs and team page, served on the same address as the app. | [`site/`](site) |
| **Technician app** | A phone page for the technician on the floor: it shows the agents' instruction and three big buttons to answer. | [`mobile-app/`](mobile-app) |

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/plant3d.jpg" alt="3D view of the plant" /><p align="center"><b>3D plant</b>: click the building to enter, then a station, then a machine</p></td>
    <td width="50%"><img src="docs/screenshots/supervision.jpg" alt="Line synoptic" /><p align="center"><b>Line synoptic</b>: throughput, load, health and buffers per station</p></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/chat.jpg" alt="Chat with an agent" /><p align="center"><b>Chat</b>: one conversation per agent, live plant context</p></td>
    <td><img src="docs/screenshots/console.jpg" alt="Twin console" /><p align="center"><b>Console</b>: scenarios, clock and the live event stream</p></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/history.jpg" alt="One simulated year of history" /><p align="center"><b>History</b>: one simulated year, reliability and past decisions</p></td>
    <td><img src="docs/screenshots/agents.jpg" alt="The agent crew" /><p align="center"><b>Agents</b>: who does what, with real status and live tests</p></td>
  </tr>
</table>

## Quick start

You need Docker, Node 22+ and [uv](https://docs.astral.sh/uv/). Everything opens on **one address: http://localhost:3000**.

```bash
git clone https://github.com/Ldvccc/OpenFactory.git && cd OpenFactory
docker compose --profile front up -d --build    # twin + website + web app
```

Open http://localhost:3000, click **Sign in**, enter any email and you are in the app.

<details>
<summary><b>Run without Docker, or with the agents</b></summary>

```bash
docker compose up -d --build                  # twin only (API on :8080, Modbus on :5020)
cd site && npm ci && npm run dev              # website, served through :3000 (listens on :3002)
cd front-viz && npm ci && npm run dev         # web app: http://localhost:3000

# Agents (optional, once): installs the OpenClaw crew and wires it to the twin
agents/scripts/install.sh --apply
openclaw gateway                              # keeps the agents warm
uv run agents/ops/server.py                   # ops service on :8001 (badges, tasks, market prices)
```

Secrets never go in git. `ANTHROPIC_API_KEY`, `EXA_API_KEY` and `TWIN_AGENT_KEY` live in `~/.openclaw/.env`;
`TWIN_HUMAN_TOKEN`, `EXA_API_KEY` and `OPENCLAW_COPILOT=1` in `front-viz/.env.local` (see
[`.env.local.example`](front-viz/.env.local.example)). Tokens are created once with `python -m twin init-token` and
`init-agent-key` (see [`backend/README.md`](backend/README.md)). The **API & Connections** page checks every link for real.

`agents/scripts/ai-mode.sh off` switches off every paid AI call without deleting any key.

</details>

## How it works

```mermaid
flowchart LR
    site["Website<br/><code>site/</code>"] -->|"Sign in"| web
    web["Web app<br/><code>front-viz/</code>"] <-->|"API v1 + SSE"| twin["Digital twin<br/><code>backend/</code>"]
    twin <-->|"MCP + webhook"| crew["OpenClaw agents<br/>ATLAS · MERCURY · TITAN<br/><code>agents/</code>"]
    crew -->|"proposal"| web
    crew -->|"instruction"| ops["Ops service<br/><code>agents/ops/</code>"]
    ops <-->|"IN PROGRESS · DONE"| phone["Technician phone<br/><code>mobile-app/</code>"]
    phone -->|"DONE: repair"| twin
```

1. **The twin detects** a drift, a breakdown or a rate request and raises an alarm.
2. **It wakes the agents.** They read the plant through MCP, compare options A, B and C on a copy of the twin and check prices on the web.
3. **They propose** one option with its cost and risk. Nothing changes on its own.
4. **A human approves or rejects** in the console. Only the human token can act, and it is never given to an agent.
5. **The technician gets the instruction on their phone** and answers IN PROGRESS, then DONE. DONE repairs the machine in the twin and the station turns green again.

Every number on screen says where it comes from: `Simulation`, `Computed KPI`, `FactoryNet` (a real recording replayed) or `N/A`. When the twin stops answering, the app keeps the last values and says so. It never invents data.

## The agents

| Agent | Role | What it does |
| --- | --- | --- |
| **ATLAS** | Plant manager | Oversees the plant, weighs the options and makes the call, always for a human to approve |
| **MERCURY** | Procurement | Finds suppliers and prices on the web with Exa, and always cites its sources |
| **TITAN** | Operations | Watches the 6 stations, the machines and the flow, and qualifies how serious an anomaly is |
| ORACLE | Continuous improvement | Reviews past incidents and keeps the lessons (background, called by ATLAS) |
| MEDIC | Maintenance | Orders repairs by priority (background) |
| SENTINEL | Risk | Challenges risky actions before they reach a human (background) |

Details, prompts and skills: [`agents/README.md`](agents/README.md).

## Built with

**Twin**: Python 3.11, standard library only (HTTP server, SQLite, MCP, Modbus). **Web**: Next.js 16, React, Tailwind 4, three.js. **Agents**: OpenClaw on Claude, Exa web search. **Technician app**: Node, no dependency. **Ops**: FastAPI. **CI**: GitHub Actions runs the 167 twin tests, ESLint and a production build of both web projects, and ruff on the agents.

## Repository

| Folder | Contents |
| --- | --- |
| [`backend/`](backend) | Digital twin: simulation engine, HTTP API v1, MCP server, Modbus, `python -m twin` CLI, tests |
| [`front-viz/`](front-viz) | Web app (Next.js) |
| [`site/`](site) | Website (Next.js): landing, sign-in, docs, team |
| [`agents/`](agents) | OpenClaw agents: workspaces, skills, install script, ops service (badges, tasks, market prices) |
| [`openclaw/`](openclaw) | `factory-twin` skill and MCP bridge: how any OpenClaw agent connects to the twin |
| [`mobile-app/`](mobile-app) | Technician phone page, single file, talks to the ops service |
| [`shared/`](shared) | Contracts between the blocks: API, state schema, agent integration guide, real samples |
| [`hardware/`](hardware) | Badge and andon light contracts (firmware to come) |
| [`data/`](data) | Line layout and initial stocks used to design the twin |
| [`docs/`](docs) | Vision, architecture, roles, design mockups, screenshots |

## Documentation

| Read this | To |
| --- | --- |
| [`shared/API.md`](shared/API.md) | Use the twin's HTTP API: roles, routes, live stream, audit log |
| [`shared/AGENT_INTEGRATION.md`](shared/AGENT_INTEGRATION.md) | Plug an OpenClaw agent into the twin (MCP, wake-up, formats, real samples) |
| [`shared/REFERENCES.md`](shared/REFERENCES.md) | Check where every simulated value comes from |
| [`docs/architecture.md`](docs/architecture.md) | Understand the architecture and the decisions behind it |
| [`front-viz/README.md`](front-viz/README.md) · [`site/README.md`](site/README.md) | Work on the web app or the website |

Most technical docs are written in French.

## Team

Built in two days at the **Claw Hack Shenzhen** (December 4 and 5, 2026) by Ludovic (twin and hardware), Mathieu (web app),
Antoine (agents and data) and Sacha (design, website and agents).

Want to help? Read [`CONTRIBUTING.md`](CONTRIBUTING.md): one branch per topic, one pull request to `main`, no secrets in git.

### Ground rules

- `main` always runs the demo.
- The twin is the only source of truth. Agents only quote values from the engine or from a cited source.
- The agent proposes, the human decides.
- No API key in the code, the front end or a shared drive: local `.env` files only.

## Credits

The twin replays real sensor recordings from public datasets (ZeMA hydraulic systems, SKAB, MetroPT-3).
Sources, licenses and changes are listed in [`backend/twin/data/README.md`](backend/twin/data/README.md).
