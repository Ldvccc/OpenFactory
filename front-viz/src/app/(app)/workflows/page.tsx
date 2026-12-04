"use client";

import { useEffect, useRef, useState } from "react";
import Markdown from "@/components/Markdown";
import { PixelIcon } from "@/components/shell/Pixel";
import { Button, Card, Chip, EmptyState, PageHeader } from "@/components/ui";
import { useTwinData } from "@/lib/TwinProvider";
import { BUILTIN, type LogLine, type RunResult, runWorkflow, sid, STEP_LABEL, type Step, type StepKind, type Workflow } from "@/lib/workflows";

const STORE_WF = "of.workflows.v1";
const STORE_RUNS = "of.runs.v1";
const AGENT_IDS = ["of-chief", "of-critic", "of-market", "of-machines", "of-coach"];

function load<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    return JSON.parse(localStorage.getItem(key) ?? "") as T;
  } catch {
    return fallback;
  }
}

export default function WorkflowsPage() {
  const twin = useTwinData();
  const stateRef = useRef({ mapped: twin.state, raw: twin.raw });
  useEffect(() => {
    stateRef.current = { mapped: twin.state, raw: twin.raw };
  }, [twin.state, twin.raw]);

  const [custom, setCustom] = useState<Workflow[]>([]);
  const [runs, setRuns] = useState<RunResult[]>([]);
  const [selected, setSelected] = useState<string>(BUILTIN[0].id);
  const [log, setLog] = useState<LogLine[]>([]);
  const [running, setRunning] = useState(false);
  const signal = useRef({ cancelled: false });

  // localStorage is read after hydration (server render has no storage).
  useEffect(() => {
    let alive = true;
    queueMicrotask(() => {
      if (!alive) return;
      setCustom(load<Workflow[]>(STORE_WF, []));
      setRuns(load<RunResult[]>(STORE_RUNS, []));
    });
    return () => {
      alive = false;
    };
  }, []);
  const saveCustom = (next: Workflow[]) => {
    setCustom(next);
    localStorage.setItem(STORE_WF, JSON.stringify(next));
  };

  const all = [...BUILTIN, ...custom];
  const wf = all.find((w) => w.id === selected) ?? BUILTIN[0];

  const start = async () => {
    setLog([]);
    setRunning(true);
    signal.current = { cancelled: false };
    const result = await runWorkflow(wf, {
      getState: () => stateRef.current,
      log: (l) => setLog((prev) => [...prev, { ...l, at: Date.now() }]),
      signal: signal.current,
    });
    const next = [result, ...runs].slice(0, 30);
    setRuns(next);
    localStorage.setItem(STORE_RUNS, JSON.stringify(next));
    setRunning(false);
  };

  const editable = !wf.builtin;
  const updateSteps = (steps: Step[]) => saveCustom(custom.map((w) => (w.id === wf.id ? { ...w, steps } : w)));
  const duplicate = () => {
    const copy: Workflow = { ...wf, id: sid(), name: `${wf.name} (copie)`, builtin: false, steps: wf.steps.map((s) => ({ ...s, id: sid() })) };
    saveCustom([...custom, copy]);
    setSelected(copy.id);
  };

  const passRate = runs.length ? Math.round((100 * runs.filter((r) => r.verdict === "pass").length) / runs.length) : null;
  const ttps = runs.map((r) => r.timeToProposalMin).filter((x): x is number => x != null);
  const avgTtp = ttps.length ? ttps.reduce((a, b) => a + b, 0) / ttps.length : null;

  return (
    <div className="pb-12">
      <PageHeader eyebrow="Intelligence · tests automatiques" title="Workflows">
        <Chip>{runs.length} exécution{runs.length > 1 ? "s" : ""}</Chip>
        {passRate != null && <Chip tone={passRate >= 80 ? "acid" : "warn"}>{passRate} % réussis</Chip>}
        {avgTtp != null && <Chip>réaction moyenne {avgTtp.toFixed(1)} min</Chip>}
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 px-8 xl:grid-cols-[280px_minmax(0,1fr)]">
        <Card title="Bibliothèque" bodyClassName="p-2">
          {all.map((w) => (
            <button key={w.id} type="button" onClick={() => !running && setSelected(w.id)} className={`block w-full px-3 py-2.5 text-left ${selected === w.id ? "bg-slate-100" : "hover:bg-slate-50"}`}>
              <span className="flex items-center gap-2 text-[13.5px]">
                <PixelIcon name="flow" size={11} className={selected === w.id ? "text-acid" : "text-muted"} />
                {w.name}
              </span>
              <span className="mt-0.5 block font-mono text-[10.5px] text-muted">{w.steps.length} étapes{w.builtin ? " · modèle" : " · perso"}</span>
            </button>
          ))}
        </Card>

        <div className="flex min-w-0 flex-col gap-4">
          <Card
            title={wf.name}
            action={
              <div className="flex gap-2">
                <Button onClick={duplicate} disabled={running}>{wf.builtin ? "Dupliquer pour modifier" : "Dupliquer"}</Button>
                {editable && <Button tone="danger" disabled={running} onClick={() => { saveCustom(custom.filter((w) => w.id !== wf.id)); setSelected(BUILTIN[0].id); }}>Supprimer</Button>}
                {running ? (
                  <Button tone="danger" onClick={() => (signal.current.cancelled = true)}>Arrêter</Button>
                ) : (
                  <Button tone="ink" onClick={start}><PixelIcon name="play" size={10} /> Lancer</Button>
                )}
              </div>
            }
          >
            <p className="mb-4 text-[13px] text-ink-soft">{wf.description}</p>
            <ol className="flex flex-col">
              {wf.steps.map((s, i) => (
                <StepRow key={s.id} step={s} index={i} last={i === wf.steps.length - 1} editable={editable && !running}
                  onChange={(next) => updateSteps(wf.steps.map((x) => (x.id === s.id ? next : x)))}
                  onRemove={() => updateSteps(wf.steps.filter((x) => x.id !== s.id))}
                  onMove={(d) => {
                    const arr = [...wf.steps];
                    const j = i + d;
                    if (j < 0 || j >= arr.length) return;
                    [arr[i], arr[j]] = [arr[j], arr[i]];
                    updateSteps(arr);
                  }}
                />
              ))}
            </ol>
            {editable && !running && (
              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-line pt-3">
                <span className="eyebrow mr-1 self-center !text-[10px]">Ajouter</span>
                {(Object.keys(STEP_LABEL) as StepKind[]).map((k) => (
                  <button key={k} type="button" onClick={() => updateSteps([...wf.steps, { id: sid(), kind: k, scenario: "wear", timeoutS: 240, threshold: 5, agent: "of-chief", prompt: "" }])}
                    className="border border-line px-2 py-1 font-mono text-[11px] text-ink-soft hover:border-ink/40 hover:text-ink">
                    + {STEP_LABEL[k]}
                  </button>
                ))}
              </div>
            )}
          </Card>

          <Card title="Exécution" action={running && <span className="dot-pulse flex gap-0.5"><span className="size-1.5 bg-acid" /><span className="size-1.5 bg-acid" /><span className="size-1.5 bg-acid" /></span>}>
            {log.length === 0 ? (
              <EmptyState>Lance un workflow : le journal et les comptes rendus des agents s&apos;afficheront ici.</EmptyState>
            ) : (
              <div className="flex flex-col gap-1 font-mono text-[12px]">
                {log.map((l, i) => (
                  <div key={i}>
                    <p className={l.level === "err" ? "text-red-700" : l.level === "warn" ? "text-amber-700" : l.level === "ok" ? "text-acid" : "text-ink-soft"}>
                      <span className="text-muted">{new Date(l.at).toLocaleTimeString("fr-FR")} </span>
                      {l.text}
                    </p>
                    {l.report && <div className="my-2 border-l-2 border-acid bg-slate-50 px-4 py-3 font-sans"><Markdown text={l.report} /></div>}
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="Historique des tests" bodyClassName="p-0">
            {runs.length === 0 ? (
              <div className="p-5"><EmptyState>Aucune exécution pour l&apos;instant.</EmptyState></div>
            ) : (
              <table className="w-full text-left text-[12.5px]">
                <thead>
                  <tr className="eyebrow border-b border-line !text-[10px]">
                    {["Quand", "Workflow", "Verdict", "Réaction", "Option", "Meilleure", "Risque", "Rapports", "Durée"].map((h) => <th key={h} className="px-4 py-2 font-normal">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {runs.map((r) => (
                    <tr key={r.id} className="border-b border-line/60 font-mono last:border-0">
                      <td className="px-4 py-2 text-muted">{new Date(r.startedAt).toLocaleTimeString("fr-FR")}</td>
                      <td className="px-4 py-2 font-sans">{r.workflow}</td>
                      <td className="px-4 py-2"><Chip tone={r.verdict === "pass" ? "acid" : r.verdict === "warn" ? "warn" : "bad"}>{r.verdict}</Chip></td>
                      <td className="px-4 py-2">{r.timeToProposalMin != null ? `${r.timeToProposalMin} min` : "–"}</td>
                      <td className="px-4 py-2">{r.chosen ?? "–"}</td>
                      <td className="px-4 py-2">{r.bestOption ?? "–"}</td>
                      <td className="px-4 py-2">{r.risk ?? "–"}</td>
                      <td className="px-4 py-2">{r.reports}</td>
                      <td className="px-4 py-2">{r.durationS} s</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

function StepRow({ step, index, last, editable, onChange, onRemove, onMove }: {
  step: Step; index: number; last: boolean; editable: boolean;
  onChange: (s: Step) => void; onRemove: () => void; onMove: (d: number) => void;
}) {
  const conditional = step.kind === "if_risk" || step.kind === "if_lost";
  const usesAgent = conditional || step.kind === "ask";
  const field = "border border-line bg-paper px-2 py-1 font-mono text-[11.5px] outline-none focus:border-ink/40";
  return (
    <li className="relative flex gap-4 pb-4 last:pb-0">
      {!last && <span className="absolute left-[11px] top-6 h-full w-px bg-line" />}
      <span className={`z-10 grid size-6 shrink-0 place-items-center border font-mono text-[10.5px] ${conditional ? "border-amber-500 text-amber-700" : "border-line bg-white text-muted"}`}>{conditional ? "?" : index + 1}</span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="text-[13.5px]">{STEP_LABEL[step.kind]}</p>
          {step.kind === "demo" && <Chip>{step.scenario}</Chip>}
          {usesAgent && <Chip tone="acid">{step.agent}</Chip>}
          {editable && (
            <span className="ml-auto flex gap-1 font-mono text-[11px] text-muted">
              <button type="button" onClick={() => onMove(-1)} className="px-1 hover:text-ink">↑</button>
              <button type="button" onClick={() => onMove(1)} className="px-1 hover:text-ink">↓</button>
              <button type="button" onClick={onRemove} className="px-1 hover:text-red-700">✕</button>
            </span>
          )}
        </div>
        {editable ? (
          <div className="mt-2 flex flex-wrap gap-2">
            {step.kind === "demo" && (
              <select className={field} value={step.scenario} onChange={(e) => onChange({ ...step, scenario: e.target.value as Step["scenario"] })}>
                <option value="wear">usure ferrage</option>
                <option value="overload">surcadence +10 %</option>
              </select>
            )}
            {step.kind === "wait_decision" && (
              <label className="flex items-center gap-2 text-[12px] text-muted">délai <input type="number" className={`${field} w-20`} value={step.timeoutS} onChange={(e) => onChange({ ...step, timeoutS: Number(e.target.value) })} /> s</label>
            )}
            {step.kind === "if_lost" && (
              <label className="flex items-center gap-2 text-[12px] text-muted">seuil <input type="number" className={`${field} w-20`} value={step.threshold} onChange={(e) => onChange({ ...step, threshold: Number(e.target.value) })} /> véh</label>
            )}
            {usesAgent && (
              <>
                <select className={field} value={step.agent} onChange={(e) => onChange({ ...step, agent: e.target.value })}>
                  {AGENT_IDS.map((a) => <option key={a}>{a}</option>)}
                </select>
                <input className={`${field} min-w-[280px] flex-1`} value={step.prompt} placeholder="Question ({incident}, {chosen}, {ttp}, {lost})" onChange={(e) => onChange({ ...step, prompt: e.target.value })} />
              </>
            )}
          </div>
        ) : (
          step.prompt && <p className="mt-1 text-[12px] text-muted">« {step.prompt} »</p>
        )}
      </div>
    </li>
  );
}
