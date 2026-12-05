"use client";

import type { ReactNode } from "react";
import { ArrowUpRight } from "@/components/icons";
import { GITHUB_URL } from "@/components/site-header";
import { useT } from "@/lib/i18n";

type L = { fr: string; en: string; zh: string };

function Code({ children, title }: { children: string; title?: string }) {
  return (
    <div className="corners my-4 border border-line bg-paper">
      {title && <p className="border-b border-line px-4 py-2 font-mono text-[0.64rem] text-muted">{title}</p>}
      <pre className="overflow-x-auto p-4 font-mono text-[0.78rem] leading-relaxed text-ink-soft">{children}</pre>
    </div>
  );
}

function Section({ id, n, title, children }: { id: string; n: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-b border-line py-12 first:pt-0">
      <p className="eyebrow">{n}</p>
      <h2 className="mt-2 text-[1.7rem] font-light tracking-tight">{title}</h2>
      <div className="mt-4 space-y-3 text-[0.95rem] leading-relaxed text-ink-soft">{children}</div>
    </section>
  );
}

function Table({ head, rows }: { head: string[]; rows: (string | ReactNode)[][] }) {
  return (
    <div className="my-4 overflow-x-auto border border-line">
      <table className="w-full text-left text-[0.85rem]">
        <thead>
          <tr className="border-b border-line bg-paper">
            {head.map((h) => (
              <th key={h} className="px-4 py-2 font-mono text-[0.64rem] font-normal tracking-wider text-muted uppercase">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-line/70 last:border-0">
              {r.map((c, j) => (
                <td key={j} className={`px-4 py-2.5 align-top ${j === 0 ? "font-mono text-[0.8rem] text-ink" : ""}`}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DocsView() {
  const t = useT();
  const s = (v: L) => t(v);

  const toc = [
    { id: "start", label: s({ fr: "Démarrer", en: "Quickstart", zh: "快速开始" }) },
    { id: "architecture", label: s({ fr: "Architecture", en: "Architecture", zh: "架构" }) },
    { id: "agents", label: s({ fr: "Agents", en: "Agents", zh: "智能体" }) },
    { id: "mcp", label: s({ fr: "Connecter un agent (MCP)", en: "Connect an agent (MCP)", zh: "接入智能体（MCP）" }) },
    { id: "workflows", label: s({ fr: "Chat et console", en: "Chat and console", zh: "对话与控制台" }) },
    { id: "kpis", label: s({ fr: "Indicateurs métier", en: "Business KPIs", zh: "业务指标" }) },
    { id: "security", label: s({ fr: "Sécurité", en: "Security", zh: "安全" }) },
  ];

  return (
    <div className="mx-auto grid max-w-[1240px] grid-cols-1 gap-12 px-6 py-14 lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="lg:sticky lg:top-24 lg:self-start">
        <p className="eyebrow">Documentation</p>
        <ul className="mt-4 space-y-1 border-l border-line">
          {toc.map((x) => (
            <li key={x.id}>
              <a href={`#${x.id}`} className="-ml-px block border-l border-transparent py-1.5 pl-4 text-[0.88rem] text-ink-soft hover:border-acid hover:text-ink">
                {x.label}
              </a>
            </li>
          ))}
        </ul>
        <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="mt-6 flex items-center gap-1 font-mono text-[0.7rem] text-muted hover:text-ink">
          GitHub <ArrowUpRight className="size-3" />
        </a>
      </aside>

      <article className="min-w-0 max-w-[780px]">
        <h1 className="display text-[clamp(2.4rem,5vw,4rem)]">{s({ fr: "Documentation", en: "Documentation", zh: "文档" })}</h1>
        <p className="mt-4 mb-12 max-w-[60ch] text-[1.05rem] text-ink-soft">
          {s({
            fr: "Tout pour faire tourner OpenFactory en local, brancher vos agents et lire les indicateurs.",
            en: "Everything to run OpenFactory locally, plug in your agents and read the KPIs.",
            zh: "在本地运行 OpenFactory、接入智能体、解读指标所需的一切。",
          })}
        </p>

        <Section id="start" n="01" title={toc[0].label}>
          <p>{s({ fr: "Le jumeau, la web app et les agents. La web app relaie l'API du jumeau : un seul lien.", en: "The twin, the web app and the agents. The web app proxies the twin API: one link.", zh: "孪生、网页应用与智能体。网页应用代理孪生 API：一个入口。" })}</p>
          <Code title="terminal">{`git clone ${GITHUB_URL}.git && cd OpenFactory

# 1. digital twin (Python stdlib): API, MCP, Modbus, one year of history
docker compose up -d --build twin                                          # :8080

# 2. OpenClaw agents: installs the 6 agents, then starts the gateway
TWIN_URL=http://127.0.0.1:8080 agents/scripts/install.sh --apply
openclaw gateway

# 3. ops service (badges, work orders, crew memory)
python agents/ops/server.py                                                # :8001

# 4. web app (Next.js): chat, console, supervision, agents
cd front-viz && cp .env.local.example .env.local && npm i && npm run dev   # :3000

# 5. this site (optional)
cd site && npm i && npm run dev                                            # :3002`}</Code>
        </Section>

        <Section id="architecture" n="02" title={toc[1].label}>
          <p>
            {s({
              fr: "Le jumeau simule la ligne minute par minute (6 postes, tampons, pannes, coûts). Il publie son état, détecte les dérives et réveille l'agent chef par webhook. L'agent lit et simule via MCP, puis propose une action. Un humain valide dans la web app ; la consigne part aux badges de l'atelier.",
              en: "The twin simulates the line minute by minute (6 stations, buffers, faults, costs). It publishes its state, detects drift and wakes the chief agent through a webhook. The agent reads and simulates over MCP, then proposes an action. A human approves in the web app; the order goes to the shop-floor badges.",
              zh: "孪生按分钟模拟产线（6 个工位、缓存、故障、成本），发布状态、检测偏差，并通过 webhook 唤醒主管智能体。智能体经 MCP 读取与模拟后提出操作，由人在网页应用中批准，指令下发到车间工牌。",
            })}
          </p>
          <Code>{`twin (backend/) ──state, events──▶ web app (front-viz/)  ◀── human approves
   │  ▲                                     │
 webhook  MCP /mcp                      /api/chat
   ▼  │                                     ▼
OpenClaw gateway ── ATLAS ─┬─ TITAN    (stations, live)       crew: you chat with them
                           └─ MERCURY  (suppliers, Exa)
                    ATLAS ─┬─ MEDIC    (repair queue)          background: ATLAS calls them
                           ├─ SENTINEL (challenges risky actions)
                           └─ ORACLE   (reviews, lessons) ──▶ ops (badges, memory)`}</Code>
        </Section>

        <Section id="agents" n="03" title={toc[2].label}>
          <Table
            head={["agent", s({ fr: "rôle", en: "role", zh: "职责" }), s({ fr: "outils", en: "tools", zh: "工具" })]}
            rows={[
              ["ATLAS · of-chief", s({ fr: "Directeur d'usine : diagnostique, simule, propose, une personne valide", en: "Plant manager: diagnoses, simulates, proposes, a human approves", zh: "厂长：诊断、模拟、建议，由人批准" }), "twin MCP, ops"],
              ["TITAN · of-machines", s({ fr: "Opérations : état des 6 postes, criticité par les tampons", en: "Operations: state of the 6 stations, buffer-based criticality", zh: "运营：6 个工位状态，基于缓存的严重度" }), "twin MCP"],
              ["MERCURY · of-market", s({ fr: "Achats : prix matières et fournisseurs, sourcés", en: "Procurement: sourced material prices and suppliers", zh: "采购：有来源的原材料价格与供应商" }), "Exa"],
              ["MEDIC · of-maintenance", s({ fr: "Arrière-plan : classe les dépannages, prépare les ordres de travail", en: "Background: ranks repairs, prepares the work orders", zh: "后台：排序维修并准备工单" }), "twin MCP, archive"],
              ["SENTINEL · of-critic", s({ fr: "Arrière-plan : conteste les actions à risque avant validation", en: "Background: challenges risky actions before approval", zh: "后台：在批准前质疑高风险操作" }), "twin MCP"],
              ["ORACLE · of-coach", s({ fr: "Arrière-plan : note chaque incident, écrit des leçons", en: "Background: scores each incident, writes lessons", zh: "后台：为每次事件评分并总结经验" }), "ops memory"],
            ]}
          />
        </Section>

        <Section id="mcp" n="04" title={toc[3].label}>
          <p>{s({ fr: "Le jumeau expose un serveur MCP en HTTP streamable sur /mcp. Lecture publique ; les outils d'écriture demandent la clé agent.", en: "The twin exposes a streamable-HTTP MCP server on /mcp. Reads are public; write tools need the agent key.", zh: "孪生在 /mcp 提供可流式 HTTP 的 MCP 服务器。读取公开；写入工具需要智能体密钥。" })}</p>
          <Code title="OpenClaw">{`openclaw config patch --file agents/openclaw/twin-mcp.patch.json5`}</Code>
          <Code title="Claude Code">{`claude mcp add --transport http twin http://127.0.0.1:8080/mcp \\
  --header "Authorization: Bearer $TWIN_AGENT_KEY"`}</Code>
          <Table
            head={[s({ fr: "outil", en: "tool", zh: "工具" }), s({ fr: "usage", en: "use", zh: "用途" })]}
            rows={[
              ["get_state · get_variables", s({ fr: "Postes, tampons, variables hors nominal", en: "Stations, buffers, off-nominal variables", zh: "工位、缓存、异常变量" })],
              ["get_forecast · get_history", s({ fr: "Prévisions de dérive, séries temporelles", en: "Drift forecasts, time series", zh: "偏差预测、时间序列" })],
              ["simulate", s({ fr: "Joue des options sur une copie du jumeau", en: "Plays options on a copy of the twin", zh: "在孪生副本上运行方案" })],
              ["record_diagnosis · propose_action", s({ fr: "Diagnostic et proposition (validation humaine)", en: "Diagnosis and proposal (human approval)", zh: "诊断与提议（需人工批准）" })],
              ["escalate · send_chat", s({ fr: "Escalade et message à l'astreinte", en: "Escalation and on-call message", zh: "升级与值班消息" })],
            ]}
          />
        </Section>

        <Section id="workflows" n="05" title={toc[4].label}>
          <p>
            {s({
              fr: "Chat : parlez à ATLAS, MERCURY ou TITAN. Chaque agent a ses questions suggérées et ses actions en un clic ; MERCURY cherche sur le web avec Exa et cite ses sources. Les réponses viennent du vrai agent OpenClaw, avec les outils MCP du jumeau.",
              en: "Chat: talk to ATLAS, MERCURY or TITAN. Each agent has its suggested questions and one-click actions; MERCURY searches the web with Exa and cites its sources. Answers come from the real OpenClaw agent, with the twin's MCP tools.",
              zh: "对话：与 ATLAS、MERCURY 或 TITAN 交流。每个智能体都有推荐问题和一键操作；MERCURY 用 Exa 搜索网络并注明来源。回答来自真实的 OpenClaw 智能体，并使用孪生的 MCP 工具。",
            })}
          </p>
          <p>
            {s({
              fr: "Console : l'horloge, les scénarios, la décision en attente à valider ou refuser, et l'activité des agents. Chaque validation est signée avec le nom de votre profil dans le journal d'audit du jumeau.",
              en: "Console: the clock, the scenarios, the pending decision to approve or reject, and the agents' activity. Every approval is signed with your profile name in the twin's audit log.",
              zh: "控制台：时钟、场景、待批准或拒绝的决策以及智能体活动。每次批准都会以您的个人资料姓名记录在孪生的审计日志中。",
            })}
          </p>
        </Section>

        <Section id="kpis" n="06" title={toc[5].label}>
          <Table
            head={[s({ fr: "indicateur", en: "kpi", zh: "指标" }), s({ fr: "définition", en: "definition", zh: "定义" }), s({ fr: "repère", en: "benchmark", zh: "基准" })]}
            rows={[
              ["TRS / OEE", s({ fr: "Disponibilité × Performance × Qualité", en: "Availability × Performance × Quality", zh: "可用率 × 性能 × 质量" }), s({ fr: "85 % world class", en: "85 % world class", zh: "世界级 85%" })],
              ["MTTR", s({ fr: "Durée moyenne entre ouverture et clôture d'une alarme", en: "Mean time from alarm open to close", zh: "报警从开启到关闭的平均时长" }), s({ fr: "à minimiser", en: "minimize", zh: "越低越好" })],
              ["MTBF", s({ fr: "Temps de marche divisé par le nombre d'alarmes", en: "Run time divided by number of alarms", zh: "运行时间除以报警次数" }), s({ fr: "à maximiser", en: "maximize", zh: "越高越好" })],
              [s({ fr: "Valeur perdue", en: "Lost value", zh: "损失价值" }), s({ fr: "Véhicules perdus × valeur par véhicule", en: "Vehicles lost × value per vehicle", zh: "损失车辆 × 单车价值" }), s({ fr: "2,3 M$/h en grande usine auto", en: "$2.3M/h in a large auto plant", zh: "大型汽车厂每小时 230 万美元" })],
            ]}
          />
          <p className="font-mono text-[0.72rem] text-muted">
            {s({ fr: "Sources", en: "Sources", zh: "来源" })} :{" "}
            <a className="underline underline-offset-4 hover:text-ink" href="https://assets.new.siemens.com/siemens/assets/api/uuid:1b43afb5-2d07-47f7-9eb7-893fe7d0bc59/TCOD-2024_original.pdf" target="_blank" rel="noreferrer">Siemens, True Cost of Downtime 2024</a>
            {" · "}
            <a className="underline underline-offset-4 hover:text-ink" href="https://www.oee.com/world-class-oee/" target="_blank" rel="noreferrer">oee.com, World-class OEE</a>
          </p>
        </Section>

        <Section id="security" n="07" title={toc[6].label}>
          <ul className="space-y-2">
            {[
              s({ fr: "Trois niveaux : lecture publique, clé agent (écriture limitée), jeton humain (démo, horloge, validation).", en: "Three levels: public read, agent key (limited writes), human token (demo, clock, approval).", zh: "三级：公开读取、智能体密钥（有限写入）、人工令牌（演示、时钟、批准）。" }),
              s({ fr: "Le jeton humain n'est jamais donné à un agent. Une action à risque attend toujours un humain.", en: "The human token is never given to an agent. A risky action always waits for a human.", zh: "人工令牌绝不交给智能体。高风险操作始终等待人工。" }),
              s({ fr: "Les secrets vivent dans des fichiers .env ignorés par git, jamais dans le code ni dans le front.", en: "Secrets live in git-ignored .env files, never in code or the front end.", zh: "密钥保存在被 git 忽略的 .env 文件中，绝不写入代码或前端。" }),
              s({ fr: "Le copilote de la web app appelle votre gateway OpenClaw locale ; il est désactivé hors démo locale.", en: "The web app copilot calls your local OpenClaw gateway; it is off outside local demos.", zh: "网页应用副驾驶调用本地 OpenClaw 网关；非本地演示时关闭。" }),
            ].map((x) => (
              <li key={x} className="flex gap-3">
                <span className="mt-2 size-1.5 shrink-0 bg-acid" />
                {x}
              </li>
            ))}
          </ul>
        </Section>
      </article>
    </div>
  );
}
