"use client";

import Link from "next/link";
import { useState } from "react";
import AgentJournal from "@/components/AgentJournal";
import Markdown from "@/components/Markdown";
import { AgentAvatar } from "@/components/shell/Pixel";
import { Card, Chip } from "@/components/ui";
import { CREW } from "@/lib/crew";
import { useT } from "@/lib/i18n";
import { useTwinData } from "@/lib/TwinProvider";
import { useOps } from "@/lib/useOps";

// The console's link to the agents: ask a crew member about what the twin shows right now, and follow
// what the agents did on this twin (journal). Same /api/copilot as the Chat, so the same key rules.
export default function CrewDesk() {
  const t = useT();
  const { state, events } = useTwinData();
  const { opsEvents } = useOps();
  const [agent, setAgent] = useState("of-chief");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<{ agent: string; text: string; error?: boolean } | null>(null);
  const live = state?.source === "live";
  const current = CREW.find((c) => c.id === agent)!;

  const ask = async (question: string) => {
    if (!question.trim() || busy) return;
    setBusy(true);
    setAnswer(null);
    try {
      const res = await fetch("/api/copilot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question, agent }) });
      const json = await res.json();
      setAnswer(json.ok ? { agent, text: json.text } : { agent, text: json.error ?? "Error.", error: true });
    } catch {
      setAnswer({ agent, text: "Unreachable.", error: true });
    } finally {
      setBusy(false);
    }
  };

  const quick = [
    t({ en: "What is happening on the line right now, and what do you recommend?", fr: "Que se passe-t-il sur la ligne en ce moment et que recommandes-tu ?", zh: "产线现在发生了什么？你有什么建议？" }),
    t({ en: "Which variable will cross a threshold first, and when?", fr: "Quelle variable va franchir un seuil en premier, et quand ?", zh: "哪个变量会最先越限？什么时候？" }),
  ];

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[380px_minmax(0,1fr)]">
      <Card title={t({ en: "Crew on this twin", fr: "L'équipe sur ce jumeau", zh: "本孪生上的团队" })} action={<Chip tone={live ? "acid" : "neutral"}>{live ? "MCP · live" : "offline"}</Chip>}>
        <div className="flex flex-wrap gap-1.5">
          {CREW.filter((c) => c.usesTwin).map((c) => (
            <button key={c.id} type="button" onClick={() => setAgent(c.id)} className={`flex items-center gap-2 border px-2 py-1 ${agent === c.id ? "border-acid bg-acid/10" : "border-line hover:border-ink/40"}`}>
              <AgentAvatar seed={c.id} size={16} />
              <span className="font-mono text-[11.5px] font-semibold tracking-wider">{c.name}</span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-[12px] text-muted">{t(current.mission)}</p>
        <div className="mt-3 flex flex-col gap-1.5">
          {quick.map((x) => (
            <button key={x} type="button" disabled={busy} onClick={() => ask(x)} className="border border-line px-3 py-1.5 text-left text-[12.5px] text-ink-soft hover:border-ink/40 hover:text-ink disabled:opacity-50">
              {x}
            </button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); ask(q); }} className="mt-2 flex gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} disabled={busy} placeholder={t({ en: `Ask ${current.name}…`, fr: `Demander à ${current.name}…`, zh: `询问 ${current.name}…` })} className="min-w-0 flex-1 border border-line bg-transparent px-2.5 py-1.5 text-[13px] outline-none focus:border-acid" />
          <button type="submit" disabled={busy || !q.trim()} className="bg-acid px-3 text-[12.5px] font-medium text-on-acid disabled:opacity-40">{busy ? "…" : t({ en: "Ask", fr: "Demander", zh: "提问" })}</button>
        </form>
        {busy && <p className="mt-3 font-mono text-[11.5px] text-muted">{current.name} {t({ en: "is reading the twin…", fr: "lit le jumeau…", zh: "正在读取孪生…" })}</p>}
        {answer && (
          <div className={`mt-3 max-h-[320px] overflow-y-auto border-l-2 pl-3 text-[13px] ${answer.error ? "border-red-500 text-red-700" : "border-acid"}`}>
            {answer.error ? answer.text : <Markdown text={answer.text} />}
          </div>
        )}
        <Link href="/chat" className="mt-3 inline-block text-[12px] text-acid hover:underline">{t({ en: "Continue in Chat →", fr: "Continuer dans le Chat →", zh: "在对话中继续 →" })}</Link>
      </Card>
      <div className="h-[460px] overflow-hidden">
        <AgentJournal events={events} opsEvents={opsEvents} connected={live} />
      </div>
    </div>
  );
}
