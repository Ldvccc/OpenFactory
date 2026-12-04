"use client";

// Vue « Backend » : pilotage du jumeau en version simple. Horloge, pannes, état des postes et
// variables regroupées par bloc métier (un bloc par équipement, avec sa vignette 3D), alertes et
// décision. Une valeur et un état par ligne ; la courbe s'affiche au survol de l'icône. Même API.

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { storedHumanToken, storeHumanToken, twinApi } from "@/lib/twinClient";
import { EquipmentCard, RealDataBadge } from "@/components/EquipmentCard";
import { IconChart } from "@/components/icons";
import TimeSeriesChart from "@/components/TimeSeriesChart";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Raw = any;

const noSubscribe = () => () => {};
const fmt = (v: unknown, d = 2) =>
  typeof v === "number" ? v.toLocaleString("fr-FR", { maximumFractionDigits: d }) : v == null ? "—" : String(v);

/** État d'une variable ou d'un poste : pastille, couleur du texte, libellé français. */
const STATE: Record<string, { dot: string; text: string; label: string }> = {
  normal: { dot: "bg-emerald-500", text: "text-slate-900", label: "normal" },
  warning: { dot: "bg-amber-500", text: "text-amber-700 font-semibold", label: "alerte" },
  critical: { dot: "bg-red-600", text: "text-red-600 font-semibold", label: "critique" },
  stopped: { dot: "bg-slate-500", text: "text-slate-600 font-semibold", label: "arrêté" },
  unknown: { dot: "bg-slate-300", text: "text-slate-400", label: "inconnu" },
  info: { dot: "bg-blue-500", text: "text-blue-700", label: "info" },
};
const RISK_CLASS: Record<string, string> = {
  low: "text-emerald-700",
  medium: "text-amber-700 font-semibold",
  high: "text-red-600 font-semibold",
  failure: "text-red-600 font-semibold",
};
const ANDON_DOT: Record<string, string> = { green: "bg-emerald-500", orange: "bg-amber-500", red: "bg-red-600", blue: "bg-blue-500" };
const FLOW_LABEL: Record<string, string> = {
  running: "en production",
  starved: "en attente de pièces",
  blocked: "saturé (aval plein)",
  break: "pause équipe",
  down: "arrêté",
};
const abnormal = (v: Raw) => v && (v.status === "warning" || v.status === "critical");

function Btn({ children, onClick, tone = "default", disabled }: { children: React.ReactNode; onClick: () => void; tone?: "default" | "primary" | "danger"; disabled?: boolean }) {
  const cls =
    tone === "primary"
      ? "bg-slate-900 text-white hover:bg-slate-700"
      : tone === "danger"
        ? "border border-red-300 bg-white text-red-700 hover:bg-red-50"
        : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50";
  return (
    <button type="button" disabled={disabled} onClick={onClick} className={`rounded-md px-2.5 py-1 text-xs font-medium disabled:opacity-50 ${cls}`}>
      {children}
    </button>
  );
}

function Card({ title, children, extra }: { title: string; children: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-3">
      <header className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        {extra}
      </header>
      {children}
    </section>
  );
}

export default function BackendPage() {
  const [state, setState] = useState<Raw | null>(null);
  const [error, setError] = useState<string>("");
  // Jeton mémorisé pour la session (lu côté navigateur), remplacé dès qu'on en saisit un.
  const storedToken = useSyncExternalStore(noSubscribe, storedHumanToken, () => "");
  const [typedToken, setToken] = useState<string | null>(null);
  const token = typedToken ?? storedToken;
  const [speed, setSpeed] = useState(60);
  const [x, setX] = useState(10);
  const [station, setStation] = useState("weld");
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [sensor, setSensor] = useState("");
  const [sim, setSim] = useState<Raw | null>(null);
  const [faultStation, setFaultStation] = useState("weld");
  const [faultMachine, setFaultMachine] = useState("");
  const [faultDuration, setFaultDuration] = useState("");
  const [faultMode, setFaultMode] = useState("");
  const [busy, setBusy] = useState("");
  const [reason, setReason] = useState("");

  const refresh = useCallback(async () => {
    try {
      const data = await twinApi<{ state: Raw }>("/state?view=all");
      setState(data.state);
      setError("");
    } catch (e) {
      setError(`Jumeau injoignable : ${e instanceof Error ? e.message : e}`);
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const id = setInterval(refresh, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [refresh]);

  const act = useCallback(
    async (label: string, path: string, body: unknown = {}) => {
      setBusy(label);
      setError("");
      try {
        const out = await twinApi(path, body, token || undefined);
        await refresh();
        return out;
      } catch (e) {
        setError(`${label} : ${e instanceof Error ? e.message : e}`);
        return null;
      } finally {
        setBusy("");
      }
    },
    [token, refresh],
  );

  const simulate = async () => {
    setSim({ loading: true });
    const out = (await act("Simulation", "/simulate", {})) as Raw;
    setSim(out?.simulation ?? null);
  };

  if (!state) {
    return (
      <div className="flex min-h-full flex-col bg-canvas">
        <Header state={null} />
        <p className="p-6 text-sm text-slate-500">{error || "Connexion au jumeau…"}</p>
      </div>
    );
  }

  const c = state.clock;
  const k = state.kpis;
  const vars: Record<string, Raw> = Object.fromEntries(state.variables.map((v: Raw) => [v.id, v]));
  const st = state.stations.find((s: Raw) => s.id === station) ?? state.stations[0];
  const sensors = state.variables.filter(
    (v: Raw) => v.type === "tor" && !v.signal && v.station === st.id && !["running", "fault"].includes(v.id.split(".")[1]),
  );
  const pending = state.pending_action;
  const activeFaults = (state.faults ?? []).filter((f: Raw) => f.status === "active");
  const dsById: Record<string, Raw> = Object.fromEntries((state.datasets ?? []).map((d: Raw) => [d.id, d]));
  const faultMachineDef = (state.stations.find((s: Raw) => s.id === faultStation)?.machines ?? []).find((m: Raw) => m.id === faultMachine);
  const faultModes: Record<string, string> = faultMachineDef?.fault?.modes ?? {};
  const faultDs = faultMachineDef?.fault?.dataset ? dsById[faultMachineDef.fault.dataset] : null;
  const faultSeq = faultDs?.sequences?.[faultMode || Object.keys(faultModes)[0]];
  const issuesBy = (s: Raw) => s.machines.reduce((n: number, m: Raw) => n + m.variables.filter((id: string) => abnormal(vars[id])).length, 0);
  const stState = STATE[st.status] ?? STATE.unknown;
  const names: Record<string, string> = Object.fromEntries(state.stations.map((s: Raw) => [s.id, s.name]));

  return (
    <div className="flex min-h-full flex-col bg-canvas text-slate-900">
      <Header state={state} />

      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-4 py-2 text-xs">
        <Btn tone="primary" onClick={() => act("Horloge", "/clock", { mode: c.paused ? "resume" : "pause" })}>
          {c.paused ? "▶ Reprendre" : "⏸ Pause"}
        </Btn>
        <span className="text-slate-500">Vitesse ×</span>
        <input type="number" min={1} max={600} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="w-16 rounded-md border border-slate-300 px-2 py-1" />
        <Btn onClick={() => act("Vitesse", "/clock", { speed })}>Appliquer</Btn>
        <Btn tone="danger" onClick={() => confirm("Réinitialiser l'usine ?") && act("Reset", "/reset", {})}>
          Usine neuve
        </Btn>
        <span className="ml-auto flex items-center gap-2">
          {busy && <span className="text-slate-400">{busy}…</span>}
          <input
            type="password"
            value={token}
            onChange={(e) => {
              setToken(e.target.value);
              storeHumanToken(e.target.value);
            }}
            placeholder="Jeton humain"
            aria-label="Jeton humain"
            autoComplete="off"
            className="w-36 rounded-md border border-slate-300 px-2 py-1"
          />
        </span>
      </div>
      {error && <p className="bg-red-50 px-4 py-1.5 text-xs text-red-700">{error}</p>}

      {/* KPI du poste en cours */}
      <div className="grid grid-cols-2 gap-2 px-4 pt-3 sm:grid-cols-4">
        <Kpi label="Véhicules produits" value={`${fmt(k.vehicles_produced, 0)} / ${fmt(k.reference_veh, 0)}`} />
        <Kpi label="Écart à la référence" value={`${fmt(k.delta_veh, 1)} véh`} tone={k.delta_veh < -0.5 ? "bad" : undefined} />
        <Kpi label="Coût cumulé" value={`${fmt(k.cumulated_cost_eur, 0)} €`} />
        <Kpi label="TRS" value={`${fmt(k.oee_pct, 1)} %`} />
      </div>

      <main className="grid flex-1 grid-cols-1 gap-3 p-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-3">
          {/* ------------------------------------------------------------ postes et variables */}
          <Card
            title="Postes et variables"
            extra={
              <label className="flex items-center gap-1.5 text-xs text-slate-600">
                <input type="checkbox" checked={onlyIssues} onChange={(e) => setOnlyIssues(e.target.checked)} />
                Anomalies seulement
              </label>
            }
          >
            <div className="mb-3 flex flex-wrap gap-1.5">
              {state.stations.map((s: Raw) => {
                const n = issuesBy(s);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setStation(s.id);
                      setSensor("");
                    }}
                    className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs ${
                      s.id === st.id ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-400"
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${ANDON_DOT[s.andon] ?? "bg-slate-400"}`} />
                    {s.name}
                    {n > 0 && <span className="rounded-full bg-amber-500 px-1.5 text-[10px] font-semibold text-white">{n}</span>}
                  </button>
                );
              })}
            </div>

            <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <span className="flex items-center gap-1.5">
                <span className={`h-2 w-2 rounded-full ${stState.dot}`} />
                <b className={stState.text}>{stState.label}</b>
                {st.reason ? <span>({st.reason})</span> : null}
              </span>
              <span>{FLOW_LABEL[st.flow_state] ?? st.flow_state}</span>
              <span>
                Débit <b className="text-slate-900">{fmt(st.throughput_vph, 1)}</b> véh/h
                {st.capacity_limit_vph ? ` (limité à ${st.capacity_limit_vph})` : ""}
              </span>
              <span>
                Charge <b className="text-slate-900">{fmt(st.load_pct, 0)} %</b>
              </span>
              <span>
                Santé <b className="text-slate-900">{fmt(st.health_pct, 0)} %</b>
              </span>
              {st.interlock && <span className="font-semibold text-red-600">Verrouillage : {st.interlock.labels.join(", ")}</span>}
            </div>

            <div className="grid grid-cols-1 items-start gap-2 lg:grid-cols-2">
              {st.machines.map((m: Raw) => (
                <MachineBlock key={m.id} stationId={st.id} m={m} vars={vars} dsById={dsById} onlyIssues={onlyIssues} />
              ))}
            </div>

            <details className="mt-3 text-xs">
              <summary className="cursor-pointer text-slate-500">Forcer un capteur terrain (test, jeton humain)</summary>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <select value={sensor} onChange={(e) => setSensor(e.target.value)} className="rounded-md border border-slate-300 px-2 py-1">
                  <option value="">choisir un capteur…</option>
                  {sensors.map((v: Raw) => (
                    <option key={v.id} value={v.id}>
                      {v.machine_label} · {v.label}
                    </option>
                  ))}
                </select>
                <Btn disabled={!sensor} onClick={() => act("Capteur", `/sensors/${sensor}`, { value: false })}>
                  forcer à 0
                </Btn>
                <Btn disabled={!sensor} onClick={() => act("Capteur", `/sensors/${sensor}`, { value: true })}>
                  forcer à 1
                </Btn>
              </div>
            </details>
          </Card>

          {/* ------------------------------------------------------------ pannes */}
          <Card title="Injecter une panne">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select value={faultStation} onChange={(e) => { setFaultStation(e.target.value); setFaultMachine(""); }} className="rounded-md border border-slate-300 px-2 py-1">
                {state.stations.map((s: Raw) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <select value={faultMachine} onChange={(e) => { setFaultMachine(e.target.value); setFaultMode(""); }} className="rounded-md border border-slate-300 px-2 py-1">
                <option value="">Poste entier</option>
                {(state.stations.find((s: Raw) => s.id === faultStation)?.machines ?? [])
                  .filter((m: Raw) => m.id !== "plc")
                  .map((m: Raw) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                      {m.fault?.effect === "data" ? " (données réelles)" : m.fault?.effect === "degraded" ? " (redondant)" : ""}
                    </option>
                  ))}
              </select>
              {Object.keys(faultModes).length > 0 && (
                <select value={faultMode} onChange={(e) => setFaultMode(e.target.value)} className="rounded-md border border-emerald-400 bg-emerald-50 px-2 py-1">
                  {Object.entries(faultModes).map(([id, label]) => (
                    <option key={id} value={id}>{label}</option>
                  ))}
                </select>
              )}
              <select value={faultDuration} onChange={(e) => setFaultDuration(e.target.value)} className="rounded-md border border-slate-300 px-2 py-1">
                <option value="">jusqu&apos;à réparation</option>
                {[15, 30, 60, 90].map((d) => (
                  <option key={d} value={d}>{d} min</option>
                ))}
              </select>
              <Btn tone="danger" onClick={() => act("Panne", "/faults", { station: faultStation, machine: faultMachine || null, duration_min: faultDuration ? Number(faultDuration) : null, mode: (faultMode || Object.keys(faultModes)[0]) ?? null })}>
                Injecter
              </Btn>
            </div>
            {faultSeq && (
              <p className="mt-1.5 rounded-md bg-emerald-50 px-2 py-1 text-[11px] text-emerald-900">
                Dégradation réelle enregistrée ({faultDs.short}) : {faultSeq.cycles} cycles réels, puis casse.
                {faultSeq.signature ? <> Signature : <b>{faultSeq.signature}</b>.</> : null}
              </p>
            )}
            {activeFaults.length > 0 && (
              <ul className="mt-2 space-y-1 text-xs">
                {activeFaults.map((f: Raw) => (
                  <li key={f.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-red-50 px-2 py-1 text-red-800">
                    <b>{f.station_name}</b> · {f.machine_label} ·{" "}
                    {f.effect === "degraded" ? `cadence ${f.capacity_pct} %` : f.effect === "data" ? f.mode_label : "poste arrêté"} · depuis t = {f.started_at_min}
                    {f.until_min != null ? `, fin t = ${f.until_min}` : ""}
                    <Btn onClick={() => act("Réparation", `/faults/${f.id}/repair`, {})}>Réparer</Btn>
                  </li>
                ))}
              </ul>
            )}
            {(state.impacts ?? []).length > 0 && (
              <ul className="mt-2 space-y-0.5 text-[11px]">
                {state.impacts.map((i: Raw) => (
                  <li key={`${i.cause_station}-${i.station}`} className={i.already ? "font-semibold text-amber-800" : "text-slate-600"}>
                    {i.already ? "● " : "○ "}
                    {i.text}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* ------------------------------------------------------------ tampons */}
          <Card title="Stocks entre postes">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {state.buffers.map((b: Raw) => (
                <div key={b.id} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs">
                  <div className="truncate text-slate-500" title={`${b.from} → ${b.to}`}>
                    {names[b.from] ?? b.from} → {names[b.to] ?? b.to}
                  </div>
                  <div className="font-semibold tabular-nums">
                    {fmt(b.level_veh, 0)} / {b.max_veh}
                  </div>
                  <div className="mt-1 h-1.5 rounded bg-slate-200">
                    <div className="h-1.5 rounded bg-slate-700" style={{ width: `${Math.min(100, (100 * b.level_veh) / b.max_veh)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <aside className="flex min-w-0 flex-col gap-3">
          {/* ------------------------------------------------------------ décision */}
          <Card title="Action en attente">
            {pending ? (
              <div className="space-y-2 text-xs">
                <p className="font-medium">{pending.label}</p>
                <p className="text-slate-600">
                  Écart {fmt(pending.simulation.delta_veh, 1)} véh · coût {fmt(pending.simulation.total_cost_eur, 0)} € · risque{" "}
                  <b className={RISK_CLASS[pending.simulation.risk]}>{pending.simulation.risk_label ?? pending.simulation.risk}</b>
                </p>
                {pending.rationale && <p className="italic text-slate-500">{pending.rationale}</p>}
                <div className="flex flex-wrap gap-2">
                  <Btn tone="primary" onClick={() => act("Validation", `/actions/${pending.id}/approve`, {})}>
                    Valider
                  </Btn>
                  <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="motif du refus" className="min-w-0 flex-1 rounded-md border border-slate-300 px-2 py-1" />
                  <Btn tone="danger" onClick={() => act("Refus", `/actions/${pending.id}/reject`, { reason })}>
                    Refuser
                  </Btn>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">Aucune.</p>
            )}
          </Card>

          {/* ------------------------------------------------------------ alertes */}
          <Card title="Alertes">
            {state.alarms.length === 0 && (state.forecasts ?? []).length === 0 ? (
              <p className="text-xs text-emerald-700">Rien à signaler.</p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {state.alarms.map((a: Raw) => {
                  const s = STATE[a.severity] ?? STATE.info;
                  return (
                    <li key={a.id} className="flex gap-2">
                      <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${s.dot}`} />
                      <span>
                        <b className={s.text}>{a.title}</b>
                        <span className="text-slate-500"> · depuis t = {a.raised_at_min}</span>
                        {a.escalated && <span className="text-amber-700"> · escaladée</span>}
                      </span>
                    </li>
                  );
                })}
                {(state.forecasts ?? []).map((f: Raw) => {
                  const v = vars[f.variable];
                  return (
                    <li key={`${f.variable}-${f.level}`} className="flex gap-2 text-slate-600">
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full border border-amber-500" />
                      <span>
                        Prévision : {v ? `${v.machine_label} · ${v.label}` : f.variable} atteindra le seuil {f.level === "breakdown" ? "de casse" : f.level === "critical" ? "critique" : "d'alerte"} dans
                        ~{fmt(f.eta_min, 0)} min
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card title="Comparer des options" extra={<Btn onClick={simulate}>Simuler</Btn>}>
            {!sim ? (
              <p className="text-xs text-slate-500">Le moteur compare les options A/B/C sur une copie de l&apos;usine.</p>
            ) : sim.loading ? (
              <p className="text-xs text-slate-500">Simulation en cours…</p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {sim.options.map((o: Raw) => (
                  <li key={o.id} className="flex items-start justify-between gap-2 border-t border-slate-100 pt-1.5">
                    <span>
                      <b>{o.id}</b> {o.label}
                      <span className="block text-[11px] text-slate-500">
                        écart {fmt(o.delta_veh, 1)} véh · {fmt(o.total_cost_eur, 0)} € · <span className={RISK_CLASS[o.risk]}>risque {o.risk_label}</span>
                      </span>
                    </span>
                    <Btn onClick={() => act("Proposition", "/actions", { option: o.id, rationale: "Proposé depuis la vue backend" })}>Proposer</Btn>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Derniers événements">
            <ul className="space-y-1 text-[11px]">
              {[...state.events]
                .filter((e: Raw) => e.type !== "digest") // points de veille : destinés à l'agent
                .reverse()
                .slice(0, 12)
                .map((e: Raw) => (
                  <li key={e.seq} className={e.notify ? "text-slate-800" : "text-slate-500"}>
                    <span className="tabular-nums text-slate-400">t = {e.min}</span> · {e.text}
                  </li>
                ))}
            </ul>
          </Card>

          <details className="rounded-xl border border-slate-200 bg-white p-3 text-xs">
            <summary className="cursor-pointer text-sm font-semibold text-slate-900">Plus d&apos;options</summary>
            <div className="mt-2 space-y-3">
              <div>
                <p className="mb-1 font-medium text-slate-700">Scénarios de démonstration</p>
                <div className="flex flex-wrap items-center gap-2">
                  <Btn onClick={() => act("Démo", "/demo", { scenario: "wear", speed })}>Usure refroidissement</Btn>
                  <span className="text-slate-500">Surcadence +</span>
                  <input type="number" min={0} max={20} value={x} onChange={(e) => setX(Number(e.target.value))} className="w-14 rounded-md border border-slate-300 px-2 py-1" />
                  <span className="text-slate-500">%</span>
                  <Btn onClick={() => act("Démo", "/demo", { scenario: "overload", x, speed })}>Lancer</Btn>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">Chaque démo repart d&apos;une usine neuve.</p>
              </div>
              {(state.datasets ?? []).map((d: Raw) => (
                <div key={d.id}>
                  <p className="mb-0.5 font-medium text-slate-700">Données réelles rejouées</p>
                  <p className="text-slate-600">
                    {d.label} · {d.available ? <span className="text-emerald-700">installé</span> : <span className="text-red-600">non installé</span>} · séquence{" "}
                    <b>{d.sequences[d.current_sequence]?.label ?? d.current_sequence}</b>
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {d.citation} ·{" "}
                    <a href={d.url} target="_blank" rel="noreferrer" className="underline">
                      source
                    </a>
                  </p>
                </div>
              ))}
            </div>
          </details>
        </aside>
      </main>
    </div>
  );
}

/** Un bloc métier = un équipement : ses mesures, puis ses états (contacts, sécurités). */
function MachineBlock({ stationId, m, vars, dsById, onlyIssues }: { stationId: string; m: Raw; vars: Record<string, Raw>; dsById: Record<string, Raw>; onlyIssues: boolean }) {
  // Les impulsions de cycle (signal) changent à chaque minute : bruit pour l'utilisateur, masquées.
  const all = m.variables.map((id: string) => vars[id]).filter((v: Raw) => v && !v.signal);
  const shown = onlyIssues ? all.filter(abnormal) : all;
  const measures = shown.filter((v: Raw) => v.type !== "tor");
  const states = shown.filter((v: Raw) => v.type === "tor");
  const issues = all.filter(abnormal).length;
  const isPlc = m.id === "plc";
  // Vignette générée depuis le synoptique 3D (scripts/machine_thumbs.py).
  const thumb = isPlc ? "/machines/plc.png" : `/machines/${stationId}-${m.id}.png`;
  if (onlyIssues && issues === 0) return null;

  const body = (
    <>
      {measures.length > 0 && (
        <ul className="divide-y divide-slate-100">
          {measures.map((v: Raw) => {
            const s = STATE[v.status] ?? STATE.unknown;
            const value = v.type === "enum" ? (v.values?.[v.value] ?? v.value) : fmt(v.value);
            const limits = v.direction ? `Seuils ${v.direction === "above" ? "max" : "min"} : alerte ${fmt(v.warn)}, critique ${fmt(v.crit)}` : "";
            return (
              <li key={v.id} className="flex items-center justify-between gap-2 py-1 text-xs">
                <span className="flex min-w-0 flex-1 items-center gap-1.5 text-slate-700" title={`${v.tag} · ${v.id}${limits ? ` · ${limits}` : ""}`}>
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${s.dot}`} />
                  <span className="truncate">{v.label}</span>
                  {v.dataset && dsById[v.dataset]?.available && <RealDataBadge dataset={dsById[v.dataset]} small />}
                </span>
                <span className={`shrink-0 tabular-nums ${s.text}`}>
                  {value}
                  {v.type === "analog" && v.unit && v.unit !== "-" && <span className="ml-1 font-normal text-slate-400">{v.unit}</span>}
                </span>
                {v.type === "analog" ? <TrendHover v={v} /> : <span className="w-5 shrink-0" />}
              </li>
            );
          })}
        </ul>
      )}
      {states.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {states.map((v: Raw) => {
            const ok = v.status !== "warning" && v.status !== "critical";
            return (
              <span
                key={v.id}
                title={`${v.tag} · ${v.id}${v.safety ? " · sécurité (lecture seule)" : ""}`}
                className={`rounded-full px-2 py-0.5 text-[11px] ${ok ? "bg-slate-100 text-slate-600" : "bg-red-100 font-semibold text-red-700"}`}
              >
                {v.label} : <b>{v.value ? "oui" : "non"}</b>
                {v.safety && " 🛡"}
              </span>
            );
          })}
        </div>
      )}
    </>
  );

  return (
    <div className={`rounded-lg border p-2.5 ${issues ? "border-amber-300 bg-amber-50/40" : "border-slate-200 bg-white"}`}>
      {isPlc && issues === 0 ? (
        <details>
          <summary className="flex cursor-pointer items-center justify-between gap-2 text-xs font-semibold text-slate-800">
            <span className="flex items-center gap-2">
              <Thumb src={thumb} />
              {m.label}
            </span>
            <span className={issues ? "text-amber-700" : "font-normal text-slate-400"}>{issues ? `${issues} anomalie${issues > 1 ? "s" : ""}` : "tout est normal"}</span>
          </summary>
          <div className="mt-1.5">{body}</div>
        </details>
      ) : (
        <>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-xs font-semibold text-slate-800">
              <Thumb src={thumb} />
              {m.label}
            </h3>
            {issues > 0 && <span className="text-[11px] font-semibold text-amber-700">{issues} anomalie{issues > 1 ? "s" : ""}</span>}
          </div>
          {body}
          {m.equipment && (
            <details className="mt-1.5">
              <summary className="cursor-pointer text-[11px] text-slate-500">Fiche équipement</summary>
              <div className="mt-1">
                <EquipmentCard equipment={m.equipment} dataset={m.equipment?.data ? dsById[m.equipment.data] : null} />
              </div>
            </details>
          )}
        </>
      )}
    </div>
  );
}

/** Vignette de l'équipement, même modèle 3D que le synoptique ; masquée si l'image manque. */
function Thumb({ src }: { src: string }) {
  const [ok, setOk] = useState(true);
  if (!ok) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- petite image statique, pas besoin de next/image
    <img src={src} alt="" width={64} height={48} onError={() => setOk(false)} className="h-12 w-16 shrink-0 rounded-md border border-slate-200 bg-slate-50 object-contain" />
  );
}

/** Icône courbe : au survol, historique de la variable (60 dernières minutes, seuils en pointillés). */
function TrendHover({ v }: { v: Raw }) {
  const [open, setOpen] = useState(false);
  const [points, setPoints] = useState<{ x: number; y: number }[] | null>(null);
  useEffect(() => {
    if (!open) return;
    let alive = true;
    const load = () =>
      twinApi<{ history: { min: number; value: number }[] }>(`/history/${encodeURIComponent(v.id)}?last=60`)
        .then((r) => alive && setPoints(r.history.filter((h) => typeof h.value === "number").map((h) => ({ x: h.min, y: h.value }))))
        .catch(() => alive && setPoints([]));
    load();
    const id = setInterval(load, 2000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [open, v.id]);
  const s = STATE[v.status] ?? STATE.unknown;
  return (
    <span className="relative shrink-0" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        aria-label={`Courbe : ${v.label}`}
        className={`flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 ${open ? "bg-slate-100 text-slate-700" : ""}`}
      >
        <IconChart className="h-3.5 w-3.5" />
      </button>
      {open && (
        <div className="absolute right-full top-1/2 z-50 mr-2 w-80 -translate-y-1/2 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
          <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
            <b className="truncate text-slate-800">{v.label}</b>
            <span className={`shrink-0 tabular-nums ${s.text}`}>
              {fmt(v.value)} {v.unit !== "-" ? v.unit : ""}
            </span>
          </div>
          {points == null ? (
            <p className="py-6 text-center text-[11px] text-slate-400">Chargement…</p>
          ) : (
            <TimeSeriesChart
              series={[{ label: v.label, color: v.status === "critical" ? "#dc2626" : v.status === "warning" ? "#d97706" : "#334155", points }]}
              unit={v.unit !== "-" ? v.unit : null}
              warn={v.warn ?? null}
              crit={v.crit ?? null}
              height={110}
            />
          )}
          <p className="mt-1 text-[10px] text-slate-400">
            60 dernières minutes simulées
            {v.direction ? ` · seuils ${v.direction === "above" ? "hauts" : "bas"} : alerte ${fmt(v.warn)}, critique ${fmt(v.crit)}` : ""}
          </p>
        </div>
      )}
    </span>
  );
}

function Kpi({ label, value, tone }: { label: string; value: string; tone?: "bad" }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
      <div className="text-[10px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`text-base font-semibold tabular-nums ${tone === "bad" ? "text-red-600" : "text-slate-900"}`}>{value}</div>
    </div>
  );
}

function Header({ state }: { state: Raw | null }) {
  const c = state?.clock;
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-base font-bold leading-tight">Open Factory — Backend du jumeau</h1>
          <p className="text-[11px] text-slate-500">Pilotage, état des postes, pannes et décisions</p>
        </div>
        {c && (
          <span className={`rounded-full px-2 py-0.5 text-[11px] tabular-nums ${c.paused ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
            t = {c.sim_minute} min · ×{c.speed} ·{" "}
            {c.paused ? (c.pause_reason === "auto" ? "pause auto (agent)" : "en pause") : "en marche"}
            {c.on_break ? " · pause équipe" : ""}
          </span>
        )}
      </div>
      <Link href="/console" className="rounded-md border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">← Console</Link>
    </header>
  );
}
