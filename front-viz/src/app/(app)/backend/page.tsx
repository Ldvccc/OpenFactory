"use client";

// Vue « Backend » : pilotage et instrumentation du jumeau (horloge, scénarios, capteurs terrain,
// simulation, validation, toutes les variables par machine). Même API que le synoptique.

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { storedHumanToken, storeHumanToken, twinApi } from "@/lib/twinClient";
import { EquipmentCard, RealDataBadge } from "@/components/EquipmentCard";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Raw = any;

const STATUS_CLASS: Record<string, string> = {
  normal: "text-green-700",
  warning: "text-amber-700 font-semibold",
  critical: "text-red-600 font-semibold",
  unknown: "text-slate-400",
  stopped: "text-slate-500 font-semibold",
  info: "text-blue-700",
  low: "text-green-700",
  medium: "text-amber-700 font-semibold",
  high: "text-red-600 font-semibold",
  failure: "text-red-600 font-semibold",
};
const ANDON_DOT: Record<string, string> = {
  green: "bg-green-600",
  orange: "bg-amber-500",
  red: "bg-red-600",
  blue: "bg-blue-500",
};
const HISTORY = 60;
const noSubscribe = () => () => {};

const fmt = (v: unknown, d = 2) =>
  typeof v === "number" ? v.toLocaleString("fr-FR", { maximumFractionDigits: d }) : v == null ? "—" : String(v);

function numeric(v: unknown, values?: Record<string, string>): number | null {
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "number") return v;
  if (values && v != null) return Object.keys(values).indexOf(String(v));
  return null;
}

function Sparkline({ points, step }: { points: number[]; step: boolean }) {
  if (points.length < 2) return <svg className="h-5 w-28" />;
  let lo = Math.min(...points);
  let hi = Math.max(...points);
  if (hi - lo < 1e-9) {
    lo -= 1;
    hi += 1;
  }
  const xy = (p: number, i: number) => [(i / (HISTORY - 1)) * 110 + 1, 19 - ((p - lo) / (hi - lo)) * 17] as const;
  const d: string[] = [];
  points.forEach((p, i) => {
    const [x, y] = xy(p, i);
    if (step && i) d.push(`${x.toFixed(1)},${d[d.length - 1].split(",")[1]}`);
    d.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  });
  return (
    <svg className="h-5 w-28" viewBox="0 0 112 20">
      <polyline points={d.join(" ")} fill="none" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}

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
  const [hist, setHist] = useState<Record<string, unknown[]>>({});
  const [speed, setSpeed] = useState(60);
  const [x, setX] = useState(10);
  const [station, setStation] = useState("weld");
  const [sensor, setSensor] = useState("");
  const [sim, setSim] = useState<Raw | null>(null);
  const [faultStation, setFaultStation] = useState("weld");
  const [faultMachine, setFaultMachine] = useState("");
  const [faultDuration, setFaultDuration] = useState("");
  const [faultMode, setFaultMode] = useState("");
  const [busy, setBusy] = useState("");
  const [reason, setReason] = useState("");
  const history = useRef<Record<string, unknown[]>>({});
  const lastMinute = useRef(-1);

  const track = useCallback((s: Raw) => {
    const m = s.clock.sim_minute;
    if (m < lastMinute.current) history.current = {};
    if (m !== lastMinute.current) {
      for (const v of s.variables) {
        const h = (history.current[v.id] ||= []);
        h.push(v.value);
        if (h.length > HISTORY) h.shift();
      }
      lastMinute.current = m;
      setHist(Object.fromEntries(Object.entries(history.current).map(([id, h]) => [id, [...h]])));
    }
  }, []);

  const refresh = useCallback(async () => {
    try {
      const data = await twinApi<{ state: Raw }>("/state?view=all");
      track(data.state);
      setState(data.state);
      setError("");
    } catch (e) {
      setError(`Jumeau injoignable : ${e instanceof Error ? e.message : e}`);
    }
  }, [track]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const full = await twinApi<{ state: Raw }>("/state?view=full");
        if (!active) return;
        for (const [id, h] of Object.entries(full.state.history ?? {})) {
          history.current[id] = (h as { value: unknown }[]).map((p) => p.value);
        }
        lastMinute.current = full.state.clock.sim_minute;
      } catch {
        /* l'historique se reconstruira au fil des lectures */
      }
      await refresh();
    })();
    const id = setInterval(refresh, 1000);
    return () => {
      active = false;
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

  return (
    <div className="flex min-h-full flex-col bg-canvas text-slate-900">
      <Header state={state} />

      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-4 py-2 text-xs">
        <span className="text-slate-500">Jeton humain :</span>
        <input
          type="password"
          value={token}
          onChange={(e) => {
            setToken(e.target.value);
            storeHumanToken(e.target.value);
          }}
          placeholder="astreinte"
          autoComplete="off"
          className="w-36 rounded-md border border-slate-300 px-2 py-1"
        />
        <span className="mx-1 text-slate-300">|</span>
        <Btn tone="primary" onClick={() => act("Horloge", "/clock", { mode: c.paused ? "resume" : "pause" })}>
          {c.paused ? "▶ Reprendre" : "⏸ Pause"}
        </Btn>
        <span className="text-slate-500">Vitesse ×</span>
        <input type="number" min={1} max={600} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="w-16 rounded-md border border-slate-300 px-2 py-1" />
        <Btn onClick={() => act("Vitesse", "/clock", { speed })}>Appliquer</Btn>
        <span className="mx-1 text-slate-300">|</span>
        <Btn tone="danger" onClick={() => confirm("Réinitialiser l'usine ?") && act("Reset", "/reset", {})}>
          Usine neuve (reset)
        </Btn>
        {busy && <span className="text-slate-400">{busy}…</span>}
      </div>
      {error && <p className="bg-red-50 px-4 py-1.5 text-xs text-red-700">{error}</p>}

      <main className="grid flex-1 grid-cols-1 gap-3 p-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="flex min-w-0 flex-col gap-3">
          <Card title="Injecter une panne (jeton humain)">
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
                Injecter la panne
              </Btn>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500">
              Un poste arrêté bloque l&apos;amont quand son tampon est plein et affame l&apos;aval quand les stocks sont épuisés.
              Une machine redondante (ex. 1 robot sur 4) ne fait que ralentir le poste.
            </p>
            {faultSeq && (
              <p className="mt-1 rounded-md bg-emerald-50 px-2 py-1 text-[11px] text-emerald-900">
                Dégradation réelle enregistrée ({faultDs.short}) : {faultSeq.cycles} cycles réels de 60 s, puis casse.
                {faultSeq.signature ? <> Signature attendue : <b>{faultSeq.signature}</b>.</> : null}
              </p>
            )}
            {activeFaults.length > 0 && (
              <ul className="mt-2 space-y-1 text-xs">
                {activeFaults.map((f: Raw) => (
                  <li key={f.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-red-50 px-2 py-1 text-red-800">
                    <b>{f.id}</b> {f.station_name} · {f.machine_label} ·{" "}
                    {f.effect === "degraded" ? `cadence ${f.capacity_pct} %` : f.effect === "data" ? `${f.mode_label} (mesures réelles ${f.dataset_short})` : "poste arrêté"} · depuis t = {f.started_at_min}
                    {f.until_min != null ? ` · fin t = ${f.until_min}` : ""}
                    <Btn onClick={() => act("Réparation", `/faults/${f.id}/repair`, {})}>Réparer maintenant</Btn>
                  </li>
                ))}
              </ul>
            )}
            {(state.impacts ?? []).length > 0 && (
              <div className="mt-2">
                <h3 className="text-xs font-semibold text-slate-700">Chaîne d&apos;impact (calculée par le jumeau)</h3>
                <ul className="mt-1 space-y-0.5 text-[11px]">
                  {state.impacts.map((i: Raw) => (
                    <li key={`${i.cause_station}-${i.station}`} className={i.already ? "font-semibold text-amber-800" : "text-slate-700"}>
                      {i.already ? "● " : "○ "}
                      {i.text}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>

          <Card title="Postes et automates">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {state.stations.map((s: Raw) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setStation(s.id);
                    setSensor("");
                  }}
                  className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs ${
                    s.id === st.id ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${ANDON_DOT[s.andon] ?? "bg-slate-400"}`} />
                  {s.name}
                </button>
              ))}
            </div>
            <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
              <span>
                Automate : <b>{st.plc_state}</b>
              </span>
              <span>
                Statut : <b className={STATUS_CLASS[st.status]}>{st.status}</b>
                {st.reason ? ` (${st.reason})` : ""}
              </span>
              <span>Flux : {st.flow_state}</span>
              <span>
                Débit : {fmt(st.throughput_vph, 1)} véh/h{st.capacity_limit_vph ? ` (limité à ${st.capacity_limit_vph})` : ""}
              </span>
              <span>Charge : {fmt(st.load_pct, 1)} %</span>
              <span>Santé : {fmt(st.health_pct, 1)} %</span>
              {st.interlock && <span className="font-semibold text-red-600">Verrouillage : {st.interlock.labels.join(", ")}</span>}
            </div>
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500">Signal terrain (jeton humain) :</span>
              <select value={sensor} onChange={(e) => setSensor(e.target.value)} className="rounded-md border border-slate-300 px-2 py-1">
                <option value="">choisir une variable TOR…</option>
                {sensors.map((v: Raw) => (
                  <option key={v.id} value={v.id}>
                    {v.tag} {v.label}
                  </option>
                ))}
              </select>
              <Btn disabled={!sensor} onClick={() => act("Capteur", `/sensors/${sensor}`, { value: false })}>
                forcer 0
              </Btn>
              <Btn disabled={!sensor} onClick={() => act("Capteur", `/sensors/${sensor}`, { value: true })}>
                forcer 1
              </Btn>
            </div>
            <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
              {st.machines.map((m: Raw) => (
                <div key={m.id} className="rounded-lg border border-slate-200 bg-slate-50 p-2">
                  <h3 className="mb-1 text-xs font-semibold text-slate-800">{m.label}</h3>
                  <EquipmentCard equipment={m.equipment} dataset={m.equipment?.data ? dsById[m.equipment.data] : null} />
                  <table className="w-full text-[11px]">
                    <tbody>
                      {m.variables.map((id: string) => {
                        const v = vars[id];
                        if (!v) return null;
                        const pts = (hist[id] ?? []).map((p) => numeric(p, v.values)).filter((p): p is number => p != null);
                        const value =
                          v.type === "tor" ? (v.value ? "1" : "0") : v.type === "enum" ? v.values?.[v.value] ?? v.value : fmt(v.value);
                        const thr =
                          v.type === "tor" ? (v.signal ? "cycle" : `normal ${v.normal ? 1 : 0}`) : v.direction ? `${v.direction} ${v.warn ?? ""}/${v.crit ?? ""}` : "";
                        return (
                          <tr key={id} className="border-t border-slate-200" title={id}>
                            <td className="py-0.5 pr-1 tabular-nums text-slate-400">{v.tag}</td>
                            <td className="py-0.5 text-slate-700">
                              {v.label} {v.dataset && dsById[v.dataset]?.available && <RealDataBadge dataset={dsById[v.dataset]} small />}
                            </td>
                            <td className={`py-0.5 text-right tabular-nums ${STATUS_CLASS[v.status] ?? ""}`}>
                              {value} <span className="text-slate-400">{v.type === "analog" && v.unit !== "-" ? v.unit : ""}</span>
                            </td>
                            <td className={`py-0.5 pl-2 ${STATUS_CLASS[v.status] ?? ""}`}>
                              <Sparkline points={pts} step={v.type !== "analog"} />
                            </td>
                            <td className="py-0.5 pl-1 text-right text-[10px] text-slate-400">{thr}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          </Card>

          <Card title="Tampons">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {state.buffers.map((b: Raw) => (
                <div key={b.id} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs">
                  <div className="text-slate-500">
                    {b.from} → {b.to}
                  </div>
                  <div className="font-semibold tabular-nums">
                    {fmt(b.level_veh, 1)} / {b.max_veh}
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
          <Card title="Action en attente">
            {pending ? (
              <div className="space-y-2 text-xs">
                <p>
                  <b>{pending.id}</b> · {pending.label}
                </p>
                <p className="text-slate-600">
                  Écart {fmt(pending.simulation.delta_veh, 1)} véh · coût {fmt(pending.simulation.total_cost_eur, 0)} € · risque{" "}
                  <b className={STATUS_CLASS[pending.simulation.risk]}>{pending.simulation.risk_label ?? pending.simulation.risk}</b>
                </p>
                {pending.rationale && <p className="italic text-slate-500">{pending.rationale}</p>}
                <div className="flex flex-wrap gap-2">
                  <Btn tone="primary" onClick={() => act("Validation", `/actions/${pending.id}/approve`, {})}>
                    Valider
                  </Btn>
                  <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="motif du refus" className="flex-1 rounded-md border border-slate-300 px-2 py-1" />
                  <Btn tone="danger" onClick={() => act("Refus", `/actions/${pending.id}/reject`, { reason })}>
                    Refuser
                  </Btn>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">Aucune.</p>
            )}
          </Card>

          <Card title="Options (simulées par le moteur)" extra={<Btn onClick={simulate}>Simuler</Btn>}>
            {!sim ? (
              <p className="text-xs text-slate-500">Lance une simulation du scénario actif (A/B/C), sur une copie de l&apos;usine.</p>
            ) : sim.loading ? (
              <p className="text-xs text-slate-500">Simulation en cours…</p>
            ) : (
              <table className="w-full text-[11px]">
                <thead className="text-left text-slate-500">
                  <tr>
                    <th className="font-normal">Option</th>
                    <th className="text-right font-normal">Écart</th>
                    <th className="text-right font-normal">Coût</th>
                    <th className="font-normal">Risque</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {sim.options.map((o: Raw) => (
                    <tr key={o.id} className="border-t border-slate-200">
                      <td className="py-1 pr-1">
                        <b>{o.id}</b> {o.label}
                        {o.breakdowns.length > 0 && <div className="text-red-600">casse : {o.breakdowns.map((b: Raw) => `${b.station}@${b.min}`).join(", ")}</div>}
                      </td>
                      <td className="text-right tabular-nums">{fmt(o.delta_veh, 1)}</td>
                      <td className="text-right tabular-nums">{fmt(o.total_cost_eur, 0)} €</td>
                      <td className={STATUS_CLASS[o.risk]}>{o.risk_label}</td>
                      <td className="pl-1">
                        <Btn onClick={() => act("Proposition", "/actions", { option: o.id, rationale: "Proposé depuis la vue backend" })}>Proposer</Btn>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>

          <Card title="Données réelles rejouées">
            {(state.datasets ?? []).length === 0 ? (
              <p className="text-xs text-slate-500">Aucun jeu de données configuré.</p>
            ) : (
              state.datasets.map((d: Raw) => (
                <div key={d.id} className="space-y-1 text-xs">
                  <p>
                    <b>{d.label}</b> · {d.license}{" "}
                    {d.available ? <span className="text-emerald-700">· installé</span> : <span className="text-red-600">· extrait non installé</span>}
                  </p>
                  <p className="text-slate-500">{d.note}</p>
                  <p className="text-slate-600">
                    Séquence en cours : <b>{d.sequences[d.current_sequence]?.label ?? d.current_sequence}</b> · cycle {d.position}
                    {d.current_sequence !== "healthy" && d.sequences[d.current_sequence] ? ` / ${d.sequences[d.current_sequence].cycles}` : ""}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {d.citation} ·{" "}
                    <a href={d.url} target="_blank" rel="noreferrer" className="underline">source</a>
                  </p>
                </div>
              ))
            )}
          </Card>

          <Card title="Prévisions du moteur">
            {(state.forecasts ?? []).length === 0 ? (
              <p className="text-xs text-slate-500">Aucune dérive projetée.</p>
            ) : (
              <ul className="space-y-1 text-xs">
                {state.forecasts.map((f: Raw) => (
                  <li key={`${f.variable}-${f.level}`} className={STATUS_CLASS[f.level === "breakdown" ? "critical" : f.level]}>
                    {f.variable} → minute {f.at_min} (~{fmt(f.eta_min, 0)} min)
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Alarmes ouvertes">
            {state.alarms.length === 0 ? (
              <p className="text-xs text-slate-500">Aucune.</p>
            ) : (
              <ul className="space-y-1 text-xs">
                {state.alarms.map((a: Raw) => (
                  <li key={a.id}>
                    <span className={STATUS_CLASS[a.severity]}>{a.severity}</span> · {a.id} · min {a.raised_at_min} · {a.title}
                    {a.escalated && <span className="text-amber-700"> (escaladée)</span>}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <details className="rounded-xl border border-slate-200 bg-white p-3 text-xs">
            <summary className="cursor-pointer text-sm font-semibold text-slate-900">Scénarios de la mission (wear, overload)</summary>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Btn onClick={() => act("Démo", "/demo", { scenario: "wear", speed })}>Démo wear (usure refroidissement)</Btn>
              <span className="text-slate-500">overload +</span>
              <input type="number" min={0} max={20} value={x} onChange={(e) => setX(Number(e.target.value))} className="w-14 rounded-md border border-slate-300 px-2 py-1" />
              <span className="text-slate-500">%</span>
              <Btn onClick={() => act("Démo", "/demo", { scenario: "overload", x, speed })}>Démo overload</Btn>
            </div>
            <p className="mt-1 text-[11px] text-slate-500">Chaque démo repart d&apos;une usine neuve à la vitesse choisie.</p>
          </details>

          <Card title="Événements">
            <ul className="max-h-80 space-y-1 overflow-y-auto text-[11px]">
              {[...state.events].reverse().map((e: Raw) => (
                <li key={e.seq} className={e.notify ? "text-slate-800" : "text-slate-500"}>
                  <span className="tabular-nums text-slate-400">[{e.min}]</span> {e.text}
                </li>
              ))}
            </ul>
          </Card>
        </aside>
      </main>

      <footer className="px-4 pb-3 text-[11px] text-slate-500">
        KPI : produits {fmt(k.vehicles_produced, 1)} / réf. {fmt(k.reference_veh, 1)} · écart {fmt(k.delta_veh, 1)} véh · coût cumulé{" "}
        {fmt(k.cumulated_cost_eur, 0)} € · TRS {fmt(k.oee_pct, 1)} %
      </footer>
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
          <p className="text-[11px] text-slate-500">Pilotage, capteurs terrain, simulation et validation</p>
        </div>
        {c && (
          <span className="text-[11px] tabular-nums text-slate-600">
            minute {c.sim_minute} · ×{c.speed} ·{" "}
            {c.paused
              ? c.pause_reason === "auto"
                ? `pause auto (agent)${c.auto_resume_in_s != null ? `, reprise dans ${c.auto_resume_in_s} s` : ""}`
                : `en pause (${c.paused_by ?? "manuel"})`
              : "en marche"}
            {c.on_break ? " · pause équipe" : ""}
            {state?.scenario?.id ? ` · scénario ${state.scenario.id}${state.scenario.active ? "" : " (résolu)"}` : ""}
            {` · pause auto ${c.auto_pause_enabled ? "active (agent branché)" : "désactivée (pas d'agent)"}`}
          </span>
        )}
      </div>
      <Link href="/console" className="rounded-md border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">← Console</Link>
    </header>
  );
}
