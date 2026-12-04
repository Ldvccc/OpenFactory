"use client";

import { Pixel } from "@/components/pixel";
import { useT } from "@/lib/i18n";
import { ContactForm } from "./contact-form";

export function ContactView() {
  const t = useT();
  const points = [
    {
      icon: "sim" as const,
      title: t({ fr: "Un diagnostic de votre ligne.", en: "A diagnosis of your line.", zh: "诊断您的产线。" }),
      body: t({
        fr: "On rejoue vos arrêts sur un jumeau, on chiffre ce qu'ils coûtent et ce qu'un agent aurait proposé.",
        en: "We replay your stops on a twin, price what they cost and what an agent would have proposed.",
        zh: "我们在孪生上重放您的停机，计算其成本以及智能体会给出的建议。",
      }),
    },
    {
      icon: "plug" as const,
      title: t({ fr: "Branché sur votre existant.", en: "Plugged into what you have.", zh: "接入您现有的系统。" }),
      body: t({
        fr: "Supervision (SCADA), automates Modbus, vos agents. Un humain valide chaque action à risque.",
        en: "SCADA, Modbus PLCs, your own agents. A human approves every risky action.",
        zh: "SCADA、Modbus PLC、您自己的智能体。每个高风险操作都由人批准。",
      }),
    },
    {
      icon: "book" as const,
      title: t({ fr: "Open source, sans engagement.", en: "Open source, no strings.", zh: "开源，无附加条件。" }),
      body: t({
        fr: "Le code est ouvert. Notre but : vous aider à optimiser, pas à vous vendre une licence.",
        en: "The code is open. Our goal: help you optimize, not sell you a license.",
        zh: "代码开源。我们的目标是帮助您优化，而不是卖授权。",
      }),
    },
  ];
  return (
    <section className="mx-auto grid w-full max-w-[1240px] flex-1 gap-12 px-6 py-[clamp(2.5rem,8vh,5rem)] lg:grid-cols-2 lg:gap-20">
      <div>
        <p className="eyebrow">{t({ fr: "Parler à un ingénieur", en: "Talk to an engineer", zh: "联系工程师" })}</p>
        <h1 className="display mt-4 max-w-[14ch] text-[clamp(2.6rem,5vw,4.2rem)]">
          {t({ fr: "Optimisons votre ligne, ensemble.", en: "Let's optimize your line, together.", zh: "一起优化您的产线。" })}
        </h1>
        <ul className="mt-10 border-l border-t border-line">
          {points.map((p) => (
            <li key={p.title} className="flex gap-4 border-b border-r border-line p-5">
              <span className="grid size-8 shrink-0 place-items-center border border-line text-acid">
                <Pixel name={p.icon} size={14} />
              </span>
              <p className="text-[0.95rem] leading-relaxed text-muted">
                <span className="text-ink">{p.title}</span> {p.body}
              </p>
            </li>
          ))}
        </ul>
      </div>
      <div className="corners self-start border border-line bg-paper p-6 sm:p-10">
        <ContactForm />
      </div>
    </section>
  );
}
