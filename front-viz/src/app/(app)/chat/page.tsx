"use client";

import { useEffect, useRef, useState } from "react";
import Markdown from "@/components/Markdown";
import { AgentAvatar, PixelIcon } from "@/components/shell/Pixel";
import { Button, Card, Chip, PageHeader } from "@/components/ui";
import { useTwinData } from "@/lib/TwinProvider";
import { formatEuro } from "@/lib/status";

type Msg = { role: "user" | "agent"; text: string; agent?: string; ms?: number; error?: boolean };
type KeyStatus = { enabled: boolean; hint: string | null };

const MAX_HISTORY = 6; // the server keeps the same number of turns

const AGENTS = [
  { id: "of-chief", label: "Line chief", role: "Reads the twin, simulates, writes the report" },
  { id: "of-machines", label: "Machines", role: "Detailed equipment state (Antoine)" },
  { id: "of-market", label: "Market", role: "Material prices, stock, suppliers" },
  { id: "of-critic", label: "Critic", role: "Reviews a decision, looks for the flaw" },
];

const PROMPTS = [
  "Give me a line status: where are we losing OEE right now?",
  "If we start body-in-white maintenance now, how many vehicles do we lose? Compare with waiting for the break.",
  "Which station is the bottleneck and what would it take to sustain 66 veh/h?",
  "Write the current incident report for the team leader.",
];

const STEPS = ["Reading the twin and memory", "Analysing the variables", "Simulations", "Writing the report"];

export default function CopilotPage() {
  const { raw } = useTwinData();
  const [agent, setAgent] = useState("of-chief");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const session = useRef<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const [key, setKey] = useState<KeyStatus | null>(null);
  const [keyInput, setKeyInput] = useState("");
  const [keyMsg, setKeyMsg] = useState<string | null>(null);
  const [keyBusy, setKeyBusy] = useState(false);

  useEffect(() => {
    fetch("/api/copilot/key").then((r) => r.json()).then(setKey).catch(() => setKey(null));
  }, []);

  const saveKey = async () => {
    setKeyBusy(true);
    setKeyMsg(null);
    try {
      const res = await fetch("/api/copilot/key", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: keyInput.trim() }) });
      const json = await res.json();
      if (json.ok) {
        setKey({ enabled: true, hint: json.hint });
        setKeyInput("");
      } else setKeyMsg(json.error ?? "Could not save the key.");
    } catch {
      setKeyMsg("Could not save the key.");
    } finally {
      setKeyBusy(false);
    }
  };
  const clearKey = () => setKey((k) => (k ? { ...k, hint: null } : k));
  const forgetKey = async () => {
    await fetch("/api/copilot/key", { method: "DELETE" }).catch(() => null);
    clearKey();
  };

  useEffect(() => {
    // Braces matter: scrollIntoView may return a Promise, which React would call as a cleanup.
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, busy]);
  useEffect(() => {
    if (!busy) return;
    const id = setInterval(() => setStep((s) => Math.min(STEPS.length - 1, s + 1)), 9000);
    return () => clearInterval(id);
  }, [busy]);

  const ask = async (q: string) => {
    const question = q.trim();
    if (!question || busy) return;
    setInput("");
    session.current ??= crypto.randomUUID();
    // Only answered exchanges with the agent being asked; a failed question is dropped with its error.
    const history = msgs
      .flatMap((m, i) => (m.role === "user" && msgs[i + 1]?.role === "agent" && !msgs[i + 1].error && msgs[i + 1].agent === agent ? [m, msgs[i + 1]] : []))
      .slice(-MAX_HISTORY)
      .map((m) => ({ role: m.role, text: m.text }));
    setMsgs((m) => [...m, { role: "user", text: question }]);
    setStep(0);
    setBusy(true);
    try {
      const res = await fetch("/api/copilot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question, agent, session: session.current, history }) });
      const json = await res.json();
      if (json.needKey) clearKey();
      setMsgs((m) => [...m, json.ok ? { role: "agent", agent, text: json.text || "(empty answer)", ms: json.durationMs } : { role: "agent", agent, text: json.error ?? "Error.", error: true }]);
    } catch {
      setMsgs((m) => [...m, { role: "agent", agent, text: "Copilot unreachable.", error: true }]);
    } finally {
      setBusy(false);
    }
  };

  const k = raw?.kpis ?? {};
  const current = AGENTS.find((a) => a.id === agent)!;

  return (
    <div className="flex min-h-full flex-col pb-8">
      <PageHeader eyebrow="Intelligence · OpenClaw" title="Copilot">
        <Chip tone="acid">read-only · no action without approval</Chip>
      </PageHeader>

      <div className="grid flex-1 grid-cols-1 gap-4 px-8 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-h-[520px] flex-col border border-line bg-white">
          <div className="flex-1 overflow-y-auto px-6 py-5">
            {msgs.length === 0 && (
              <div className="mx-auto max-w-xl py-10 text-center">
                <div className="mx-auto w-fit"><AgentAvatar seed={agent} size={44} /></div>
                <p className="mt-4 text-[22px] font-light tracking-tight">Ask the line a question.</p>
                <p className="mt-2 text-[13.5px] text-muted">
                  The agent reads the twin and memory, runs simulations, then writes a quantified report. It changes nothing.
                </p>
                <div className="mt-6 grid gap-2 text-left">
                  {PROMPTS.map((p) => (
                    <button key={p} type="button" onClick={() => ask(p)} className="flex items-center gap-3 border border-line px-4 py-2.5 text-[13px] text-ink-soft hover:border-ink/40 hover:text-ink">
                      <PixelIcon name="play" size={10} className="text-acid" /> {p}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="flex flex-col gap-5">
              {msgs.map((m, i) =>
                m.role === "user" ? (
                  <div key={i} className="ml-auto max-w-[75%] border border-line bg-slate-100 px-4 py-2.5 text-[13.5px]">{m.text}</div>
                ) : (
                  <div key={i} className="flex gap-3">
                    <AgentAvatar seed={m.agent ?? "agent"} size={28} />
                    <div className={`min-w-0 flex-1 border-l-2 pl-4 ${m.error ? "border-red-500" : "border-acid"}`}>
                      <p className="mb-1 font-mono text-[10.5px] text-muted">{m.agent}{m.ms ? ` · ${(m.ms / 1000).toFixed(0)} s` : ""}</p>
                      {m.error ? <p className="text-[13.5px] text-red-700">{m.text}</p> : <Markdown text={m.text} />}
                    </div>
                  </div>
                ),
              )}
              {busy && (
                <div className="flex gap-3">
                  <AgentAvatar seed={agent} size={28} />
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
          <form onSubmit={(e) => { e.preventDefault(); ask(input); }} className="flex items-center gap-3 border-t border-line px-4 py-3">
            <span className="font-mono text-[12px] text-acid">&gt;</span>
            <input value={input} onChange={(e) => setInput(e.target.value)} disabled={busy} placeholder={`Ask the ${current.label.toLowerCase()}…`} className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-muted" />
            <button type="submit" disabled={busy || !input.trim()} className="bg-acid px-3.5 py-1.5 text-[13px] font-medium text-on-acid disabled:opacity-40">Send</button>
          </form>
        </div>

        <div className="flex flex-col gap-4">
          <Card title="Your API key">
            {key?.hint ? (
              <div className="flex items-center justify-between gap-2 font-mono text-[12px]">
                <Chip tone="ok">{key.hint}</Chip>
                <Button onClick={forgetKey}>Remove</Button>
              </div>
            ) : (
              <form onSubmit={(e) => { e.preventDefault(); saveKey(); }} className="flex flex-col gap-2">
                <input type="password" autoComplete="off" value={keyInput} onChange={(e) => setKeyInput(e.target.value)} placeholder="sk-ant-…" disabled={keyBusy || key?.enabled === false} className="border border-line bg-transparent px-2.5 py-1.5 font-mono text-[12px] outline-none focus:border-acid" />
                <button type="submit" disabled={keyBusy || !keyInput.trim()} className="bg-acid px-3 py-1.5 text-[12.5px] font-medium text-on-acid disabled:opacity-40">{keyBusy ? "Checking…" : "Save key"}</button>
              </form>
            )}
            {keyMsg && <p className="mt-2 text-[11.5px] text-red-700">{keyMsg}</p>}
            <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
              {key?.enabled === false
                ? "Personal keys are not enabled on this server."
                : "The agents run on your own Anthropic key, so usage is billed to you. The key is checked, then kept encrypted in an httpOnly cookie for 12 h. It is never stored on the server."}
            </p>
          </Card>
          <Card title="Agent">
            <div className="flex flex-col gap-1">
              {AGENTS.map((a) => (
                <button key={a.id} type="button" onClick={() => setAgent(a.id)} className={`flex items-start gap-3 px-2 py-2 text-left ${agent === a.id ? "bg-slate-100" : "hover:bg-slate-50"}`}>
                  <AgentAvatar seed={a.id} size={24} />
                  <span className="min-w-0">
                    <span className="block text-[13px]">{a.label} <span className="font-mono text-[10.5px] text-muted">{a.id}</span></span>
                    <span className="block text-[11.5px] text-muted">{a.role}</span>
                  </span>
                </button>
              ))}
            </div>
          </Card>
          <Card title="Context sent">
            <ul className="flex flex-col gap-1.5 font-mono text-[11.5px] text-ink-soft">
              <li className="flex justify-between"><span className="text-muted">OEE</span>{k.oee_pct != null ? `${k.oee_pct.toFixed(1)} %` : "–"}</li>
              <li className="flex justify-between"><span className="text-muted">Rate</span>{k.throughput_vph != null ? `${Math.round(k.throughput_vph)} veh/h` : "–"}</li>
              <li className="flex justify-between"><span className="text-muted">Gap to plan</span>{k.delta_veh != null ? `${Math.round(k.delta_veh)} veh` : "–"}</li>
              <li className="flex justify-between"><span className="text-muted">Value lost</span>{k.lost_value_eur != null ? formatEuro(k.lost_value_eur) : "–"}</li>
            </ul>
            <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
              The agent reads this data itself through the twin&apos;s MCP server (get_state, get_forecast, simulate tools).
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
