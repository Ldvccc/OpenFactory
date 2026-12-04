"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import LineSynoptic from "@/components/LineSynoptic";
import StationPanel from "@/components/StationPanel";
import MachinePanel from "@/components/MachinePanel";
import KpiBar from "@/components/KpiBar";
import DecisionPanel from "@/components/DecisionPanel";
import AgentJournal from "@/components/AgentJournal";
import AgentCenter from "@/components/AgentCenter";
import HardwareCard from "@/components/HardwareCard";
import StatusLegend from "@/components/StatusLegend";
import ViewErrorBoundary, { webglAvailable } from "@/components/factory3d/ViewErrorBoundary";
import { IconBuilding, IconChevronDown, IconChevronRight, IconExpand, IconFactory } from "@/components/icons";
import ExteriorOverlay from "@/components/ExteriorOverlay";
import { useTwinData } from "@/lib/TwinProvider";
import ImpactPanel from "@/components/ImpactPanel";
import { useOps } from "@/lib/useOps";
import { STATIONS } from "@/lib/stations";
import { machineLabel, machineSpec } from "@/lib/machines";

// three.js lit `window` : la scène n'est chargée que dans le navigateur.
const Factory3D = dynamic(() => import("@/components/factory3d/Factory3D"), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-sm text-slate-500">Loading the 3D view…</div>,
});

type View = "line" | "3d";
type Scene = "exterior" | "interior";
const VIEW_KEY = "front-viz.view";
const CENTER_KEY = "front-viz.supervision-open";

// Vue initiale : ?view=line|3d > préférence mémorisée > synoptique de ligne.
// Lue une seule fois dans le navigateur (null au rendu serveur).
let initialViewCache: { view: View; notice: string | null; centerOpen: boolean; scene: Scene } | null = null;
function readInitialView() {
  if (!initialViewCache) {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get("view");
    // L'app s'ouvre sur la vue extérieure ; ?scene=interior entre directement dans l'usine.
    const scene: Scene = params.get("scene") === "interior" ? "interior" : "exterior";
    let pref: string | null = null;
    let center: string | null = null;
    try {
      pref = localStorage.getItem(VIEW_KEY);
      center = localStorage.getItem(CENTER_KEY);
    } catch {}
    const wanted: View = fromUrl === "line" || fromUrl === "3d" ? fromUrl : pref === "3d" ? "3d" : "line";
    const centerOpen = center !== "0";
    initialViewCache =
      wanted === "3d" && !webglAvailable()
        ? { view: "line", notice: "WebGL is not available on this machine: showing the line synoptic.", centerOpen, scene }
        : { view: wanted, notice: null, centerOpen, scene };
  }
  return initialViewCache;
}
const noSubscribe = () => () => {};

export default function SupervisionPage() {
  const { state, raw, events, actions } = useTwinData();
  const { ops, opsEvents } = useOps();
  // Niveau de navigation : usine (rien), poste, ou machine d'un poste.
  const [nav, setNav] = useState<{ station: string | null; machine: string | null }>({ station: null, machine: null });
  const selected = nav.station;
  const selectedMachine = nav.machine;
  const initial = useSyncExternalStore(noSubscribe, readInitialView, () => null);
  const [chosenView, setView] = useState<View | null>(null);
  const [chosenNotice, setNotice] = useState<string | null | undefined>(undefined);
  const [chosenCenterOpen, setCenterOpen] = useState<boolean | null>(null);
  const [chosenScene, setScene] = useState<Scene | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const view = chosenView ?? initial?.view ?? null;
  const notice = chosenNotice === undefined ? (initial?.notice ?? null) : chosenNotice;
  const centerOpen = chosenCenterOpen ?? initial?.centerOpen ?? true;
  const scene: Scene = chosenScene ?? initial?.scene ?? "exterior";
  // La vue extérieure n'existe qu'en 3D : le repli 2D affiche toujours le synoptique.
  const exterior = view === "3d" && scene === "exterior";

  const chooseView = useCallback((v: View) => {
    setView(v);
    setNotice(null);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {}
  }, []);

  const toggleCenter = useCallback(() => {
    const next = !centerOpen;
    setCenterOpen(next);
    try {
      localStorage.setItem(CENTER_KEY, next ? "1" : "0");
    } catch {}
  }, [centerOpen]);

  const fallbackTo2d = useCallback((reason: string) => {
    setView("line");
    setNotice(`3D rendering stopped (${reason}): switched to the line synoptic.`);
  }, []);

  // Navigation usine → poste → machine.
  // Choisir un poste ou une machine (décision, agents, 2D…) fait entrer dans l'usine.
  const selectStation = useCallback((id: string | null) => {
    setNav({ station: id, machine: null });
    if (id) setScene("interior");
  }, []);
  const selectMachine = useCallback((station: string, machine: string) => {
    setNav({ station, machine });
    setScene("interior");
  }, []);
  const enterFactory = useCallback(() => {
    setNav({ station: null, machine: null });
    setScene("interior");
  }, []);
  const goExterior = useCallback(() => {
    setNav({ station: null, machine: null });
    setScene("exterior");
  }, []);
  const overview = useCallback(() => {
    selectStation(null);
    setResetKey((k) => k + 1);
  }, [selectStation]);

  useEffect(() => {
    // Échap remonte d'un niveau : machine → poste → usine.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setNav((n) => (n.machine ? { ...n, machine: null } : { station: null, machine: null }));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const live = state?.source === "live";
  const station = STATIONS.find((s) => s.id === selected) ?? null;
  const spec = selected && selectedMachine ? machineSpec(selected, selectedMachine) : undefined;

  return (
    <div className="flex min-h-full flex-col bg-[#f4f5f8] text-[#0c0c10] lg:h-full">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e6e6ea] bg-white px-4 py-2">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-base font-semibold leading-tight text-[#1c1de6]">
              OpenFactory
              <span className="border border-[#1c1de6]/30 px-1.5 py-0.5 font-mono text-[10px] font-normal uppercase tracking-wider">
                Open source
              </span>
            </h1>
            <p className="text-[11px] text-slate-500">Supervision · digital twin of the assembly line</p>
          </div>
          <span
            className={`border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide ${
              live ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-800"
            }`}
            title={live ? "Data from the twin (live simulation)." : "No twin reachable: locally generated data."}
          >
            {live ? "● Twin connected · simulation" : "● Demo mode · local data"}
          </span>
          <span
            className={`border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide ${
              ops?.reachable ? "border-indigo-200 bg-indigo-50 text-indigo-800" : "border-slate-200 bg-slate-50 text-slate-500"
            }`}
            title="Agents ops service (market, badges, tasks), port 8001"
          >
            {ops?.reachable ? "● Agents ops connected" : "○ Agents ops N/A"}
          </span>
          <span className="text-[11px] tabular-nums text-slate-500">
            t = {state?.t ?? 0} min
            {state?.clock ? ` · ×${state.clock.speed}` : ""}
            {state?.clock?.onBreak ? " · shift break" : state?.paused ? " · paused" : ""}
            {state?.scenario?.id ? ` · scenario ${state.scenario.id}${state.scenario.active ? "" : " (resolved)"}` : ""}
          </span>
          {state?.clock?.paused && state.clock.pauseReason === "auto" && (
            <span
              className="max-w-md truncate border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-800"
              title={state.clock.pauseEvent ?? undefined}
            >
              ⏸ Clock frozen: the agent is analysing
              {state.clock.autoResumeInS != null ? ` · auto resume in ${state.clock.autoResumeInS} s` : ""}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex border border-slate-200 bg-slate-50 p-0.5" role="group" aria-label="View">
            {(["line", "3d"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => chooseView(v)}
                aria-pressed={view === v}
                className={`px-3 py-1 text-xs font-medium ${view === v ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
              >
                {v === "3d" ? "3D plant" : "Line synoptic"}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())}
            className="border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
            title="Full screen"
            aria-label="Full screen"
          >
            <IconExpand />
          </button>
        </div>
      </header>

      {/* En vue ligne, les chiffres clés sont dans l'en-tête du synoptique : plus de place pour la ligne. */}
      {view !== "line" && (
        <div className="px-4 pt-3">
          <KpiBar state={state} />
        </div>
      )}

      <main className={`grid flex-1 grid-cols-1 gap-3 p-4 pt-3 ${view === "line" ? "" : "lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_minmax(340px,410px)]"}`}>
        <div className={`relative overflow-hidden border border-slate-200 bg-white lg:h-auto ${view === "line" ? "min-h-[560px]" : "h-[62vh] min-h-[440px]"}`}>
          {view === "3d" && (
            <ViewErrorBoundary onError={fallbackTo2d}>
              <Factory3D
                state={state}
                selectedId={selected}
                selectedMachine={selectedMachine}
                onSelect={selectStation}
                onSelectMachine={selectMachine}
                resetKey={resetKey}
                onContextLost={() => fallbackTo2d("WebGL context lost")}
                scene={scene}
                onEnter={enterFactory}
              />
            </ViewErrorBoundary>
          )}
          {view === "line" && (
            <LineSynoptic raw={raw} selectedId={selected} onSelect={selectStation} onSelectMachine={selectMachine} />
          )}

          {/* Fil d'Ariane : usine › poste › machine (vue 3D) */}
          <div className={`pointer-events-none absolute left-3 top-3 z-30 flex-col items-start gap-2 ${view === "3d" ? "flex" : "hidden"}`}>
            <nav className="pointer-events-auto flex items-center gap-1 border border-slate-200 bg-white/95 px-2 py-1 text-xs shadow-sm" aria-label="Breadcrumb">
              <button
                type="button"
                onClick={goExterior}
                disabled={view !== "3d"}
                title={view === "3d" ? "Back to the site exterior view" : "Exterior view is available in 3D only"}
                className={`flex items-center gap-1 disabled:cursor-not-allowed disabled:text-slate-300 ${exterior ? "font-semibold text-slate-900" : "text-[#1c1de6] hover:underline"}`}
              >
                <IconBuilding className="size-3.5" /> Exterior
              </button>
              {!exterior && (
                <>
                  <IconChevronRight className="size-3 text-slate-400" />
                  <button
                    type="button"
                    onClick={overview}
                    className={`flex items-center gap-1 ${station ? "text-[#1c1de6] hover:underline" : "font-semibold text-slate-900"}`}
                  >
                    <IconFactory className="size-3.5" /> Plant
                  </button>
                </>
              )}
              {station && (
                <>
                  <IconChevronRight className="size-3 text-slate-400" />
                  <button
                    type="button"
                    onClick={() => selectStation(station.id)}
                    className={spec ? "text-[#1c1de6] hover:underline" : "font-semibold text-slate-900"}
                  >
                    {station.order}. {station.name}
                  </button>
                </>
              )}
              {spec && (
                <>
                  <IconChevronRight className="size-3 text-slate-400" />
                  <span className="max-w-[220px] truncate font-semibold text-slate-900">{machineLabel(state, spec)}</span>
                </>
              )}
              {view === "3d" && (
                <button
                  type="button"
                  onClick={() => setResetKey((k) => k + 1)}
                  className="ml-2 border-l border-slate-200 pl-2 text-slate-500 hover:text-slate-900"
                  title="Reset the camera"
                >
                  Reframe
                </button>
              )}
            </nav>
            {notice && (
              <div className="pointer-events-auto max-w-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 shadow-sm">
                {notice}
              </div>
            )}
          </div>

          {view === "line" ? null : exterior ? (
            <ExteriorOverlay state={state} onEnter={enterFactory} />
          ) : (
            <div className="absolute bottom-3 left-3 z-30">
              <StatusLegend />
            </div>
          )}

          {selected && (
            <aside className="panel-in absolute bottom-3 right-3 top-3 z-40 w-[min(410px,calc(100%-1.5rem))] overflow-y-auto border border-slate-200 bg-white/97 p-4 shadow-xl backdrop-blur">
              {spec ? (
                <MachinePanel
                  key={`${selected}.${selectedMachine}`}
                  state={state}
                  stationId={selected}
                  machineId={selectedMachine!}
                  onBack={() => setNav((n) => ({ ...n, machine: null }))}
                  onClose={() => selectStation(null)}
                />
              ) : (
                <StationPanel
                  stationId={selected}
                  state={state}
                  events={events}
                  actions={actions}
                  onClose={() => selectStation(null)}
                  onOpenMachine={(m) => selectMachine(selected, m)}
                />
              )}
            </aside>
          )}
        </div>

        {/* Vue ligne : le synoptique prend toute la largeur, les panneaux passent dessous en trois colonnes. */}
        <aside className={view === "line" ? "grid grid-cols-1 items-start gap-3 lg:grid-cols-3" : "flex min-h-[640px] flex-col gap-3 lg:min-h-0"}>
          <div className={view === "line" ? "space-y-3" : "max-h-[40%] shrink-0 space-y-3 overflow-y-auto"}>
            <ImpactPanel state={state} onFocusStation={selectStation} />
            <DecisionPanel state={state} actions={actions} onFocusStation={selectStation} />
          </div>

          <section className={`flex flex-col border border-slate-200 bg-[#f7f8fb] ${view === "line" ? "max-h-[520px] min-h-0" : centerOpen ? "max-h-[32%] min-h-0 shrink" : "shrink-0"}`}>
            <button type="button" onClick={toggleCenter} className="flex items-center justify-between px-3 py-2 text-left" aria-expanded={centerOpen}>
              <span>
                <span className="block text-sm font-semibold text-slate-900">Supervision center</span>
                <span className="block font-mono text-[9px] uppercase tracking-wider text-slate-500">Agents A · B · C and hardware</span>
              </span>
              <IconChevronDown className={`size-4 text-slate-500 transition-transform ${centerOpen ? "" : "-rotate-90"}`} />
            </button>
            {centerOpen && (
              <div className="min-h-0 space-y-2 overflow-y-auto px-2 pb-2">
                <AgentCenter state={state} ops={ops} onOpenMachine={selectMachine} />
                <HardwareCard state={state} ops={ops} />
              </div>
            )}
          </section>

          <div className={view === "line" ? "flex h-[520px] min-h-0 flex-col" : "contents"}>
            <AgentJournal events={events} opsEvents={opsEvents} connected={live} />
          </div>
        </aside>
      </main>
    </div>
  );
}
