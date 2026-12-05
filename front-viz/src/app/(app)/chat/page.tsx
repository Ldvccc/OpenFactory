"use client";

// Chat with the agent crew. Each agent has its own questions and one-click actions; web search (Exa)
// runs on the server and the sources are listed under the answer. Conversations are kept in this
// browser (searchable, grouped by day) and reuse the same OpenClaw session, so the agent remembers them.

import { useEffect, useMemo, useRef, useState } from "react";
import Markdown from "@/components/Markdown";
import { AgentAvatar, PixelIcon } from "@/components/shell/Pixel";
import { Chip } from "@/components/ui";
import { AGENTS, type AgentAction, type AgentDef } from "@/lib/agentRoster";
import { useTwinData } from "@/lib/TwinProvider";
import { formatEuro } from "@/lib/status";

type Source = { n: number; title: string; url: string; date: string | null; snippet: string };
type Msg =
  | { role: "user"; text: string }
  | { role: "agent"; agent: string; text: string | null; sources: Source[]; ms?: number; mode?: string; error?: string | null; searchError?: string | null }
  | { role: "system"; text: string; sources?: Source[] };
type Conversation = { id: string; agent: string; title: string; updatedAt: number; msgs: Msg[] };

const STORE_KEY = "of.chat.conversations";
const MAX_CONVERSATIONS = 60;
const COMMANDS = [
  { cmd: "/sources", help: "show the web sources of the last answer" },
  { cmd: "/web <query>", help: "search the web only (Exa), without asking the agent" },
  { cmd: "/help", help: "list the commands" },
];
const STEPS = ["Searching the web", "Reading the twin", "Thinking", "Writing the answer"];

function loadConversations(): Conversation[] {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) ?? "[]");
  } catch {
    return [];
  }
}
function saveConversations(list: Conversation[]) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(list.slice(0, MAX_CONVERSATIONS)));
  } catch {}
}
function dayGroup(t: number): string {
  const d = new Date(t);
  const today = new Date();
  const diff = Math.floor((new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86400000);
  return diff <= 0 ? "Today" : diff === 1 ? "Yesterday" : diff < 7 ? "This week" : "Earlier";
}

export default function ChatPage() {
  const { raw } = useTwinData();
  const [agentCode, setAgentCode] = useState(AGENTS[0].code);
  const agent = AGENTS.find((a) => a.code === agentCode) ?? AGENTS[0];
  const [web, setWeb] = useState(agent.webDefault);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [convId, setConvId] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState<AgentAction | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // First render: saved conversations, and the agent given in the link (?agent=TITAN).
  useEffect(() => {
    const saved = loadConversations();
    const wanted = new URLSearchParams(window.location.search).get("agent");
    const pick = AGENTS.find((a) => a.code === wanted?.toUpperCase());
    setTimeout(() => {
      setConversations(saved);
      if (pick) {
        setAgentCode(pick.code);
        setWeb(pick.webDefault);
      }
    }, 0);
  }, []);
  useEffect(() => {
    if (msgs.length || busy) endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [msgs, busy]);
  useEffect(() => {
    if (!busy) return;
    const id = setInterval(() => setStep((s) => Math.min(STEPS.length - 1, s + 1)), 7000);
    return () => clearInterval(id);
  }, [busy]);

  const persist = (id: string, agentCodeNow: string, next: Msg[]) => {
    setConversations((prev) => {
      const firstUser = next.find((m) => m.role === "user") as { text: string } | undefined;
      const conv: Conversation = { id, agent: agentCodeNow, title: (firstUser?.text ?? "Conversation").slice(0, 80), updatedAt: Date.now(), msgs: next };
      const list = [conv, ...prev.filter((c) => c.id !== id)];
      saveConversations(list);
      return list;
    });
  };

  const switchAgent = (a: AgentDef) => {
    if (busy) return;
    setAgentCode(a.code);
    setWeb(a.webDefault);
    setConvId(null);
    setMsgs([]);
    setPending(null);
  };
  const openConversation = (c: Conversation) => {
    if (busy) return;
    const a = AGENTS.find((x) => x.code === c.agent) ?? AGENTS[0];
    setAgentCode(a.code);
    setWeb(a.webDefault);
    setConvId(c.id);
    setMsgs(c.msgs);
    setPending(null);
  };
  const newChat = () => {
    if (busy) return;
    setConvId(null);
    setMsgs([]);
    setPending(null);
  };
  const removeConversation = (id: string) => {
    setConversations((prev) => {
      const list = prev.filter((c) => c.id !== id);
      saveConversations(list);
      return list;
    });
    if (id === convId) newChat();
  };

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

  const ask = async (q: string, opts: { web?: boolean; display?: string } = {}) => {
    const text = q.trim();
    if (!text || busy) return;
    setInput("");
    setPending(null);
    if (text === "/help") {
      setMsgs((m) => [...m, { role: "user", text }, { role: "system", text: COMMANDS.map((c) => `**${c.cmd}**: ${c.help}`).join("\n\n") }]);
      return;
    }
    if (text === "/sources") {
      const s = lastSources();
      setMsgs((m) => [...m, { role: "user", text }, { role: "system", text: s.length ? `Sources of the last answer (${s.length}):` : "No web source used yet.", sources: s }]);
      return;
    }
    const id = convId ?? crypto.randomUUID();
    if (!convId) setConvId(id);
    const withUser: Msg[] = [...msgs, { role: "user", text: opts.display ?? text }];
    setMsgs(withUser);
    const useWeb = opts.web ?? web;
    setStep(useWeb ? 0 : 1);
    setBusy(true);
    let reply: Msg;
    try {
      if (text.startsWith("/web ")) {
        const json = await call({ question: text.slice(5), searchOnly: true, agent: agent.code, session: id });
        reply = json.searchError
          ? { role: "system", text: json.searchError }
          : { role: "system", text: `${json.sources.length} web result${json.sources.length > 1 ? "s" : ""}:`, sources: json.sources };
      } else {
        const json = await call({ question: text, agent: agent.code, web: useWeb, session: id });
        reply = { role: "agent", agent: json.agent ?? agent.code, text: json.text ?? null, sources: json.sources ?? [], ms: json.durationMs, mode: json.mode, error: json.ok ? null : (json.error ?? "Error."), searchError: json.searchError };
      }
    } catch {
      reply = { role: "system", text: "Chat unreachable." };
    }
    const next = [...withUser, reply];
    setMsgs(next);
    persist(id, agent.code, next);
    setBusy(false);
  };

  const runAction = (a: AgentAction) => {
    if (a.input) {
      setPending(a);
      setInput("");
      setTimeout(() => inputRef.current?.focus(), 0);
      return;
    }
    ask(a.prompt, { web: a.web ?? web, display: a.label });
  };
  const submit = () => {
    if (pending) {
      if (!input.trim()) return;
      ask(pending.prompt.replace("{input}", input.trim()), { web: pending.web ?? web, display: `${pending.label}: ${input.trim()}` });
    } else ask(input);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? conversations.filter((c) => c.title.toLowerCase().includes(q) || c.agent.toLowerCase().includes(q) || c.msgs.some((m) => "text" in m && m.text?.toLowerCase().includes(q)))
      : conversations;
    const groups = new Map<string, Conversation[]>();
    list.forEach((c) => {
      const g = dayGroup(c.updatedAt);
      groups.set(g, [...(groups.get(g) ?? []), c]);
    });
    return [...groups.entries()];
  }, [conversations, query]);

  const k = raw?.kpis ?? {};
  const showCommands = input.startsWith("/") && !busy && !pending;

  return (
    <div className="grid min-h-[calc(100vh-56px)] grid-cols-1 xl:grid-cols-[250px_minmax(0,1fr)_300px]">
      {/* Conversations */}
      <aside className="hidden flex-col border-r border-line bg-paper xl:flex">
        <div className="flex items-center gap-2 border-b border-line p-3">
          <button type="button" onClick={newChat} className="flex-1 bg-acid px-3 py-2 text-[13px] font-medium text-on-acid hover:bg-acid/85">New conversation</button>
        </div>
        <div className="border-b border-line p-3">
          <div className="flex items-center gap-2 border border-line bg-white px-2.5 py-1.5">
            <PixelIcon name="search" size={11} className="text-muted" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search conversations" className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted" />
            {query && <button type="button" onClick={() => setQuery("")} className="text-[12px] text-muted hover:text-ink" aria-label="Clear search">×</button>}
          </div>
        </div>
        <div className="flex-1 overflow-y-auto py-2">
          {filtered.length === 0 && (
            <p className="px-4 py-6 text-center text-[12.5px] text-muted">{query ? "No conversation matches." : "Your conversations will appear here."}</p>
          )}
          {filtered.map(([group, list]) => (
            <div key={group} className="mb-2">
              <p className="eyebrow px-4 py-1.5 !text-[10px]">{group}</p>
              {list.map((c) => {
                const a = AGENTS.find((x) => x.code === c.agent);
                return (
                  <div key={c.id} className={`group flex items-center gap-2 px-3 ${c.id === convId ? "bg-white" : "hover:bg-white/60"}`}>
                    <button type="button" onClick={() => openConversation(c)} className="flex min-w-0 flex-1 items-center gap-2 py-2 text-left">
                      <span className="size-2 shrink-0" style={{ background: a?.accent ?? "var(--color-muted)" }} />
                      <span className="min-w-0">
                        <span className="block truncate text-[13px]">{c.title}</span>
                        <span className="block font-mono text-[10px] text-muted">{c.agent} · {new Date(c.updatedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span>
                      </span>
                    </button>
                    <button type="button" onClick={() => removeConversation(c.id)} className="hidden text-[13px] text-muted hover:text-red-600 group-hover:block" aria-label="Delete conversation">×</button>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </aside>

      {/* Conversation */}
      <section className="flex min-h-0 flex-col bg-white">
        <header className="flex flex-wrap items-center gap-3 border-b border-line px-6 py-3" style={{ borderTop: `3px solid ${agent.accent}` }}>
          <AgentAvatar seed={agent.id} size={30} color={agent.accent} />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold leading-tight">{agent.code} <span className="font-normal text-muted">· {agent.title}</span></p>
            <p className="truncate text-[12px] text-muted">{agent.role}</p>
          </div>
          <Chip tone="acid">read-only · nothing happens without your approval</Chip>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {msgs.length === 0 && (
            <div className="mx-auto max-w-xl py-8">
              <p className="text-[21px] font-light tracking-tight">What do you need from {agent.code}?</p>
              <p className="mt-1.5 text-[13px] text-muted">
                {agent.twinTools.length ? "Reads the live digital twin. " : ""}
                {agent.webDefault ? "Searches the web with Exa and cites its sources. " : ""}
                Answers with figures; changes nothing on its own.
              </p>
              <div className="mt-5 grid gap-2">
                {agent.prompts.map((p) => (
                  <button key={p} type="button" onClick={() => ask(p)} className="flex items-start gap-3 border border-line px-4 py-2.5 text-left text-[13px] text-ink-soft hover:border-ink/40 hover:text-ink">
                    <span className="mt-1 size-1.5 shrink-0" style={{ background: agent.accent }} /> {p}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="flex flex-col gap-5">
            {msgs.map((m, i) =>
              m.role === "user" ? (
                <div key={i} className="ml-auto max-w-[75%] border border-line bg-slate-100 px-4 py-2.5 text-[13.5px]">{m.text}</div>
              ) : m.role === "system" ? (
                <div key={i} className="border-l-2 border-line pl-4 text-[13px] text-ink-soft">
                  <Markdown text={m.text} />
                  {m.sources && m.sources.length > 0 && <Sources sources={m.sources} />}
                </div>
              ) : (
                <AgentMessage key={i} m={m} />
              ),
            )}
            {busy && (
              <div className="flex gap-3">
                <AgentAvatar seed={agent.id} size={28} color={agent.accent} />
                <div className="border-l-2 border-line pl-4">
                  {STEPS.map((s, i) => (
                    <p key={s} className={`flex items-center gap-2 py-0.5 font-mono text-[12px] ${i < step ? "text-muted line-through" : i === step ? "text-ink" : "text-muted/50"}`}>
                      <span className="w-[14px]">{i < step ? "✓" : i === step ? "›" : "·"}</span>
                      {s}
                    </p>
                  ))}
                  <p className="mt-1 text-[11.5px] text-muted">A turn with the twin takes from 30 s to a few minutes.</p>
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>
        </div>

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
        {pending && (
          <div className="flex items-center justify-between border-t border-line bg-slate-50 px-4 py-2 text-[12.5px]">
            <span><b>{pending.label}</b> <span className="text-muted">· type the {pending.input} and press Enter</span></span>
            <button type="button" onClick={() => setPending(null)} className="text-muted hover:text-ink">Cancel</button>
          </div>
        )}
        <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="flex items-center gap-3 border-t border-line px-4 py-3">
          <span className="font-mono text-[12px]" style={{ color: agent.accent }}>&gt;</span>
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={busy}
            placeholder={pending ? pending.input : `Ask ${agent.code}… (type / for commands)`}
            className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-muted"
          />
          <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-[12px] text-muted" title="Search the web with Exa before answering">
            <input type="checkbox" checked={web} onChange={(e) => setWeb(e.target.checked)} /> Web
          </label>
          <button type="submit" disabled={busy || !input.trim()} className="bg-acid px-3.5 py-1.5 text-[13px] font-medium text-on-acid disabled:opacity-40">Send</button>
        </form>
      </section>

      {/* Agent and its actions */}
      <aside className="flex flex-col gap-5 border-l border-line bg-paper p-4">
        <div>
          <p className="eyebrow mb-2 !text-[10px]">Agents</p>
          <div className="grid grid-cols-3 gap-1.5 xl:grid-cols-2">
            {AGENTS.map((a) => (
              <button
                key={a.code}
                type="button"
                onClick={() => switchAgent(a)}
                className={`flex items-center gap-2 border px-2 py-1.5 text-left text-[12.5px] ${a.code === agent.code ? "border-ink/40 bg-white" : "border-line hover:bg-white/60"}`}
                title={`${a.code} · ${a.title}${a.inDemo ? "" : " (on demand)"}`}
              >
                <span className="size-2 shrink-0" style={{ background: a.accent }} />
                <span className="truncate font-medium">{a.code}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="eyebrow mb-2 !text-[10px]">{agent.code} actions</p>
          <div className="flex flex-col gap-1.5">
            {agent.actions.map((a) => (
              <button key={a.label} type="button" disabled={busy} onClick={() => runAction(a)} className="flex items-center justify-between border border-line bg-white px-3 py-2 text-left text-[13px] hover:border-ink/40 disabled:opacity-50">
                <span>{a.label}</span>
                <span className="font-mono text-[10px] text-muted">{a.web ? "web · " : ""}{a.input ? "…" : "run"}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="eyebrow mb-2 !text-[10px]">Live plant context</p>
          <ul className="flex flex-col gap-1.5 font-mono text-[11.5px] text-ink-soft">
            <li className="flex justify-between"><span className="text-muted">OEE</span>{k.oee_pct != null ? `${k.oee_pct.toFixed(1)} %` : "unavailable"}</li>
            <li className="flex justify-between"><span className="text-muted">Rate</span>{k.throughput_vph != null ? `${Math.round(k.throughput_vph)} veh/h` : "unavailable"}</li>
            <li className="flex justify-between"><span className="text-muted">Gap to plan</span>{k.delta_veh != null ? `${Math.round(k.delta_veh)} veh` : "unavailable"}</li>
            <li className="flex justify-between"><span className="text-muted">Value lost</span>{k.lost_value_eur != null ? formatEuro(k.lost_value_eur) : "unavailable"}</li>
          </ul>
          <p className="mt-2 text-[11px] text-muted">From the twin, refreshed every 2 s. The agent reads the same data itself.</p>
        </div>
      </aside>
    </div>
  );
}

function AgentMessage({ m }: { m: Extract<Msg, { role: "agent" }> }) {
  const a = AGENTS.find((x) => x.code === m.agent);
  return (
    <div className="flex gap-3">
      <AgentAvatar seed={a?.id ?? m.agent} size={28} color={a?.accent} />
      <div className={`min-w-0 flex-1 border-l-2 pl-4 ${m.error ? "border-red-500" : ""}`} style={m.error ? undefined : { borderColor: a?.accent }}>
        <p className="mb-1 font-mono text-[10.5px] text-muted">
          {m.agent}
          {m.ms ? ` · ${(m.ms / 1000).toFixed(0)} s` : ""}
          {m.mode ? ` · ${m.mode === "local" ? "embedded" : "gateway"}` : ""}
          {m.sources.length ? ` · ${m.sources.length} web source${m.sources.length > 1 ? "s" : ""}` : ""}
        </p>
        {m.text && <Markdown text={m.text} />}
        {m.error && <p className="text-[13.5px] text-red-700">{m.error}</p>}
        {m.searchError && <p className="mt-1 text-[12px] text-amber-700">Web search: {m.searchError}</p>}
        {m.sources.length > 0 && <Sources sources={m.sources} />}
      </div>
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
