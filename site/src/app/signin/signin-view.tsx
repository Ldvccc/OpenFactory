"use client";

import { AgentMark } from "@/components/agent-mark";
import { useT } from "@/lib/i18n";
import { SignInForm } from "./signin-form";

export function SignInView() {
  const t = useT();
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
        <div className="flex items-center gap-3">
          <AgentMark size={26} />
          <p className="font-mono text-[0.68rem] text-muted">
            {t({ fr: "5 agents OpenClaw vous attendent dans l'espace démo.", en: "5 OpenClaw agents are waiting in the demo workspace.", zh: "5 个 OpenClaw 智能体在演示空间等您。" })}
          </p>
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-[440px] flex-col justify-center">
        <p className="eyebrow">{t({ fr: "Espace OpenFactory", en: "OpenFactory workspace", zh: "OpenFactory 工作区" })}</p>
        <h2 className="display mt-4 text-[clamp(2.2rem,3.4vw,3rem)]">{t({ fr: "Ravi de vous revoir.", en: "Welcome back.", zh: "欢迎回来。" })}</h2>
        <p className="mb-10 mt-3 text-muted">{t({ fr: "Connectez-vous à l'espace démo.", en: "Sign in to the demo workspace.", zh: "登录演示工作区。" })}</p>
        <SignInForm />
      </div>
    </section>
  );
}
