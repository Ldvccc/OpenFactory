"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import FactorySynoptic from "@/components/FactorySynoptic";
import StationPanel from "@/components/StationPanel";
import KpiBar from "@/components/KpiBar";
import DecisionPanel from "@/components/DecisionPanel";
import AgentJournal from "@/components/AgentJournal";
import StatusLegend from "@/components/StatusLegend";
import ViewErrorBoundary, { webglAvailable } from "@/components/factory3d/ViewErrorBoundary";
import { useTwin } from "@/lib/useTwin";

// three.js lit `window` : la scène n'est chargée que dans le navigateur.
const Factory3D = dynamic(() => import("@/components/factory3d/Factory3D"), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-sm text-slate-500">Chargement de la vue 3D…</div>,
});

type View = "3d" | "2d";
const VIEW_KEY = "front-viz.view";

// Vue initiale : ?view=2d|3d > préférence mémorisée > 3D si WebGL disponible.
// Lue une seule fois dans le navigateur (null au rendu serveur).
let initialViewCache: { view: View; notice: string | null } | null = null;
function readInitialView() {
  if (!initialViewCache) {
    const fromUrl = new URLSearchParams(window.location.search).get("view");
    let pref: string | null = null;
    try {
      pref = localStorage.getItem(VIEW_KEY);
    } catch {}
    const wanted: View = fromUrl === "2d" || fromUrl === "3d" ? fromUrl : pref === "2d" ? "2d" : "3d";
    initialViewCache =
      wanted === "3d" && !webglAvailable()
        ? { view: "2d", notice: "WebGL indisponible sur cette machine : affichage de la vue 2D." }
        : { view: wanted, notice: null };
  }
  return initialViewCache;
}
const noSubscribe = () => () => {};

export default function Home() {
  const { state, events, actions } = useTwin();
  const [selected, setSelected] = useState<string | null>(null);
  const initial = useSyncExternalStore(noSubscribe, readInitialView, () => null);
  const [chosenView, setView] = useState<View | null>(null);
  const [chosenNotice, setNotice] = useState<string | null | undefined>(undefined);
  const [resetKey, setResetKey] = useState(0);
  const view = chosenView ?? initial?.view ?? null;
  const notice = chosenNotice === undefined ? (initial?.notice ?? null) : chosenNotice;

  const chooseView = useCallback((v: View) => {
    setView(v);
    setNotice(null);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {}
  }, []);

  const fallbackTo2d = useCallback((reason: string) => {
    setView("2d");
    setNotice(`Rendu 3D interrompu (${reason}) : repli automatique sur la vue 2D.`);
  }, []);

  const overview = useCallback(() => {
    setSelected(null);
    setResetKey((k) => k + 1);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSelected(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const live = state?.source === "live";

  return (
    <div className="flex min-h-screen flex-col bg-slate-100 text-slate-900 lg:h-screen">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-base font-semibold leading-tight text-[#1c1de6]">
              OpenFactory
              <span className="border border-[#1c1de6]/30 px-1.5 py-0.5 font-mono text-[10px] font-normal uppercase tracking-wider">
                Open source
              </span>
            </h1>
            <p className="text-[11px] text-slate-500">Jumeau numérique · ligne d&apos;assemblage, 6 postes</p>
          </div>
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
              live ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"
            }`}
            title={
              live
                ? "Données issues du jumeau (simulation en direct)."
                : "Aucun jumeau joignable : données générées localement par le front."
            }
          >
            {live ? "● Jumeau connecté · simulation en direct" : "● Mode démo · données générées localement"}
          </span>
          <span className="text-[11px] tabular-nums text-slate-500">
            t = {state?.t ?? 0} min
            {state?.clock ? ` · ×${state.clock.speed}` : ""}
            {state?.clock?.onBreak ? " · pause équipe" : state?.paused ? " · en pause" : ""}
            {state?.scenario?.id ? ` · scénario ${state.scenario.id}${state.scenario.active ? "" : " (résolu)"}` : ""}
          </span>
          {state?.clock?.paused && state.clock.pauseReason === "auto" && (
            <span
              className="max-w-md truncate rounded-full bg-blue-100 px-2.5 py-1 text-[11px] font-medium text-blue-800"
              title={state.clock.pauseEvent ?? undefined}
            >
              ⏸ Horloge figée : l&apos;agent analyse
              {state.clock.autoResumeInS != null ? ` · reprise auto dans ${state.clock.autoResumeInS} s` : ""}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5" role="group" aria-label="Type de vue">
            {(["3d", "2d"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => chooseView(v)}
                aria-pressed={view === v}
                className={`rounded-md px-3 py-1 text-xs font-medium ${
                  view === v ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {v === "3d" ? "Vue 3D" : "Vue 2D (repli)"}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() =>
              document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()
            }
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50"
            title="Plein écran"
          >
            ⛶
          </button>
        </div>
      </header>

      <div className="px-4 pt-3">
        <KpiBar state={state} />
      </div>

      <main className="grid flex-1 grid-cols-1 gap-3 p-4 pt-3 lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_minmax(340px,420px)]">
        <div className="relative h-[60vh] min-h-[420px] overflow-hidden rounded-xl border border-slate-200 bg-white lg:h-auto">
          {view === "3d" && (
            <ViewErrorBoundary onError={fallbackTo2d}>
              <Factory3D
                state={state}
                selectedId={selected}
                onSelect={setSelected}
                resetKey={resetKey}
                onContextLost={() => fallbackTo2d("contexte WebGL perdu")}
              />
            </ViewErrorBoundary>
          )}
          {view === "2d" && (
            <div className={`h-full overflow-auto px-4 pb-4 ${notice || selected ? "pt-16" : "pt-4"}`}>
              <FactorySynoptic state={state} selectedId={selected} onSelect={setSelected} />
            </div>
          )}

          <div className="pointer-events-none absolute left-3 top-3 z-30 flex flex-col items-start gap-2">
            <div className="pointer-events-auto flex gap-2">
              {selected && (
                <button
                  type="button"
                  onClick={overview}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white shadow hover:bg-slate-700"
                >
                  ← Vue d&apos;ensemble
                </button>
              )}
              {view === "3d" && (
                <button
                  type="button"
                  onClick={() => setResetKey((k) => k + 1)}
                  className="rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-xs text-slate-700 shadow-sm hover:bg-white"
                >
                  Réinitialiser la caméra
                </button>
              )}
            </div>
            {notice && (
              <div className="pointer-events-auto max-w-md rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 shadow-sm">
                {notice}
              </div>
            )}
          </div>

          <div className="absolute bottom-3 left-3 z-30">
            <StatusLegend />
          </div>

          {selected && (
            <aside className="absolute bottom-3 right-3 top-3 z-40 w-[min(400px,calc(100%-1.5rem))] overflow-y-auto rounded-xl border border-slate-200 bg-white/97 p-4 shadow-xl backdrop-blur">
              <StationPanel
                stationId={selected}
                state={state}
                events={events}
                actions={actions}
                onClose={() => setSelected(null)}
              />
            </aside>
          )}
        </div>

        <aside className="flex min-h-[520px] flex-col gap-3 lg:min-h-0">
          <div className="max-h-[60%] shrink-0 overflow-y-auto">
            <DecisionPanel state={state} actions={actions} onFocusStation={setSelected} />
          </div>
          <AgentJournal events={events} connected={live} />
        </aside>
      </main>
    </div>
  );
}
