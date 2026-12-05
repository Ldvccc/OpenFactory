# Changelog

## Unreleased (2026-12-05)

### Twin
- Automatic shift rollover in server mode (`TWIN_AUTO_ROLLOVER_S`, default 30 s): the screen no longer
  freezes at minute 480. The operator chat carries over.
- One random incident per shift (`TWIN_AUTO_INCIDENTS=1` in `compose.yaml`): wear, rate increase or station fault.
- `GET /api/v1/health` also returns the API and server versions.
- History search also matches the station name and the incident type.

### Web app
- Sidebar: Supervision, Alarms, Console, Chat, Agents; Settings alone at the bottom. The account menu
  (API & MCP, About & Legal) is gone; its content moved to `docs/user-guide.md` and `shared/AGENT_INTEGRATION.md`.
- Settings reorganised: General, Notifications, Appearance, Connections, Security, System information.
  New: alarm counter toggle, live connection states (twin, gateway, agents, ops), human authorization status.
- Agents: click an agent for its card (role, reasoning, tools, limits); background agents listed;
  badge instructions with open/all filter, real statuses and decisions linked to the Console.
- Chat: questions and actions specific to each agent, plant alerts in the conversation, history kept in
  the browser, `/clear`, `?agent=` to preselect an agent.
- Console: clock block with shift progress; clearer "Instrumentation" link.
- History: dedicated icon, search field with clear button and empty state.

### Agents
- Agents reply in the language of the question; everything shown in the app or on a badge is in English.

## 2026-12-05 · integration webapp-v5
- Ludo's web app v5, Mathieu's design polish, Antoine's MEDIC agent and technician app, Sonnet 5.5 agents
  with the ATLAS / MERCURY / TITAN / MEDIC / ORACLE / SENTINEL names (PR #10).
