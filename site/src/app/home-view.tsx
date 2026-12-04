"use client";

import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "@/components/icons";
import { Pixel, type PixelName } from "@/components/pixel";
import { ProductPreview } from "@/components/product-preview";
import { useT } from "@/lib/i18n";
import { useLive } from "@/lib/live";

const fmt = (n: number | null | undefined, d = 0) => (n == null ? "–" : n.toLocaleString("fr-FR", { maximumFractionDigits: d, minimumFractionDigits: d }));

export function HomeView() {
  const t = useT();
  const live = useLive();
  const on = !!live?.live;

  const counters = [
    { label: t({ fr: "TRS en direct", en: "Live OEE", zh: "实时 OEE" }), value: on ? `${fmt(live?.oee, 1)} %` : "84,7 %" },
    { label: t({ fr: "Cadence", en: "Line rate", zh: "节拍" }), value: on ? `${fmt(live?.vph)} / ${fmt(live?.target)}` : "60 / 60", unit: t({ fr: "véh/h", en: "veh/h", zh: "辆/时" }) },
    { label: t({ fr: "Véhicules produits", en: "Vehicles built", zh: "已生产车辆" }), value: on ? fmt(live?.produced) : "420" },
    { label: t({ fr: "Agents connectés", en: "Agents connected", zh: "已连接智能体" }), value: "5", unit: "OpenClaw" },
  ];

  const problems = [
    {
      big: t({ fr: "2,3 M$", en: "$2.3M", zh: "230 万美元" }),
      text: t({
        fr: "Coût d'une heure d'arrêt non planifié dans une grande usine automobile.",
        en: "Cost of one hour of unplanned downtime in a large automotive plant.",
        zh: "大型汽车工厂每小时计划外停机的成本。",
      }),
      src: "Siemens, True Cost of Downtime 2024",
      href: "https://assets.new.siemens.com/siemens/assets/api/uuid:1b43afb5-2d07-47f7-9eb7-893fe7d0bc59/TCOD-2024_original.pdf",
    },
    {
      big: "11 %",
      text: t({
        fr: "Du chiffre d'affaires des 500 plus grands industriels perdu en arrêts non planifiés.",
        en: "Of revenue lost to unplanned downtime by the world's 500 largest manufacturers.",
        zh: "全球 500 强制造企业因计划外停机损失的营收比例。",
      }),
      src: "Siemens, True Cost of Downtime 2024",
      href: "https://assets.new.siemens.com/siemens/assets/api/uuid:1b43afb5-2d07-47f7-9eb7-893fe7d0bc59/TCOD-2024_original.pdf",
    },
    {
      big: "85 %",
      text: t({
        fr: "TRS world class (90 × 95 × 99,9). Beaucoup de lignes plafonnent entre 60 et 75 %.",
        en: "World-class OEE (90 × 95 × 99.9). Many lines plateau between 60 and 75 %.",
        zh: "世界级 OEE（90 × 95 × 99.9）。许多产线停留在 60% 至 75%。",
      }),
      src: "Nakajima, TPM · oee.com",
      href: "https://www.oee.com/world-class-oee/",
    },
  ];

  const steps: { icon: PixelName; tag: string; title: string; body: string }[] = [
    {
      icon: "chat",
      tag: "01 · ask",
      title: t({ fr: "Vous posez la question", en: "You ask", zh: "您提问" }),
      body: t({
        fr: "« Si on arrête le ferrage maintenant, combien de véhicules perd-on ? » En langage naturel, depuis la web app ou votre propre agent.",
        en: "“If we stop the body shop now, how many cars do we lose?” In plain language, from the web app or your own agent.",
        zh: "“如果现在停焊装线，会损失多少辆车？”用自然语言，在网页应用或您自己的智能体中提问。",
      }),
    },
    {
      icon: "db",
      tag: "02 · read",
      title: t({ fr: "L'agent lit l'usine", en: "The agent reads the plant", zh: "智能体读取工厂" }),
      body: t({
        fr: "Variables, seuils, tampons, historique et mémoire des incidents, via le serveur MCP du jumeau.",
        en: "Variables, thresholds, buffers, history and incident memory, through the twin's MCP server.",
        zh: "通过孪生的 MCP 服务器读取变量、阈值、缓存、历史和事件记忆。",
      }),
    },
    {
      icon: "sim",
      tag: "03 · simulate",
      title: t({ fr: "Il simule les options", en: "It simulates the options", zh: "模拟各个方案" }),
      body: t({
        fr: "Chaque scénario est joué sur le jumeau : véhicules perdus, coût, risque. Aucun chiffre inventé.",
        en: "Each scenario runs on the twin: vehicles lost, cost, risk. No made-up numbers.",
        zh: "每个方案都在孪生上运行：损失车辆、成本、风险。绝不编造数字。",
      }),
    },
    {
      icon: "report",
      tag: "04 · report",
      title: t({ fr: "Il rédige le compte rendu", en: "It writes the report", zh: "撰写报告" }),
      body: t({
        fr: "Constat, analyse, simulations, recommandation. Vous validez, l'action part aux équipes.",
        en: "Findings, analysis, simulations, recommendation. You approve, the action goes to the crew.",
        zh: "现状、分析、模拟、建议。您批准后，指令下发给团队。",
      }),
    },
  ];

  return (
    <>
      {/* HERO */}
      <section className="site-grid border-b border-line">
        <div className="mx-auto max-w-[1240px] px-6 pb-16 pt-[clamp(3rem,10vh,7rem)]">
          <p className="eyebrow flex items-center gap-2">
            <span className="size-1.5 bg-acid" />
            {t({ fr: "Jumeau numérique · Agents OpenClaw · Open source", en: "Digital twin · OpenClaw agents · Open source", zh: "数字孪生 · OpenClaw 智能体 · 开源" })}
          </p>
          <h1 className="display mt-6 max-w-[16ch] text-[clamp(2.8rem,7vw,6rem)]">
            {t({ fr: "L'usine que vos agents IA savent lire.", en: "The factory your AI agents can read.", zh: "让 AI 智能体读懂的工厂。" })}
          </h1>
          <p className="mt-6 max-w-[58ch] text-[clamp(1rem,1.3vw,1.15rem)] leading-relaxed text-ink-soft">
            {t({
              fr: "OpenFactory transforme une ligne de production en jumeau numérique interrogeable. Vos agents simulent chaque option, chiffrent l'impact et proposent. Vous gardez la décision.",
              en: "OpenFactory turns a production line into a digital twin you can query. Your agents simulate every option, price the impact and propose. You keep the decision.",
              zh: "OpenFactory 把生产线变成可查询的数字孪生。智能体模拟每个方案、量化影响并提出建议。决定权始终在您手中。",
            })}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/signin" className="flex items-center gap-2 bg-acid px-5 py-3 font-medium text-canvas hover:bg-acid/85">
              {t({ fr: "Ouvrir la démo", en: "Open the demo", zh: "打开演示" })} <ArrowRight />
            </Link>
            <Link href="/docs" className="flex items-center gap-2 border border-line px-5 py-3 text-ink-soft hover:border-ink/40 hover:text-ink">
              {t({ fr: "Lire la documentation", en: "Read the docs", zh: "阅读文档" })}
            </Link>
          </div>

          {/* live counters */}
          <div className="mt-14 grid grid-cols-2 border-l border-t border-line lg:grid-cols-4">
            {counters.map((c) => (
              <div key={c.label} className="corners border-b border-r border-line bg-canvas/60 px-5 py-5">
                <p className="eyebrow flex items-center gap-2">
                  {c.label}
                  {on && <span className="blink size-1 bg-acid" />}
                </p>
                <p className="mt-3 text-[clamp(1.6rem,2.6vw,2.4rem)] font-light tracking-tight tabular-nums">
                  {c.value}
                  {c.unit && <span className="ml-2 font-mono text-[0.7rem] text-muted">{c.unit}</span>}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-3 font-mono text-[0.62rem] text-muted">
            {on
              ? t({ fr: "Chiffres lus en direct sur le jumeau de démonstration.", en: "Figures read live from the demo twin.", zh: "数据实时读取自演示孪生。" })
              : t({ fr: "Jumeau de démo hors ligne : valeurs d'exemple.", en: "Demo twin offline: sample values.", zh: "演示孪生离线：示例数据。" })}
          </p>
        </div>
      </section>

      {/* PRODUCT */}
      <section id="product" className="scroll-mt-16 border-b border-line">
        <div className="mx-auto max-w-[1240px] px-6 py-20">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">{t({ fr: "Le produit", en: "The product", zh: "产品" })}</p>
              <h2 className="display mt-3 max-w-[22ch] text-[clamp(1.8rem,3.4vw,3rem)]">
                {t({ fr: "Une ligne vivante, des agents qui raisonnent dessus.", en: "A living line, agents that reason on it.", zh: "一条实时产线，一群在其上推理的智能体。" })}
              </h2>
            </div>
            <p className="max-w-[44ch] text-[0.92rem] text-ink-soft">
              {t({
                fr: "Six postes, des tampons, des pannes réalistes. Quand une dérive apparaît, l'agent la voit avant l'arrêt et propose la meilleure option chiffrée.",
                en: "Six stations, buffers, realistic faults. When drift appears, the agent sees it before the stop and proposes the best priced option.",
                zh: "六个工位、缓存、真实故障。一旦出现偏差，智能体会在停机前发现，并给出成本最优的方案。",
              })}
            </p>
          </div>
          <ProductPreview />
        </div>
      </section>

      {/* PROBLEM */}
      <section className="border-b border-line">
        <div className="mx-auto max-w-[1240px] px-6 py-20">
          <p className="eyebrow">{t({ fr: "Le problème", en: "The problem", zh: "问题" })}</p>
          <h2 className="display mt-3 max-w-[24ch] text-[clamp(1.8rem,3.4vw,3rem)]">
            {t({ fr: "Une minute d'arrêt coûte plus cher qu'une heure d'analyse.", en: "A minute of downtime costs more than an hour of analysis.", zh: "停机一分钟的代价，高于分析一小时。" })}
          </h2>
          <div className="mt-10 grid grid-cols-1 border-l border-t border-line md:grid-cols-3">
            {problems.map((p) => (
              <div key={p.big} className="flex flex-col border-b border-r border-line p-6">
                <p className="text-[clamp(2.4rem,4vw,3.4rem)] font-light tracking-tight text-acid">{p.big}</p>
                <p className="mt-3 flex-1 text-[0.95rem] leading-relaxed text-ink-soft">{p.text}</p>
                <a href={p.href} target="_blank" rel="noreferrer" className="mt-6 flex items-center gap-1 font-mono text-[0.62rem] text-muted hover:text-ink">
                  {p.src} <ArrowUpRight className="size-3" />
                </a>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* HOW */}
      <section className="site-grid border-b border-line">
        <div className="mx-auto max-w-[1240px] px-6 py-20">
          <p className="eyebrow">{t({ fr: "Comment ça marche", en: "How it works", zh: "工作原理" })}</p>
          <h2 className="display mt-3 max-w-[22ch] text-[clamp(1.8rem,3.4vw,3rem)]">
            {t({ fr: "Parler, lire, simuler, rendre compte.", en: "Ask, read, simulate, report.", zh: "提问、读取、模拟、报告。" })}
          </h2>
          <ol className="mt-10 grid grid-cols-1 gap-px bg-line md:grid-cols-2 lg:grid-cols-4">
            {steps.map((s) => (
              <li key={s.tag} className="bg-canvas p-6">
                <div className="flex items-center justify-between">
                  <span className="grid size-9 place-items-center border border-line text-acid">
                    <Pixel name={s.icon} size={16} />
                  </span>
                  <span className="font-mono text-[0.62rem] text-muted">{s.tag}</span>
                </div>
                <p className="mt-6 text-[1.1rem]">{s.title}</p>
                <p className="mt-2 text-[0.9rem] leading-relaxed text-ink-soft">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* OPEN */}
      <section className="border-b border-line">
        <div className="mx-auto grid max-w-[1240px] grid-cols-1 gap-10 px-6 py-20 lg:grid-cols-2">
          <div>
            <p className="eyebrow">{t({ fr: "Ouvert par nature", en: "Open by design", zh: "天生开放" })}</p>
            <h2 className="display mt-3 max-w-[18ch] text-[clamp(1.8rem,3.4vw,3rem)]">
              {t({ fr: "Branchez votre agent. Pas le nôtre.", en: "Plug in your agent. Not ours.", zh: "接入您自己的智能体。" })}
            </h2>
            <p className="mt-5 max-w-[48ch] text-[0.95rem] leading-relaxed text-ink-soft">
              {t({
                fr: "Le jumeau expose un serveur MCP. OpenClaw, Claude Code ou tout client MCP lit l'usine, simule et propose. Les actions à risque attendent toujours une validation humaine.",
                en: "The twin exposes an MCP server. OpenClaw, Claude Code or any MCP client reads the plant, simulates and proposes. Risky actions always wait for a human.",
                zh: "孪生提供 MCP 服务器。OpenClaw、Claude Code 或任何 MCP 客户端都能读取工厂、模拟并提出建议。高风险操作始终等待人工批准。",
              })}
            </p>
            <ul className="mt-6 space-y-2 text-[0.9rem] text-ink-soft">
              {[
                t({ fr: "Lecture publique, clé agent, jeton humain : trois niveaux de droits", en: "Public reads, agent key, human token: three permission levels", zh: "公开读取、智能体密钥、人工令牌：三级权限" }),
                t({ fr: "Workflows de test automatiques pour noter vos agents", en: "Automated test workflows to score your agents", zh: "自动化测试流程，为智能体打分" }),
                t({ fr: "Matériel réel : automates Modbus, badges d'atelier", en: "Real hardware: Modbus PLCs, shop-floor badges", zh: "真实硬件：Modbus PLC、车间工牌" }),
              ].map((x) => (
                <li key={x} className="flex gap-2">
                  <Pixel name="check" size={12} className="mt-1 shrink-0 text-acid" /> {x}
                </li>
              ))}
            </ul>
          </div>
          <div className="corners self-start border border-line bg-paper">
            <div className="flex items-center gap-2 border-b border-line px-4 py-2.5 font-mono text-[0.66rem] text-muted">
              <Pixel name="plug" size={12} className="text-acid" /> twin-mcp.patch.json5
            </div>
            <pre className="overflow-x-auto p-5 font-mono text-[0.78rem] leading-relaxed text-ink-soft">{`{
  mcp: {
    servers: {
      twin: {
        url: "http://<twin-host>:8080/mcp",
        transport: "streamable-http",
        headers: {
          Authorization: "Bearer \${TWIN_AGENT_KEY}",
        },
      },
    },
  },
}`}</pre>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="site-grid">
        <div className="mx-auto flex max-w-[1240px] flex-col items-start gap-6 px-6 py-20 md:flex-row md:items-end md:justify-between">
          <h2 className="display max-w-[20ch] text-[clamp(1.8rem,3.6vw,3.2rem)]">
            {t({ fr: "Optimisons votre ligne, ensemble.", en: "Let's optimize your line, together.", zh: "一起优化您的产线。" })}
          </h2>
          <div className="flex flex-wrap gap-3">
            <Link href="/contact" className="flex items-center gap-2 bg-acid px-5 py-3 font-medium text-canvas hover:bg-acid/85">
              {t({ fr: "Parler à un ingénieur", en: "Talk to an engineer", zh: "联系工程师" })} <ArrowRight />
            </Link>
            <Link href="/signin" className="border border-line px-5 py-3 text-ink-soft hover:border-ink/40 hover:text-ink">
              {t({ fr: "Ouvrir la démo", en: "Open the demo", zh: "打开演示" })}
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
