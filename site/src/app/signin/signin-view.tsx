"use client";

import { useSyncExternalStore } from "react";
import { DecryptText } from "@/components/decrypt-text";
import { AgentMark } from "@/components/agent-mark";
import { ArrowUpRight } from "@/components/icons";
import { useT } from "@/lib/i18n";
import { useLive } from "@/lib/live";

// Entry to the web app: any email signs in (see app/api/signin/route.ts), no password, no accounts.
// Agent names and colours match front-viz/src/lib/agentRoster.ts.
const CREW = [
  { code: "ATLAS", color: "#1c1de6", en: "Plant manager: weighs the options, proposes, a human approves.", fr: "Directeur d'usine : pèse les options, propose, un humain valide.", zh: "厂长：权衡方案并提出建议，由人批准。" },
  { code: "MERCURY", color: "#0f9d8a", en: "Procurement: suppliers and prices from the web (Exa), always sourced.", fr: "Achats : fournisseurs et prix trouvés sur le web (Exa), toujours sourcés.", zh: "采购：通过网络（Exa）查找供应商与价格，均注明来源。" },
  { code: "TITAN", color: "#e8590c", en: "Operations: reads the 6 stations live and rates how serious a fault is.", fr: "Opérations : lit les 6 postes en direct et qualifie la gravité d'une panne.", zh: "运营：实时读取 6 个工位并评估故障严重度。" },
];
const noop = () => () => {};
const BACKGROUND = ["MEDIC", "SENTINEL", "ORACLE"];

export function SignInView() {
  const t = useT();
  // /api/signin sends people back here with ?error=email when the address is invalid.
  const error = useSyncExternalStore(noop, () => new URLSearchParams(window.location.search).has("error"), () => false);
  const live = useLive();
  const pillars = [
    { n: "01", title: t({ fr: "Un jumeau pour comprendre", en: "A twin to understand", zh: "用孪生来理解" }), body: t({ fr: "Votre ligne, minute par minute, interrogeable.", en: "Your line, minute by minute, queryable.", zh: "逐分钟、可查询的产线。" }) },
    { n: "02", title: t({ fr: "Des agents pour simuler", en: "Agents to simulate", zh: "用智能体来模拟" }), body: t({ fr: "Chaque option chiffrée avant d'agir.", en: "Every option priced before acting.", zh: "行动前为每个方案定价。" }) },
    { n: "03", title: t({ fr: "Un humain pour décider", en: "A human to decide", zh: "由人来决定" }), body: t({ fr: "Rien ne part sans votre validation.", en: "Nothing ships without your approval.", zh: "未经您批准，任何操作都不会执行。" }) },
  ];
  return (
    <section className="mx-auto grid w-full max-w-[1240px] flex-1 items-stretch gap-12 px-6 py-10 lg:grid-cols-2 lg:gap-20">
      <div className="site-grid corners hidden flex-col justify-between border border-line p-10 lg:flex">
        <div>
          <p className="eyebrow">{t({ fr: "Construire · Simuler · Agir", en: "Build · Simulate · Act", zh: "构建 · 模拟 · 行动" })}</p>
          <h1 className="display mt-6 text-[clamp(2.4rem,4vw,3.6rem)]">
            {t({ fr: "Le poste de pilotage de votre usine.", en: "The control room of your factory.", zh: "您工厂的控制室。" })}
          </h1>
        </div>
        <ul className="my-10 border-l border-t border-line">
          {pillars.map((p) => (
            <li key={p.n} className="flex items-center gap-6 border-b border-r border-line bg-canvas/70 px-6 py-4">
              <span className="font-mono text-[0.72rem] text-acid">{p.n}</span>
              <span>
                <span className="block text-[1.02rem]">{p.title}</span>
                <span className="mt-0.5 block text-[0.85rem] text-muted">{p.body}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="font-mono text-[0.68rem] text-muted">
          {live === null
            ? t({ fr: "Connexion au jumeau…", en: "Connecting to the twin…", zh: "正在连接孪生…" })
            : live.live
            ? t({ fr: `Jumeau en direct · minute ${live.t ?? "–"}`, en: `Twin live · minute ${live.t ?? "–"}`, zh: `孪生实时运行 · 第 ${live.t ?? "–"} 分钟` })
            : t({ fr: "Jumeau non joignable depuis ce site pour l'instant.", en: "The twin is not reachable from this site right now.", zh: "目前无法从本站连接孪生。" })}
        </p>
      </div>

      <div className="rise mx-auto flex w-full max-w-[420px] flex-col justify-center">
        <p className="eyebrow"><DecryptText text={t({ fr: "Espace OpenFactory", en: "OpenFactory workspace", zh: "OpenFactory 工作区" })} /></p>
        <h2 className="display mt-4 text-[clamp(2.2rem,3.4vw,3rem)]">{t({ fr: "Se connecter.", en: "Sign in.", zh: "登录。" })}</h2>
        <p className="mt-3 text-muted">
          {t({ fr: "N'importe quel email ouvre l'application. On le garde seulement pour rester en contact.", en: "Any email opens the app. We only keep it to stay in touch.", zh: "任意邮箱即可进入应用。我们只用它与您保持联系。" })}
        </p>
        <form action="/api/signin" method="post" className="mt-8">
          <label htmlFor="email" className="text-[0.85rem] text-ink-soft">{t({ fr: "Email", en: "Email", zh: "邮箱" })}</label>
          <input
            id="email" name="email" type="email" required autoComplete="email" autoFocus placeholder="you@company.com"
            className="mt-2 w-full border border-line bg-field px-4 py-3 text-ink outline-none transition-colors placeholder:text-muted focus:border-acid"
          />
          {error && <p className="mt-2 text-[0.8rem] text-ember">{t({ fr: "Cet email n'a pas l'air valide.", en: "This email doesn't look valid.", zh: "邮箱格式似乎不正确。" })}</p>}
          <button type="submit" className="group mt-4 flex w-full items-center justify-center gap-1.5 bg-acid px-5 py-3.5 font-medium text-white transition-opacity hover:opacity-90">
            {t({ fr: "Entrer dans l'app", en: "Enter the app", zh: "进入应用" })}
            <ArrowUpRight className="size-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </button>
        </form>
        <ul className="mt-10 flex flex-col gap-3 border-t border-line pt-6">
          {CREW.map((a) => (
            <li key={a.code} className="flex items-center gap-3 text-[0.82rem] text-ink-soft">
              <AgentMark color={a.color} size={18} />
              <span className="font-mono text-[0.72rem] tracking-wider text-ink">{a.code}</span>
              <span className="truncate text-muted">{t(a)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 font-mono text-[0.66rem] text-muted">
          {t({ fr: "En arrière-plan, appelés par ATLAS : ", en: "In the background, called by ATLAS: ", zh: "后台由 ATLAS 调用：" })}
          {BACKGROUND.join(" · ")}
        </p>
      </div>
    </section>
  );
}
