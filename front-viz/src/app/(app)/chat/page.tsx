"use client";

// Chat with the agent team. Web search (Exa) runs on the server; the chosen OpenClaw agent answers with
// the twin's live data and cites the web sources. Commands: /sources, /web <query>, /clear, /help.
// Plant alerts (alarms, breakdowns, approval requests, ATLAS's messages to the on-call operator) are
// inserted in the conversation as they happen. The conversation is kept in this browser (localStorage).

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import Markdown from "@/components/Markdown";
import { AgentAvatar, PixelIcon } from "@/components/shell/Pixel";
import { Card, Chip, PageHeader } from "@/components/ui";
import { AGENTS, COMING_AGENTS } from "@/lib/agentRoster";
import { profileOf } from "@/lib/agentProfiles";
import { useTwinData } from "@/lib/TwinProvider";
import { formatEuro } from "@/lib/status";

type Source = { n: number; title: string; url: string; date: string | null; snippet: string };
type Msg =
  | { role: "user"; text: string }
  | { role: "agent"; agent: string; text: string | null; sources: Source[]; ms?: number; error?: string | null; searchError?: string | null }
  | { role: "system"; text: string; sources?: Source[] }
  | { role: "alert"; key: string; t: number; kind: string; text: string };

const COMMANDS = [
  { cmd: "/sources", help: "show the web sources used for the last answer" },
  { cmd: "/web <query>", help: "search the web only (Exa), without asking an agent" },
  { cmd: "/clear", help: "clear this conversation" },
  { cmd: "/help", help: "list the commands" },
];
const HISTORY_KEY = "of.chat.history";
const MAX_KEPT = 120;
/** Twin events worth an entry in the conversation, with their label and where to act on them. */
const ALERT_KINDS: Record<string, { label: string; tone: string; href: string; cta: string }> = {
  alarm_raised: { label: "Alarm", tone: "border-red-500 text-red-700", href: "/alarms", cta: "Open alarms" },
  alarm_worsened: { label: "Alarm worsened", tone: "border-red-500 text-red-700", href: "/alarms", cta: "Open alarms" },
  breakdown: { label: "Breakdown", tone: "border-red-500 text-red-700", href: "/alarms", cta: "Open alarms" },
  fault_injected: { label: "Machine fault", tone: "border-red-500 text-red-700", href: "/alarms", cta: "Open alarms" },
  early_warning: { label: "Early warning", tone: "border-amber-500 text-amber-700", href: "/alarms", cta: "Open alarms" },
  scenario_injected: { label: "Incident", tone: "border-amber-500 text-amber-700", href: "/console", cta: "Open console" },
  approval_requested: { label: "Approval needed", tone: "border-acid text-acid", href: "/console", cta: "Review in console" },
  agent_message: { label: "ATLAS to on-call", tone: "border-acid text-acid", href: "/console", cta: "Open console" },
};
const alertKey = (e: { type: string; t: number; text?: string }) => `${e.type}:${e.t}:${e.text ?? ""}`;
const STEPS = ["Searching the web", "Reading the twin", "Thinking", "Writing the answer"];

export default function ChatPage() {
  const { raw, events } = useTwinData();
  const [agent, setAgent] = useState(AGENTS[0].code);
  const [web, setWeb] = useState(true);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const session = useRef<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const loaded = useRef(false);
  const seen = useRef<Set<string>>(new Set());

  // Restore the conversation of this browser once, then keep it saved. ?agent=TITAN picks the agent.
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("agent");
    if (wanted && AGENTS.some((x) => x.code === wanted)) setTimeout(() => setAgent(wanted), 0);
    try {
      const saved = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]") as Msg[];
      saved.forEach((m) => m.role === "alert" && seen.current.add(m.key));
      if (saved.length) setTimeout(() => setMsgs(saved), 0);
    } catch {}
    loaded.current = true;
  }, []);
  useEffect(() => {
    if (!loaded.current) return;
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(msgs.slice(-MAX_KEPT)));
    } catch {}
  }, [msgs]);

  // Plant alerts join the conversation as they happen (the last few are shown on a first visit).
  useEffect(() => {
    const fresh: Msg[] = [];
    for (const e of events.slice(-40)) {
      const isAgentMsg = e.type === "agent_log" && e.step === "Message" && e.agent === "openclaw";
      const kind = isAgentMsg ? "agent_message" : e.type;
      if (!ALERT_KINDS[kind] || !e.text) continue;
      const key = alertKey({ type: kind, t: e.t, text: e.text });
      if (seen.current.has(key)) continue;
      seen.current.add(key);
      fresh.push({ role: "alert", key, t: e.t, kind, text: e.text });
    }
    if (fresh.length) setTimeout(() => setMsgs((m) => [...m, ...fresh.slice(-8)]), 0);
  }, [events]);

  useEffect(() => {
    // Only once the conversation has started: on an empty chat the page must stay at the top.
    if (busy || msgs.some((m) => m.role !== "alert")) endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [msgs, busy]);
  useEffect(() => {
    if (!busy) return;
    const id = setInterval(() => setStep((s) => Math.min(STEPS.length - 1, s + 1)), 7000);
    return () => clearInterval(id);
  }, [busy]);

  const lastSources = (): Source[] => {
    for (let i = msgs.length - 1; i >= 0; i--) {
      const m = msgs[i];
      if (m.role === "agent" && m.sources.length) return m.sources;
      if (m.role === "system" && m.sources?.length) return m.sources;
    }
    return [];
  };

  const call = async (payload: Record<string, unknown>) => {
    const res = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    return res.json();
  };

  const ask = async (q: string) => {
    const text = q.trim();
    if (!text || busy) return;
    setInput("");
    if (text === "/clear") {
      setMsgs([]);
      session.current = null;
      return;
    }
    if (text === "/help") {
      setMsgs((m) => [...m, { role: "user", text }, { role: "system", text: COMMANDS.map((c) => `**${c.cmd}**: ${c.help}`).join("\n\n") }]);
      return;
    }
    if (text === "/sources") {
      const s = lastSources();
      setMsgs((m) => [...m, { role: "user", text }, { role: "system", text: s.length ? `Sources of the last answer (${s.length}):` : "No web source used yet.", sources: s }]);
      return;
    }
    session.current ??= crypto.randomUUID();
    setMsgs((m) => [...m, { role: "user", text }]);
    setStep(web ? 0 : 1);
    setBusy(true);
    try {
      if (text.startsWith("/web ")) {
        const json = await call({ question: text.slice(5), searchOnly: true, agent, session: session.current });
        setMsgs((m) => [
          ...m,
          json.searchError
            ? { role: "system", text: json.searchError }
            : { role: "system", text: `${json.sources.length} web result${json.sources.length > 1 ? "s" : ""}:`, sources: json.sources },
        ]);
      } else {
        const json = await call({ question: text, agent, web, session: session.current });
        setMsgs((m) => [...m, { role: "agent", agent: json.agent ?? agent, text: json.text ?? null, sources: json.sources ?? [], ms: json.durationMs, error: json.ok ? null : (json.error ?? "Error."), searchError: json.searchError }]);
      }
    } catch {
      setMsgs((m) => [...m, { role: "system", text: "Chat unreachable." }]);
    } finally {
      setBusy(false);
    }
  };

  const k = raw?.kpis ?? {};
  const current = AGENTS.find((a) => a.code === agent)!;
  const profile = profileOf(current.id);
  const hasConversation = msgs.some((m) => m.role !== "alert");
  const showCommands = input.startsWith("/") && !busy;

  return (
    <div className="flex min-h-full flex-col pb-8">
      <PageHeader eyebrow="Agents · OpenClaw · web search Exa" title="Chat">
        <Chip tone="acid">read-only · no action without human approval</Chip>
      </PageHeader>

      <div className="grid flex-1 grid-cols-1 gap-4 px-8 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-h-[560px] flex-col border border-line bg-white">
          <div className="flex-1 overflow-y-auto px-6 py-5">
            {!hasConversation && (
              <div className="mx-auto max-w-xl py-10 text-center">
                <div className="mx-auto w-fit"><AgentAvatar seed={current.id ?? current.code} size={44} /></div>
                <p className="mt-4 text-[22px] font-light tracking-tight">Ask {current.code} anything about the plant.</p>
                <p className="mt-2 text-[13.5px] text-muted">{profile?.summary ?? current.mission}</p>
                <div className="mt-6 grid gap-2 text-left">
                  {(profile?.questions ?? []).map((p) => (
                    <button key={p} type="button" onClick={() => ask(p)} className="flex items-center gap-3 border border-line px-4 py-2.5 text-[13px] text-ink-soft hover:border-ink/40 hover:text-ink">
                      <PixelIcon name="play" size={10} className="text-acid" /> {p}
                    </button>
                  ))}
                </div>
                <p className="mt-5 font-mono text-[11.5px] text-muted">Commands: /sources · /web &lt;query&gt; · /clear · /help</p>
              </div>
            )}
            <div className="flex flex-col gap-5">
              {msgs.map((m, i) =>
                m.role === "user" ? (
                  <div key={i} className="ml-auto max-w-[75%] border border-line bg-slate-100 px-4 py-2.5 text-[13.5px]">{m.text}</div>
                ) : m.role === "alert" ? (
                  <AlertRow key={m.key} kind={m.kind} t={m.t} text={m.text} />
                ) : m.role === "system" ? (
                  <div key={i} className="border-l-2 border-line pl-4 text-[13px] text-ink-soft">
                    <Markdown text={m.text} />
                    {m.sources && m.sources.length > 0 && <Sources sources={m.sources} />}
                  </div>
                ) : (
                  <div key={i} className="flex gap-3">
                    <AgentAvatar seed={AGENTS.find((a) => a.code === m.agent)?.id ?? m.agent} size={28} />
                    <div className={`min-w-0 flex-1 border-l-2 pl-4 ${m.error ? "border-red-500" : "border-acid"}`}>
                      <p className="mb-1 font-mono text-[10.5px] text-muted">
                        {m.agent}
                        {m.ms ? ` · ${(m.ms / 1000).toFixed(0)} s` : ""}
                        {m.sources.length ? ` · ${m.sources.length} web source${m.sources.length > 1 ? "s" : ""}` : ""}
                      </p>
                      {m.text && <Markdown text={m.text} />}
                      {m.error && <p className="text-[13.5px] text-red-700">{m.error}</p>}
                      {m.searchError && <p className="mt-1 text-[12px] text-amber-700">Web search: {m.searchError}</p>}
                      {m.sources.length > 0 && <Sources sources={m.sources} />}
                    </div>
                  </div>
                ),
              )}
              {busy && (
                <div className="flex gap-3">
                  <AgentAvatar seed={current.id ?? current.code} size={28} />
                  <div className="border-l-2 border-line pl-4">
                    {STEPS.map((s, i) => (
                      <p key={s} className={`flex items-center gap-2 py-0.5 font-mono text-[12px] ${i < step ? "text-muted line-through" : i === step ? "text-ink" : "text-muted/50"}`}>
                        {i === step ? <span className="dot-pulse flex gap-0.5"><span className="size-1 bg-acid" /><span className="size-1 bg-acid" /><span className="size-1 bg-acid" /></span> : <span className="w-[14px]">{i < step ? "✓" : "·"}</span>}
                        {s}
                      </p>
                    ))}
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>
          </div>

          {profile && profile.actions.length > 0 && !busy && (
            <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-2.5">
              <span className="eyebrow !text-[10px]">{current.code} actions</span>
              {profile.actions.map((a) => (
                <button
                  key={a.label}
                  type="button"
                  onClick={() => ask(a.prompt)}
                  title={a.prompt}
                  className="border border-line px-2.5 py-1 text-[12px] text-ink-soft hover:border-acid hover:text-acid"
                >
                  {a.label}
                </button>
              ))}
            </div>
          )}
          {showCommands && (
            <ul className="border-t border-line bg-slate-50 px-4 py-2 font-mono text-[12px]">
              {COMMANDS.filter((c) => c.cmd.startsWith(input.split(" ")[0])).map((c) => (
                <li key={c.cmd}>
                  <button type="button" onClick={() => setInput(c.cmd.split(" ")[0] + (c.cmd.includes("<") ? " " : ""))} className="py-0.5 text-left hover:text-acid">
                    <b>{c.cmd}</b> <span className="text-muted">· {c.help}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={(e) => { e.preventDefault(); ask(input); }} className="flex items-center gap-3 border-t border-line px-4 py-3">
            <span className="font-mono text-[12px] text-acid">&gt;</span>
            <input value={input} onChange={(e) => setInput(e.target.value)} disabled={busy} placeholder={`Ask ${current.code}… (type / for commands)`} className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-muted" />
            <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-[12px] text-muted" title="Search the web with Exa before answering">
              <input type="checkbox" checked={web} onChange={(e) => setWeb(e.target.checked)} /> Web
            </label>
            <button type="submit" disabled={busy || !input.trim()} className="bg-acid px-3.5 py-1.5 text-[13px] font-medium text-on-acid disabled:opacity-40">Send</button>
          </form>
        </div>

        <div className="flex flex-col gap-4">
          <Card title="Agent">
            <div className="flex flex-col gap-1">
              {AGENTS.map((a) => (
                <button key={a.code} type="button" onClick={() => setAgent(a.code)} className={`flex items-start gap-3 px-2 py-2 text-left ${agent === a.code ? "bg-slate-100" : "hover:bg-slate-50"}`}>
                  <AgentAvatar seed={a.id ?? a.code} size={24} />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium">{a.code} <span className="font-normal text-muted">· {a.title}</span></span>
                    <span className="block text-[11.5px] text-muted">{a.mission}</span>
                  </span>
                </button>
              ))}
              <p className="mt-2 px-2 text-[11px] text-muted">Coming soon: {COMING_AGENTS.map((a) => a.code).join(", ")}.</p>
            </div>
          </Card>
          <Card title="Live context">
            <ul className="flex flex-col gap-1.5 font-mono text-[11.5px] text-ink-soft">
              <li className="flex justify-between"><span className="text-muted">OEE</span>{k.oee_pct != null ? `${k.oee_pct.toFixed(1)} %` : "–"}</li>
              <li className="flex justify-between"><span className="text-muted">Rate</span>{k.throughput_vph != null ? `${Math.round(k.throughput_vph)} veh/h` : "–"}</li>
              <li className="flex justify-between"><span className="text-muted">Gap to plan</span>{k.delta_veh != null ? `${Math.round(k.delta_veh)} veh` : "–"}</li>
              <li className="flex justify-between"><span className="text-muted">Value lost</span>{k.lost_value_eur != null ? formatEuro(k.lost_value_eur) : "–"}</li>
            </ul>
            <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
              The agent reads this data itself through the twin&apos;s MCP server. Web sources come from Exa and are listed under each answer.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}

function AlertRow({ kind, t, text }: { kind: string; t: number; text: string }) {
  const k = ALERT_KINDS[kind];
  return (
    <div className={`flex items-start gap-3 border-l-2 bg-slate-50 px-4 py-2.5 ${k?.tone ?? "border-line"}`}>
      <span className="shrink-0 font-mono text-[10.5px] uppercase tracking-wider">{k?.label ?? kind}</span>
      <p className="min-w-0 flex-1 text-[13px] text-ink">
        <span className="mr-2 font-mono text-[11px] text-muted">T+{String(t).padStart(3, "0")}</span>
        {text}
      </p>
      {k && (
        <Link href={k.href} className="shrink-0 font-mono text-[11px] text-acid hover:underline">
          {k.cta} →
        </Link>
      )}
    </div>
  );
}

function Sources({ sources }: { sources: Source[] }) {
  return (
    <ol className="mt-3 space-y-1.5 border-t border-line pt-2">
      {sources.map((s) => (
        <li key={s.n} className="text-[12px]">
          <span className="mr-1.5 font-mono text-muted">[{s.n}]</span>
          <a href={s.url} target="_blank" rel="noreferrer" className="font-medium text-acid hover:underline">{s.title}</a>
          {s.date && <span className="ml-1.5 text-muted">· {s.date}</span>}
          {s.snippet && <p className="ml-6 line-clamp-2 text-muted">{s.snippet}</p>}
        </li>
      ))}
    </ol>
  );
}
