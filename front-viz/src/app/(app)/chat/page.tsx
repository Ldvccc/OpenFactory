"use client";

import { useEffect, useRef, useState } from "react";
import ApiKeyCard, { announceKeyCleared } from "@/components/ApiKeyCard";
import Markdown from "@/components/Markdown";
import { AgentAvatar, PixelIcon } from "@/components/shell/Pixel";
import { Card, Chip, PageHeader } from "@/components/ui";
import { CREW, crewName } from "@/lib/crew";
import { useT, type Text } from "@/lib/i18n";
import { useTwinData } from "@/lib/TwinProvider";
import { formatEuro } from "@/lib/status";

type Source = { n: number; title: string; url: string; date: string | null };
type Msg = { role: "user" | "agent" | "system"; text: string; agent?: string; ms?: number; error?: boolean; sources?: Source[]; twin?: boolean; web?: boolean };

const MAX_HISTORY = 6; // the server keeps the same number of turns

const PROMPTS: Text[] = [
  { en: "Give me a line status: where are we losing OEE right now?", fr: "Fais le point sur la ligne : où perd-on du TRS en ce moment ?", zh: "汇报产线状态：现在 OEE 损失在哪里？" },
  { en: "If we start body-shop maintenance now, how many vehicles do we lose? Compare with waiting for the break.", fr: "Si on lance une maintenance du ferrage maintenant, combien de véhicules perd-on ? Compare avec attendre la pause.", zh: "如果现在对焊装做维护，会损失多少辆车？与等到休息时间相比如何？" },
  { en: "Which station is the bottleneck and what would it take to sustain 66 veh/h?", fr: "Quel poste est le goulot et que faudrait-il pour tenir 66 véh/h ?", zh: "哪个工位是瓶颈？要稳定 66 辆/时需要什么？" },
  { en: "/web Latest steel coil prices in China and the main suppliers", fr: "/web Prix actuels de l'acier en bobine en Chine et principaux fournisseurs", zh: "/web 中国卷钢最新价格及主要供应商" },
];

const STEPS: Text[] = [
  { en: "Reading the twin and memory", fr: "Lecture du jumeau et de la mémoire", zh: "读取孪生与记忆" },
  { en: "Analysing the variables", fr: "Analyse des variables", zh: "分析变量" },
  { en: "Simulations", fr: "Simulations", zh: "仿真" },
  { en: "Writing the answer", fr: "Rédaction de la réponse", zh: "撰写回答" },
];

const COMMANDS: { cmd: string; help: Text }[] = [
  { cmd: "/web", help: { en: "search the web (Exa) before answering", fr: "chercher sur le web (Exa) avant de répondre", zh: "先联网搜索（Exa）再回答" } },
  { cmd: "/sources", help: { en: "show the sources of the last answer", fr: "afficher les sources de la dernière réponse", zh: "显示上一个回答的来源" } },
  { cmd: "/clear", help: { en: "start a new conversation", fr: "nouvelle conversation", zh: "开始新对话" } },
];

export default function ChatPage() {
  const t = useT();
  const { raw } = useTwinData();
  const [agent, setAgent] = useState("of-chief");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [web, setWeb] = useState(false);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const session = useRef<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const current = CREW.find((a) => a.id === agent)!;

  useEffect(() => {
    // Not on first paint (it would hide the page header). Braces matter: scrollIntoView may return a Promise.
    if (msgs.length || busy) endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [msgs, busy]);
  useEffect(() => {
    if (!busy) return;
    const id = setInterval(() => setStep((s) => Math.min(STEPS.length - 1, s + 1)), 9000);
    return () => clearInterval(id);
  }, [busy]);

  const showSources = () => {
    const last = [...msgs].reverse().find((m) => m.role === "agent" && !m.error);
    const lines = !last
      ? [t({ en: "No answer yet.", fr: "Pas encore de réponse.", zh: "还没有回答。" })]
      : [
          ...(last.twin ? [t({ en: "- **Digital twin** (live, through the MCP server): measured and simulated plant data", fr: "- **Jumeau numérique** (en direct, via le serveur MCP) : données mesurées et simulées de l'usine", zh: "- **数字孪生**（通过 MCP 实时读取）：工厂实测与仿真数据" })] : []),
          ...(last.sources ?? []).map((s) => `- [${s.n}] [${s.title}](${s.url})${s.date ? ` · ${s.date}` : ""} · ${t({ en: "web, external", fr: "web, externe", zh: "网络，外部" })}`),
        ];
    if (last && lines.length === 0) lines.push(t({ en: "No source was attached to the last answer.", fr: "Aucune source n'est attachée à la dernière réponse.", zh: "上一个回答没有附带来源。" }));
    setMsgs((m) => [...m, { role: "system", text: `**Sources**\n\n${lines.join("\n")}` }]);
  };

  const ask = async (raw: string) => {
    let question = raw.trim();
    if (!question || busy) return;
    setInput("");
    if (question === "/sources") return showSources();
    if (question === "/clear") {
      session.current = null;
      return setMsgs([]);
    }
    let useWeb = web;
    if (question.startsWith("/web ")) {
      useWeb = true;
      question = question.slice(5).trim();
    }
    session.current ??= crypto.randomUUID();
    // Only answered exchanges with the agent being asked; a failed question is dropped with its error.
    const history = msgs
      .flatMap((m, i) => (m.role === "user" && msgs[i + 1]?.role === "agent" && !msgs[i + 1].error && msgs[i + 1].agent === agent ? [m, msgs[i + 1]] : []))
      .slice(-MAX_HISTORY)
      .map((m) => ({ role: m.role, text: m.text }));
    setMsgs((m) => [...m, { role: "user", text: question, web: useWeb }]);
    setStep(0);
    setBusy(true);
    try {
      const res = await fetch("/api/copilot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question, agent, session: session.current, history, web: useWeb }) });
      const json = await res.json();
      if (json.needKey) announceKeyCleared();
      const notes = json.webError ? [{ role: "system" as const, text: json.webError, error: true }] : [];
      setMsgs((m) => [
        ...m,
        ...notes,
        json.ok
          ? { role: "agent", agent, text: json.text || "(empty answer)", ms: json.durationMs, sources: json.sources ?? [], twin: !!current.usesTwin }
          : { role: "agent", agent, text: json.error ?? "Error.", error: true },
      ]);
    } catch {
      setMsgs((m) => [...m, { role: "agent", agent, text: t({ en: "Chat unreachable.", fr: "Chat injoignable.", zh: "无法连接对话服务。" }), error: true }]);
    } finally {
      setBusy(false);
    }
  };

  const k = raw?.kpis ?? {};
  const slash = input.startsWith("/") && !input.includes(" ") ? COMMANDS.filter((c) => c.cmd.startsWith(input)) : [];

  return (
    <div className="flex min-h-full flex-col pb-8">
      <PageHeader eyebrow={t({ en: "Intelligence · OpenClaw", fr: "Intelligence · OpenClaw", zh: "智能 · OpenClaw" })} title={t({ en: "Chat", fr: "Chat", zh: "对话" })}>
        <Chip tone="acid">{t({ en: "read-only · no action without approval", fr: "lecture seule · aucune action sans validation", zh: "只读 · 未经批准不执行操作" })}</Chip>
      </PageHeader>

      <div className="grid flex-1 grid-cols-1 gap-4 px-8 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-h-[520px] flex-col border border-line bg-white">
          <div className="flex-1 overflow-y-auto px-6 py-5">
            {msgs.length === 0 && (
              <div className="mx-auto max-w-xl py-10 text-center">
                <div className="mx-auto w-fit"><AgentAvatar seed={agent} size={44} /></div>
                <p className="mt-4 text-[22px] font-light tracking-tight">
                  {t({ en: "Ask", fr: "Demandez à", zh: "询问" })} <span className="font-mono font-semibold tracking-wider">{current.name}</span>
                </p>
                <p className="mt-2 text-[13.5px] text-muted">{t(current.mission)}</p>
                <div className="mt-6 grid gap-2 text-left">
                  {PROMPTS.map((p) => (
                    <button key={p.en} type="button" onClick={() => ask(t(p))} className="flex items-center gap-3 border border-line px-4 py-2.5 text-[13px] text-ink-soft hover:border-ink/40 hover:text-ink">
                      <PixelIcon name="play" size={10} className="text-acid" /> {t(p)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="flex flex-col gap-5">
              {msgs.map((m, i) =>
                m.role === "user" ? (
                  <div key={i} className="ml-auto max-w-[75%] border border-line bg-slate-100 px-4 py-2.5 text-[13.5px]">
                    {m.web && <span className="mr-2 font-mono text-[10.5px] text-acid">/web</span>}
                    {m.text}
                  </div>
                ) : m.role === "system" ? (
                  <div key={i} className={`border-l-2 px-4 py-1 text-[13px] ${m.error ? "border-red-500 text-red-700" : "border-line"}`}>
                    <Markdown text={m.text} />
                  </div>
                ) : (
                  <div key={i} className="flex gap-3">
                    <AgentAvatar seed={m.agent ?? "agent"} size={28} />
                    <div className={`min-w-0 flex-1 border-l-2 pl-4 ${m.error ? "border-red-500" : "border-acid"}`}>
                      <p className="mb-1 font-mono text-[10.5px] text-muted">
                        {crewName(m.agent)}
                        {m.ms ? ` · ${(m.ms / 1000).toFixed(0)} s` : ""}
                      </p>
                      {m.error ? <p className="text-[13.5px] text-red-700">{m.text}</p> : <Markdown text={m.text} />}
                      {!m.error && (m.twin || (m.sources?.length ?? 0) > 0) && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {m.twin && <Chip tone="acid">{t({ en: "twin · live", fr: "jumeau · live", zh: "孪生 · 实时" })}</Chip>}
                          {m.sources?.map((s) => (
                            <a key={s.url} href={s.url} target="_blank" rel="noreferrer" title={s.title} className="inline-flex max-w-[260px] items-center gap-1.5 border border-line px-2 py-0.5 font-mono text-[11px] text-ink-soft hover:border-ink/40">
                              <span className="text-acid">[{s.n}]</span>
                              <span className="truncate">{new URL(s.url).hostname.replace(/^www\./, "")}</span>
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ),
              )}
              {busy && (
                <div className="flex gap-3">
                  <AgentAvatar seed={agent} size={28} />
                  <div className="border-l-2 border-line pl-4">
                    {STEPS.map((s, i) => (
                      <p key={s.en} className={`flex items-center gap-2 py-0.5 font-mono text-[12px] ${i < step ? "text-muted line-through" : i === step ? "text-ink" : "text-muted/50"}`}>
                        {i === step ? <span className="dot-pulse flex gap-0.5"><span className="size-1 bg-acid" /><span className="size-1 bg-acid" /><span className="size-1 bg-acid" /></span> : <span className="w-[14px]">{i < step ? "✓" : "·"}</span>}
                        {t(s)}
                      </p>
                    ))}
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>
          </div>

          <div className="relative border-t border-line">
            {slash.length > 0 && (
              <ul className="absolute inset-x-3 bottom-full mb-1 border border-line bg-paper py-1 shadow-xl">
                {slash.map((c) => (
                  <li key={c.cmd}>
                    <button type="button" onMouseDown={(e) => { e.preventDefault(); setInput(c.cmd === "/web" ? "/web " : c.cmd); }} className="flex w-full gap-3 px-3 py-1.5 text-left text-[12.5px] hover:bg-white">
                      <span className="w-16 font-mono text-acid">{c.cmd}</span>
                      <span className="text-muted">{t(c.help)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <form onSubmit={(e) => { e.preventDefault(); ask(input); }} className="flex items-center gap-3 px-4 py-3">
              <button type="button" onClick={() => setWeb((w) => !w)} aria-pressed={web} title={t({ en: "Search the web (Exa) before answering", fr: "Chercher sur le web (Exa) avant de répondre", zh: "回答前联网搜索（Exa）" })} className={`border px-2 py-1 font-mono text-[11px] ${web ? "border-acid bg-acid text-on-acid" : "border-line text-muted hover:text-ink"}`}>
                WEB
              </button>
              <input value={input} onChange={(e) => setInput(e.target.value)} disabled={busy} placeholder={t({ en: `Ask ${current.name}… (/ for commands)`, fr: `Demander à ${current.name}… (/ pour les commandes)`, zh: `询问 ${current.name}…（输入 / 查看命令）` })} className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-muted" />
              <button type="submit" disabled={busy || !input.trim()} className="bg-acid px-3.5 py-1.5 text-[13px] font-medium text-on-acid disabled:opacity-40">{t({ en: "Send", fr: "Envoyer", zh: "发送" })}</button>
            </form>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <Card title={t({ en: "Agent", fr: "Agent", zh: "智能体" })}>
            <div className="flex flex-col gap-1">
              {CREW.map((a) => (
                <button key={a.id} type="button" onClick={() => setAgent(a.id)} className={`flex items-start gap-3 px-2 py-2 text-left ${agent === a.id ? "bg-slate-100" : "hover:bg-slate-50"}`}>
                  <AgentAvatar seed={a.id} size={24} />
                  <span className="min-w-0">
                    <span className="block text-[13px]"><span className="font-mono font-semibold tracking-wider">{a.name}</span> <span className="text-[11.5px] text-muted">{t(a.title)}</span></span>
                    <span className="block text-[11.5px] text-muted">{t(a.mission)}</span>
                  </span>
                </button>
              ))}
            </div>
          </Card>
          <ApiKeyCard />
          <Card title={t({ en: "Live context", fr: "Contexte en direct", zh: "实时上下文" })}>
            <ul className="flex flex-col gap-1.5 font-mono text-[11.5px] text-ink-soft">
              <li className="flex justify-between"><span className="text-muted">OEE</span>{k.oee_pct != null ? `${k.oee_pct.toFixed(1)} %` : "–"}</li>
              <li className="flex justify-between"><span className="text-muted">{t({ en: "Rate", fr: "Cadence", zh: "节拍" })}</span>{k.throughput_vph != null ? `${Math.round(k.throughput_vph)} veh/h` : "–"}</li>
              <li className="flex justify-between"><span className="text-muted">{t({ en: "Gap to plan", fr: "Écart au plan", zh: "与计划差距" })}</span>{k.delta_veh != null ? `${Math.round(k.delta_veh)} veh` : "–"}</li>
              <li className="flex justify-between"><span className="text-muted">{t({ en: "Value lost", fr: "Valeur perdue", zh: "损失价值" })}</span>{k.lost_value_eur != null ? formatEuro(k.lost_value_eur) : "–"}</li>
            </ul>
            <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
              {t({ en: "Agents read this themselves through the twin's MCP server. Web results are always marked external.", fr: "Les agents lisent ces données eux-mêmes via le serveur MCP du jumeau. Les résultats web sont toujours marqués externes.", zh: "智能体通过孪生的 MCP 服务器自行读取这些数据。网络结果始终标记为外部来源。" })}
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
