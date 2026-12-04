"use client";

// Vue « Planification » : on saisit un ordre de production (modèles x quantités, délai), on règle
// les machines et on fait chiffrer le plan par le jumeau. Socle de l'agent d'optimisation : il
// utilisera les mêmes appels (catalogue, évaluer, optimiser) ; le moteur calcule tous les chiffres.

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import AppNav from "@/components/AppNav";
import { storedHumanToken, storeHumanToken } from "@/lib/twinClient";
import {
  mixFactor,
  OrderLine,
  PlanCatalog,
  PlanOptimization,
  PlanParams,
  PlanResult,
  PlanStudy,
  physicalValue,
  planningApi,
} from "@/lib/planning";

const noSubscribe = () => () => {};
const eur = (v: number) => `${Math.round(v).toLocaleString("fr-FR")} €`;
const RISK_CLASS: Record<string, string> = {
  low: "bg-emerald-100 text-emerald-800",
  medium: "bg-amber-100 text-amber-800",
  high: "bg-red-100 text-red-700",
  failure: "bg-red-600 text-white",
};

const DEFAULT_LINES: OrderLine[] = [
  { model: "city", qty: 300 },
  { model: "suv", qty: 250 },
  { model: "ev", qty: 200 },
];

export default function PlanningPage() {
  const storedToken = useSyncExternalStore(noSubscribe, storedHumanToken, () => "");
  const [typedToken, setToken] = useState<string | null>(null);
  const token = typedToken ?? storedToken;

  const [catalog, setCatalog] = useState<PlanCatalog | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lines, setLines] = useState<OrderLine[]>(DEFAULT_LINES);
  const [days, setDays] = useState(1);
  const [shiftsPerDay, setShiftsPerDay] = useState(2);
  const [params, setParams] = useState<PlanParams>({ rate_increase_pct: 0, overtime_min: 0, station_speed_pct: {} });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<PlanResult[]>([]);
  const [optim, setOptim] = useState<PlanOptimization | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [studies, setStudies] = useState<PlanStudy[]>([]);

  const refreshStudies = useCallback(() => {
    planningApi.studies().then(setStudies).catch(() => {});
  }, []);

  useEffect(() => {
    planningApi
      .catalog()
      .then(setCatalog)
      .catch((e: Error) => setLoadError(e.message));
    refreshStudies();
  }, [refreshStudies]);

  const order = useMemo(
    () => ({ lines: lines.filter((l) => l.qty > 0), days, shifts_per_day: shiftsPerDay }),
    [lines, days, shiftsPerDay],
  );
  const totalQty = order.lines.reduce((a, l) => a + l.qty, 0);
  const shifts = Math.max(1, Math.round(days * shiftsPerDay));
  const prodMin = catalog ? shifts * (catalog.calendar.shift_min - catalog.calendar.break_duration_min) : 0;
  const requiredVph = prodMin ? (totalQty / prodMin) * 60 : 0;
  const speedOf = (sid: string) => params.station_speed_pct[sid] ?? 100;
  const lineRate = catalog ? catalog.base_rate_vph * (1 + params.rate_increase_pct / 100) : 0;

  const run = async (kind: "evaluate" | "optimize") => {
    if (!token) {
      setError("Saisissez le jeton humain (ou une clé agent) pour lancer une simulation.");
      return;
    }
    setBusy(kind);
    setError(null);
    try {
      if (kind === "evaluate") {
        const label = `Réglage manuel (cadence ${params.rate_increase_pct >= 0 ? "+" : ""}${params.rate_increase_pct} %)`;
        const { result } = await planningApi.evaluate(order, params, token, label);
        result.id = `m${Date.now() % 100000}`;
        setResults((r) => [result, ...r].slice(0, 6));
        setSelectedId(result.id);
      } else {
        const out = await planningApi.optimize(order, token);
        setOptim(out);
        setSelectedId(out.best_id);
      }
      refreshStudies();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const allResults = [...(optim?.candidates ?? []), ...results];
  const selected = allResults.find((r) => r.id === selectedId) ?? null;
  const applyParams = (p: PlanParams) => setParams({ ...p, station_speed_pct: { ...p.station_speed_pct } });

  return (
    <div className="flex min-h-screen flex-col bg-slate-100 text-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2">
        <div>
          <h1 className="text-sm font-semibold">Planification de production</h1>
          <p className="text-[11px] text-slate-500">
            Un ordre, un délai, un réglage machine : le jumeau simule et chiffre. L&apos;état réel de l&apos;usine ne change pas.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="password"
            value={token}
            onChange={(e) => {
              setToken(e.target.value);
              storeHumanToken(e.target.value);
            }}
            placeholder="Jeton humain"
            className="w-36 rounded-md border border-slate-300 px-2 py-1 text-xs"
            aria-label="Jeton humain"
          />
          <AppNav />
        </div>
      </header>

      {loadError && (
        <p className="m-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Jumeau injoignable ou planification non configurée : {loadError}</p>
      )}

      {catalog && (
        <main className="grid flex-1 gap-4 p-4 xl:grid-cols-[minmax(340px,420px)_1fr]">
          <div className="space-y-4">
            {/* ---------------------------------------------------------------- ordre */}
            <Card title="1. Ordre de production">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[10px] uppercase tracking-wide text-slate-500">
                    <th className="pb-1 font-medium">Modèle</th>
                    <th className="pb-1 text-right font-medium">Quantité</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l, i) => (
                    <tr key={i} className="border-t border-slate-100">
                      <td className="py-1 pr-2">
                        <select
                          value={l.model}
                          onChange={(e) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, model: e.target.value } : x)))}
                          className="w-full rounded-md border border-slate-300 px-1.5 py-1"
                        >
                          {catalog.models.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-1 text-right">
                        <input
                          type="number"
                          min={0}
                          step={10}
                          value={l.qty}
                          onChange={(e) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, qty: Math.max(0, Number(e.target.value) || 0) } : x)))}
                          className="w-20 rounded-md border border-slate-300 px-1.5 py-1 text-right tabular-nums"
                        />
                      </td>
                      <td className="py-1 pl-1 text-right">
                        <button
                          type="button"
                          onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}
                          className="text-slate-400 hover:text-red-600"
                          aria-label="Retirer la ligne"
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button
                type="button"
                onClick={() => setLines((ls) => [...ls, { model: catalog.models[0].id, qty: 100 }])}
                className="mt-1 text-xs text-blue-700 hover:underline"
              >
                + Ajouter un modèle
              </button>
              <div className="mt-3 flex flex-wrap items-end gap-3 text-xs">
                <label className="flex flex-col gap-0.5">
                  <span className="text-[10px] uppercase tracking-wide text-slate-500">Délai (jours)</span>
                  <input
                    type="number"
                    min={0.5}
                    max={catalog.calendar.max_days}
                    step={0.5}
                    value={days}
                    onChange={(e) => setDays(Math.min(catalog.calendar.max_days, Math.max(0.5, Number(e.target.value) || 1)))}
                    className="w-20 rounded-md border border-slate-300 px-1.5 py-1 tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-0.5">
                  <span className="text-[10px] uppercase tracking-wide text-slate-500">Postes / jour</span>
                  <select value={shiftsPerDay} onChange={(e) => setShiftsPerDay(Number(e.target.value))} className="rounded-md border border-slate-300 px-1.5 py-1">
                    {[1, 2, 3].map((n) => (
                      <option key={n} value={n}>
                        {n} × 8 h
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <Kpi label="Véhicules" value={totalQty.toLocaleString("fr-FR")} />
                <Kpi label="Postes" value={String(shifts)} />
                <Kpi
                  label="Cadence requise"
                  value={`${requiredVph.toFixed(1)} véh/h`}
                  tone={requiredVph > catalog.base_rate_vph ? "warn" : undefined}
                />
              </div>
            </Card>

            {/* ---------------------------------------------------------------- réglage */}
            <Card title="2. Réglage des machines">
              <Slider
                label={catalog.levers.rate_increase_pct.label}
                hint={`${lineRate.toFixed(1)} véh/h`}
                min={catalog.levers.rate_increase_pct.min}
                max={catalog.levers.rate_increase_pct.max}
                step={catalog.levers.rate_increase_pct.step}
                value={params.rate_increase_pct}
                format={(v) => `${v >= 0 ? "+" : ""}${v} %`}
                onChange={(v) => setParams((p) => ({ ...p, rate_increase_pct: v }))}
              />
              <label className="mt-2 flex items-center justify-between text-xs">
                <span className="text-slate-700">{catalog.levers.overtime_min.label}</span>
                <select
                  value={params.overtime_min}
                  onChange={(e) => setParams((p) => ({ ...p, overtime_min: Number(e.target.value) }))}
                  className="rounded-md border border-slate-300 px-1.5 py-0.5"
                >
                  {Array.from(
                    { length: (catalog.levers.overtime_min.max - catalog.levers.overtime_min.min) / catalog.levers.overtime_min.step + 1 },
                    (_, i) => catalog.levers.overtime_min.min + i * catalog.levers.overtime_min.step,
                  ).map((m) => (
                    <option key={m} value={m}>
                      {m} min
                    </option>
                  ))}
                </select>
              </label>
              <div className="mt-3 space-y-2 border-t border-slate-100 pt-2">
                {catalog.stations.map((s) => {
                  const f = mixFactor(catalog.models, order.lines, s.id);
                  const cap = (s.capacity_vph * speedOf(s.id)) / 100 / f;
                  const limiting = cap < lineRate;
                  return (
                    <div key={s.id} title={s.limit ? `Limite : ${s.limit}` : undefined}>
                      <Slider
                        label={`${s.name} · ${s.parameter}`}
                        hint={`${physicalValue(s, speedOf(s.id))} ${s.unit} · ${cap.toFixed(1)} véh/h${limiting ? " ⚠" : ""}`}
                        hintTone={limiting ? "warn" : undefined}
                        min={s.min}
                        max={s.max}
                        step={1}
                        value={speedOf(s.id)}
                        format={(v) => `${v} %`}
                        onChange={(v) => setParams((p) => ({ ...p, station_speed_pct: { ...p.station_speed_pct, [s.id]: v } }))}
                      />
                    </div>
                  );
                })}
                <p className="text-[10px] text-slate-400">
                  Capacité effective = nominal × vitesse ÷ contenu de travail du mix. ⚠ : la machine est sous la cadence ligne et passera en
                  surcadence (usure). Survitesse : usure et retouches en hausse.
                </p>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!!busy || totalQty === 0}
                  onClick={() => run("evaluate")}
                  className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-50"
                >
                  {busy === "evaluate" ? "Simulation…" : "Simuler ce réglage"}
                </button>
                <button
                  type="button"
                  disabled={!!busy || totalQty === 0}
                  onClick={() => run("optimize")}
                  className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-600 disabled:opacity-50"
                >
                  {busy === "optimize" ? "Recherche…" : "Chercher le meilleur réglage"}
                </button>
                <button
                  type="button"
                  onClick={() => setParams({ rate_increase_pct: 0, overtime_min: 0, station_speed_pct: {} })}
                  className="rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                >
                  Nominal
                </button>
              </div>
              {error && <p className="mt-2 rounded-md bg-red-50 px-2 py-1 text-xs text-red-700">{error}</p>}
            </Card>
          </div>

          <div className="space-y-4">
            {/* ---------------------------------------------------------------- comparaison */}
            <Card title="3. Réglages comparés">
              {allResults.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Lancez une simulation ou la recherche : chaque réglage est joué par le moteur sur une usine neuve (début de poste, tampons
                  initiaux), avec les pauses, l&apos;usure et les casses.
                </p>
              ) : (
                <>
                  {optim && (
                    <p className="mb-2 text-[11px] text-slate-500">
                      {optim.method_label} · {optim.evaluated} réglages simulés · cadence requise {optim.required_rate_vph} véh/h
                    </p>
                  )}
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] text-xs">
                      <thead>
                        <tr className="text-left text-[10px] uppercase tracking-wide text-slate-500">
                          <th className="pb-1 font-medium">Réglage</th>
                          <th className="pb-1 font-medium">Délai</th>
                          <th className="pb-1 font-medium">Fin</th>
                          <th className="pb-1 text-right font-medium">Produit</th>
                          <th className="pb-1 font-medium">Goulot</th>
                          <th className="pb-1 font-medium">Risque</th>
                          <th className="pb-1 text-right font-medium">FPY</th>
                          <th className="pb-1 text-right font-medium">Coût</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {allResults.map((r) => (
                          <tr
                            key={r.id}
                            onClick={() => setSelectedId(r.id)}
                            className={`cursor-pointer border-t border-slate-100 ${r.id === selectedId ? "bg-blue-50" : "hover:bg-slate-50"}`}
                          >
                            <td className="py-1.5 pr-2">
                              {optim && r.id === optim.best_id && (
                                <span className="mr-1 rounded bg-blue-700 px-1 text-[9px] font-semibold uppercase text-white">Meilleur</span>
                              )}
                              {r.label ?? r.id}
                            </td>
                            <td className="py-1.5">
                              {r.feasible ? (
                                <span className="text-emerald-700">{r.on_time_without_overtime ? "tenu" : "tenu (heures sup)"}</span>
                              ) : (
                                <span className="font-semibold text-red-600">manque {Math.round(r.shortfall_veh)}</span>
                              )}
                            </td>
                            <td className="py-1.5 text-slate-600">{r.completion ? `J${r.completion.day} P${r.completion.shift} ${fmtHM(r.completion.minute_in_shift)}` : "—"}</td>
                            <td className="py-1.5 text-right tabular-nums">{Math.round(r.produced_veh)}</td>
                            <td className="py-1.5 text-slate-600">{catalog.stations.find((s) => s.id === r.bottleneck)?.name ?? r.bottleneck}</td>
                            <td className="py-1.5">
                              <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${RISK_CLASS[r.risk]}`}>{r.risk_label}</span>
                            </td>
                            <td className="py-1.5 text-right tabular-nums">{r.first_pass_yield_pct.toFixed(1)} %</td>
                            <td className="py-1.5 text-right font-medium tabular-nums">{eur(r.total_cost_eur)}</td>
                            <td className="py-1.5 pl-2 text-right">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  applyParams(r.params);
                                }}
                                className="text-[11px] text-blue-700 hover:underline"
                              >
                                Reprendre
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </Card>

            {selected && <ResultDetail r={selected} />}

            {/* ---------------------------------------------------------------- agent */}
            <div className="grid gap-4 lg:grid-cols-2">
              <Card title="Agent d'optimisation (à venir)">
                <p className="text-xs text-slate-600">
                  Le socle est prêt : l&apos;agent lira l&apos;espace de décision, proposera ses propres réglages et expliquera son choix. Le
                  moteur reste seul à calculer les chiffres.
                </p>
                <ul className="mt-2 space-y-1 text-[11px] text-slate-600">
                  <li>
                    <code className="rounded bg-slate-100 px-1">planning_catalog</code> : modèles, leviers et bornes, coûts
                  </li>
                  <li>
                    <code className="rounded bg-slate-100 px-1">evaluate_plan</code> : chiffrer un réglage
                  </li>
                  <li>
                    <code className="rounded bg-slate-100 px-1">optimize_plan</code> : recherche de base, point de départ
                  </li>
                </ul>
                <p className="mt-2 text-[10px] text-slate-400">Outils MCP du serveur twin et routes HTTP /api/v1/planning/*.</p>
              </Card>
              <Card title="Études récentes">
                {studies.length === 0 ? (
                  <p className="text-xs text-slate-500">Aucune étude enregistrée.</p>
                ) : (
                  <ul className="space-y-1 text-[11px]">
                    {[...studies].reverse().map((s) => {
                      const best = s.results.find((r) => r.id === s.best_id) ?? s.results[0];
                      return (
                        <li key={s.id} className="flex flex-wrap items-center gap-x-2 border-t border-slate-100 pt-1">
                          <b>{s.id}</b>
                          <span className="text-slate-500">{s.kind === "optimize" ? "recherche" : "réglage"} · par {s.by === "agent" ? "l'agent" : "l'humain"}</span>
                          <span className="text-slate-600">
                            {s.order.total_qty} véh en {s.order.days} j
                          </span>
                          {best && (
                            <span className={best.feasible ? "text-emerald-700" : "text-red-600"}>
                              {best.feasible ? "délai tenu" : `manque ${Math.round(best.shortfall_veh)}`} · {eur(best.total_cost_eur)}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>
            </div>
            <p className="text-[10px] text-slate-400">{catalog.note}</p>
          </div>
        </main>
      )}
    </div>
  );
}

function fmtHM(min: number) {
  return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}`;
}

function ResultDetail({ r }: { r: PlanResult }) {
  return (
    <Card title={`Détail : ${r.label ?? r.id}`}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Kpi label="Fin" value={r.completion ? r.completion.text : "non terminé"} small />
        <Kpi label="Cadence ligne" value={`${r.line_rate_vph} véh/h`} />
        <Kpi label="Capacité ligne (mix)" value={`${r.line_capacity_vph} véh/h`} />
        <Kpi label="Valeur produite" value={eur(r.value_eur)} />
      </div>
      <p className="mt-2 text-xs text-slate-600">
        Goulot : <b>{r.bottleneck_note}</b>.
        {Object.entries(r.produced_by_model).length > 1 && (
          <>
            {" "}
            Produit par modèle :{" "}
            {r.order.lines.map((l) => `${l.label} ${Math.round(r.produced_by_model[l.model] ?? 0)}/${l.qty}`).join(" · ")}.
          </>
        )}
      </p>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[640px] text-xs">
          <thead>
            <tr className="text-left text-[10px] uppercase tracking-wide text-slate-500">
              <th className="pb-1 font-medium">Poste</th>
              <th className="pb-1 text-right font-medium">Mix</th>
              <th className="pb-1 font-medium">Paramètre machine</th>
              <th className="pb-1 text-right font-medium">Capacité</th>
              <th className="pb-1 font-medium">Utilisation</th>
              <th className="pb-1 text-right font-medium">Famine / blocage</th>
              <th className="pb-1 text-right font-medium">Usure pic</th>
            </tr>
          </thead>
          <tbody>
            {r.stations.map((s) => (
              <tr key={s.id} className={`border-t border-slate-100 ${s.id === r.bottleneck ? "bg-amber-50" : ""}`}>
                <td className="py-1">{s.name}</td>
                <td className="py-1 text-right tabular-nums">×{s.mix_factor.toFixed(2)}</td>
                <td className="py-1 text-slate-600">
                  {s.parameter} {s.parameter_value} {s.parameter_unit}
                  {s.speed_pct !== 100 && <span className="text-blue-700"> ({s.speed_pct} %)</span>}
                </td>
                <td className="py-1 text-right tabular-nums">{s.effective_capacity_vph} véh/h</td>
                <td className="py-1">
                  <div className="flex items-center gap-1.5">
                    <div className="h-1.5 w-20 rounded bg-slate-200">
                      <div className="h-1.5 rounded bg-slate-700" style={{ width: `${Math.min(100, s.utilization_pct)}%` }} />
                    </div>
                    <span className="tabular-nums text-slate-600">{Math.round(s.utilization_pct)} %</span>
                  </div>
                </td>
                <td className="py-1 text-right tabular-nums text-slate-600">
                  {s.starved_min} / {s.blocked_min} min
                </td>
                <td className={`py-1 text-right tabular-nums ${s.damage_peak >= 0.8 ? "font-semibold text-red-600" : s.damage_peak >= 0.4 ? "text-amber-700" : ""}`}>
                  {Math.round(s.damage_peak * 100)} %
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="text-xs">
          <p className="mb-1 text-[10px] uppercase tracking-wide text-slate-500">Coûts</p>
          <Row label="Heures supplémentaires" value={`${eur(r.costs_eur.overtime)} (${r.overtime_used_min} min)`} />
          <Row label="Pénalités de retard" value={eur(r.costs_eur.late_penalty)} />
          <Row label={`Retouches (FPY ${r.first_pass_yield_pct.toFixed(1)} %)`} value={`${eur(r.costs_eur.rework)} (${Math.round(r.rework_veh)} véh)`} />
          <Row label="Réparations" value={eur(r.costs_eur.repairs)} />
          <Row label="Total" value={eur(r.total_cost_eur)} strong />
        </div>
        <div className="text-xs">
          <p className="mb-1 text-[10px] uppercase tracking-wide text-slate-500">Casses simulées</p>
          {r.breakdowns.length === 0 ? (
            <p className="text-emerald-700">Aucune casse sur la durée de l&apos;ordre.</p>
          ) : (
            <ul className="space-y-0.5 text-red-700">
              {r.breakdowns.map((b, i) => (
                <li key={i}>
                  t = {b.min} min · {b.text}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Card>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="mb-2 text-sm font-semibold text-slate-900">{title}</h2>
      {children}
    </section>
  );
}

function Kpi({ label, value, tone, small }: { label: string; value: string; tone?: "warn"; small?: boolean }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5">
      <div className="text-[10px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`${small ? "text-[11px]" : "text-sm"} font-semibold tabular-nums ${tone === "warn" ? "text-amber-700" : "text-slate-900"}`}>{value}</div>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between border-t border-slate-100 py-0.5 ${strong ? "font-semibold" : ""}`}>
      <span className="text-slate-600">{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

function Slider({
  label,
  hint,
  hintTone,
  min,
  max,
  step,
  value,
  format,
  onChange,
}: {
  label: string;
  hint?: string;
  hintTone?: "warn";
  min: number;
  max: number;
  step: number;
  value: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block text-xs">
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-slate-700">{label}</span>
        <span className="tabular-nums">
          <b>{format(value)}</b>
          {hint && <span className={`ml-1.5 text-[10px] ${hintTone === "warn" ? "text-amber-700" : "text-slate-500"}`}>{hint}</span>}
        </span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-0.5 w-full accent-slate-900" />
    </label>
  );
}
