"use client";

import Link from "next/link";
import { ArrowUpRight } from "@/components/icons";
import { IsoFactory } from "@/components/iso-factory";
import { useLang, useT } from "@/lib/i18n";
import { useLive } from "@/lib/live";

// One screen, no scroll: one sentence, the live isometric factory, four live counters.
export function HomeView() {
  const t = useT();
  const { lang } = useLang();
  const live = useLive();
  const on = !!live?.live;
  const n = (v: number | null | undefined, d = 0) => (v == null ? "–" : v.toLocaleString(lang === "fr" ? "fr-FR" : lang === "zh" ? "zh-CN" : "en-US", { maximumFractionDigits: d }));

  const counters = [
    { label: t({ fr: "TRS", en: "OEE", zh: "设备综合效率" }), value: n(live?.oee, 1), unit: "%" },
    { label: t({ fr: "Cadence", en: "Throughput", zh: "节拍" }), value: n(live?.vph), unit: t({ fr: "véh/h", en: "veh/h", zh: "辆/时" }) },
    { label: t({ fr: "Produits", en: "Produced", zh: "已生产" }), value: n(live?.produced), unit: t({ fr: "véh", en: "veh", zh: "辆" }) },
    { label: t({ fr: "Valeur perdue", en: "Value lost", zh: "损失价值" }), value: n(live?.lostEur), unit: "€" },
  ];

  return (
    <section className="relative min-h-0 flex-1 px-4 pb-4 sm:px-6">
      <div className="corners site-grid relative mx-auto flex h-full max-w-[1400px] flex-col overflow-hidden border-x border-b border-line">
        {/* the factory */}
        <div className="pointer-events-none absolute inset-y-0 right-0 w-full md:w-[64%]">
          <IsoFactory live={live} />
        </div>

        {/* sentence */}
        <div className="relative z-10 max-w-[560px] px-8 pt-12 sm:px-12 md:pt-20">
          <p className="eyebrow flex items-center gap-2">
            <span className={`size-1.5 ${on ? "blink bg-acid" : "bg-muted"}`} />
            {on ? t({ fr: "Jumeau numérique · en direct", en: "Digital twin · live", zh: "数字孪生 · 实时" }) : t({ fr: "Jumeau numérique · open source", en: "Digital twin · open source", zh: "数字孪生 · 开源" })}
          </p>
          <h1 className="display mt-5 text-[2.6rem] text-ink sm:text-[3.6rem] lg:text-[4.2rem]">
            {t({ fr: "L'usine que vos agents IA savent lire.", en: "The factory your AI agents can read.", zh: "让 AI 智能体读懂你的工厂。" })}
          </h1>
          <p className="mt-6 max-w-[460px] text-[1.02rem] leading-relaxed text-ink-soft">
            {t({
              fr: "Un jumeau en temps réel. Des agents OpenClaw qui simulent, chiffrent et proposent. Vous décidez.",
              en: "A real-time twin. OpenClaw agents that simulate, price and propose. You decide.",
              zh: "实时孪生。OpenClaw 智能体负责模拟、核算与建议，由你来决策。",
            })}
          </p>
          <div className="mt-8 flex flex-wrap gap-2 text-[0.9rem]">
            <Link href="/signin" className="flex items-center gap-1.5 bg-acid px-5 py-3 font-medium text-white transition-opacity hover:opacity-90">
              {t({ fr: "Ouvrir la démo", en: "Open the demo", zh: "打开演示" })} <ArrowUpRight className="size-3.5" />
            </Link>
            <Link href="/docs" className="border border-line bg-paper px-5 py-3 text-ink-soft transition-colors hover:text-ink">
              {t({ fr: "Lire la doc", en: "Read the docs", zh: "阅读文档" })}
            </Link>
          </div>
        </div>

        {/* live counters, bottom right (Morpho-like) */}
        <div className="relative z-10 mt-auto flex flex-wrap items-end justify-between gap-6 px-8 pb-8 sm:px-12">
          <p className="font-mono text-[0.66rem] text-muted">
            © 2026 OpenFactory · {t({ fr: "sources des données : jumeau local", en: "data: local twin", zh: "数据：本地孪生" })}
            {on && live?.t != null ? ` · t+${live.t} min` : ""}
          </p>
          <dl className="grid grid-cols-2 gap-x-10 gap-y-4 text-right sm:grid-cols-4">
            {counters.map((c) => (
              <div key={c.label}>
                <dt className="eyebrow">{c.label}</dt>
                <dd className="mt-1 font-mono text-[1.5rem] tabular-nums tracking-tight text-ink sm:text-[1.8rem]">
                  {c.value}
                  <span className="ml-1 text-[0.8rem] text-muted">{c.unit}</span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
