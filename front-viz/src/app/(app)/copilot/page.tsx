"use client";

import { useEffect, useRef, useState } from "react";
import Markdown from "@/components/Markdown";
import { AgentAvatar, PixelIcon } from "@/components/shell/Pixel";
import { Card, Chip, PageHeader } from "@/components/ui";
import { useTwinData } from "@/lib/TwinProvider";
import { formatEuro } from "@/lib/status";

type Msg = { role: "user" | "agent"; text: string; agent?: string; ms?: number; error?: boolean };

const AGENTS = [
  { id: "of-chief", label: "Chef de ligne", role: "Lit le jumeau, simule, rédige le compte rendu" },
  { id: "of-machines", label: "Machines", role: "État détaillé des équipements (Antoine)" },
  { id: "of-market", label: "Marché", role: "Prix matières, stock, fournisseurs" },
  { id: "of-critic", label: "Critique", role: "Relit une décision, cherche la faille" },
];

const PROMPTS = [
  "Fais le point sur la ligne : où perd-on du TRS en ce moment ?",
  "Si on lance une maintenance du ferrage maintenant, combien de véhicules perd-on ? Compare avec attendre la pause.",
  "Quel poste est le goulot d'étranglement et que faudrait-il pour tenir 66 véh/h ?",
  "Génère le compte rendu de l'incident en cours pour le chef d'équipe.",
];

const STEPS = ["Lecture du jumeau et de la mémoire", "Analyse des variables", "Simulations", "Rédaction du compte rendu"];

export default function CopilotPage() {
  const { raw } = useTwinData();
  const [agent, setAgent] = useState("of-chief");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const session = useRef<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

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
    setMsgs((m) => [...m, { role: "user", text: question }]);
    setStep(0);
    setBusy(true);
    try {
      const res = await fetch("/api/copilot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question, agent, session: session.current }) });
      const json = await res.json();
      setMsgs((m) => [...m, json.ok ? { role: "agent", agent, text: json.text || "(réponse vide)", ms: json.durationMs } : { role: "agent", agent, text: json.error ?? "Erreur.", error: true }]);
    } catch {
      setMsgs((m) => [...m, { role: "agent", agent, text: "Copilote injoignable.", error: true }]);
    } finally {
      setBusy(false);
    }
  };

  const k = raw?.kpis ?? {};
  const current = AGENTS.find((a) => a.id === agent)!;

  return (
    <div className="flex min-h-full flex-col pb-8">
      <PageHeader eyebrow="Intelligence · OpenClaw" title="Copilote">
        <Chip tone="acid">lecture seule · aucune action sans validation</Chip>
      </PageHeader>

      <div className="grid flex-1 grid-cols-1 gap-4 px-8 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-h-[520px] flex-col border border-line bg-white">
          <div className="flex-1 overflow-y-auto px-6 py-5">
            {msgs.length === 0 && (
              <div className="mx-auto max-w-xl py-10 text-center">
                <div className="mx-auto w-fit"><AgentAvatar seed={agent} size={44} /></div>
                <p className="mt-4 text-[22px] font-light tracking-tight">Pose une question à la ligne.</p>
                <p className="mt-2 text-[13.5px] text-muted">
                  L&apos;agent lit le jumeau et la mémoire, lance des simulations, puis rédige un compte rendu chiffré. Il ne modifie rien.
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
            <input value={input} onChange={(e) => setInput(e.target.value)} disabled={busy} placeholder={`Demander à ${current.label.toLowerCase()}…`} className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-muted" />
            <button type="submit" disabled={busy || !input.trim()} className="bg-acid px-3.5 py-1.5 text-[13px] font-medium text-on-acid disabled:opacity-40">Envoyer</button>
          </form>
        </div>

        <div className="flex flex-col gap-4">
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
          <Card title="Contexte transmis">
            <ul className="flex flex-col gap-1.5 font-mono text-[11.5px] text-ink-soft">
              <li className="flex justify-between"><span className="text-muted">TRS</span>{k.oee_pct != null ? `${k.oee_pct.toFixed(1)} %` : "–"}</li>
              <li className="flex justify-between"><span className="text-muted">Cadence</span>{k.throughput_vph != null ? `${Math.round(k.throughput_vph)} véh/h` : "–"}</li>
              <li className="flex justify-between"><span className="text-muted">Écart plan</span>{k.delta_veh != null ? `${Math.round(k.delta_veh)} véh` : "–"}</li>
              <li className="flex justify-between"><span className="text-muted">Valeur perdue</span>{k.lost_value_eur != null ? formatEuro(k.lost_value_eur) : "–"}</li>
            </ul>
            <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
              L&apos;agent lit lui-même ces données via le serveur MCP du jumeau (outils get_state, get_forecast, simulate).
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
