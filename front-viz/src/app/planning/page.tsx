"use client";

// Vue « Planification » : on décrit la production voulue dans une conversation (« 300 SUV et 200
// électriques en 1 jour »). L'agent d'optimisation raisonne, lance des simulations sur le jumeau et
// propose un réglage machine, affiché figé (lecture seule). En attendant l'agent, un assistant de
// démonstration (règles simples, sans IA) répond par les mêmes canaux. Le moteur calcule tous les chiffres.

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import AppNav from "@/components/AppNav";
import { storedHumanToken, storeHumanToken } from "@/lib/twinClient";
import {
  AssistantInfo,
  ChatMessage,
  ChatStep,
  ChatThread,
  ChatThreadSummary,
  mixFactor,
  PlanCatalog,
  PlanCompact,
  PlanParams,
  PlanResult,
  physicalValue,
  planningApi,
} from "@/lib/planning";

const noSubscribe = () => () => {};
const eur = (v: number) => `${Math.round(v).toLocaleString("fr-FR")} €`;
const hhmm = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
};
const RISK_CLASS: Record<string, string> = {
  low: "bg-emerald-100 text-emerald-800",
  medium: "bg-amber-100 text-amber-800",
  high: "bg-red-100 text-red-700",
  failure: "bg-red-600 text-white",
};
const STEP_ICON: Record<ChatStep["kind"], { icon: string; tone: string }> = {
  understand: { icon: "1", tone: "bg-slate-200 text-slate-700" },
  analysis: { icon: "≈", tone: "bg-sky-100 text-sky-800" },
  simulation: { icon: "▶", tone: "bg-violet-100 text-violet-800" },
  search: { icon: "⌕", tone: "bg-indigo-100 text-indigo-800" },
  decision: { icon: "✓", tone: "bg-emerald-100 text-emerald-800" },
  note: { icon: "…", tone: "bg-amber-100 text-amber-800" },
};
const SUGGESTIONS = [
  "300 citadines, 250 SUV et 200 électriques en 1 jour",
  "1 000 véhicules dont 40 % de SUV en 2 jours, au plus vite",
  "500 utilitaires sur 3 postes, sans heures sup",
  "600 citadines et 400 SUV en 1 jour",
];

/** Réglage affiché dans le panneau de droite : complet (proposition) ou résumé (variante). */
interface SettingView {
  key: string;
  label: string;
  params: PlanParams;
  full?: PlanResult | null;
  summary?: PlanCompact | null;
  order: ChatThread["order"];
  by: ChatMessage["author"];
}

export default function PlanningPage() {
  const storedToken = useSyncExternalStore(noSubscribe, storedHumanToken, () => "");
  const [typedToken, setToken] = useState<string | null>(null);
  const token = typedToken ?? storedToken;

  const [catalog, setCatalog] = useState<PlanCatalog | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [info, setInfo] = useState<AssistantInfo | null>(null);
  const [threads, setThreads] = useState<ChatThreadSummary[]>([]);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [thread, setThread] = useState<ChatThread | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const [now, setNow] = useState(0); // horloge du délai d'attente de l'agent, mise à jour par le polling
  const autoOpened = useRef(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  // ------------------------------------------------------------------ chargement et rafraîchissement
  const refreshThreads = useCallback(() => {
    planningApi
      .threads()
      .then((r) => {
        setThreads(r.threads);
        setInfo({ mode: r.mode, mode_label: r.mode_label, agent_timeout_s: r.agent_timeout_s });
        if (!autoOpened.current) {
          autoOpened.current = true;
          if (r.threads[0]) setThreadId((cur) => cur ?? r.threads[0].id);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    planningApi
      .catalog()
      .then(setCatalog)
      .catch((e: Error) => setLoadError(e.message));
    refreshThreads();
    const t = setInterval(refreshThreads, 5000);
    return () => clearInterval(t);
  }, [refreshThreads]);

  const busy = thread != null && thread.id === threadId && thread.status !== "answered";

  useEffect(() => {
    if (!threadId) return;
    let alive = true;
    const load = () =>
      planningApi
        .thread(threadId)
        .then((r) => alive && setThread(r.thread))
        .catch((e: Error) => alive && setError(e.message));
    load();
    if (!busy) return () => {
      alive = false;
    };
    const t = setInterval(() => {
      load();
      setNow(Date.now());
    }, 1200);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [threadId, busy]);

  const messages = useMemo(() => (thread && thread.id === threadId ? thread.messages : []), [thread, threadId]);
  const lastStepCount = messages.length ? (messages[messages.length - 1].steps?.length ?? 0) : 0;
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, lastStepCount, thread?.status]);

  // ------------------------------------------------------------------ réglage affiché à droite
  const views = useMemo(() => {
    const out: SettingView[] = [];
    if (!thread || thread.id !== threadId) return out;
    for (const m of thread.messages) {
      if (m.role !== "assistant") continue;
      if (m.proposal) {
        out.push({ key: `${m.id}:best`, label: m.proposal.label ?? "Réglage proposé", params: m.proposal.params, full: m.proposal, order: m.proposal.order, by: m.author });
      }
      (m.alternatives ?? []).forEach((a, i) =>
        out.push({ key: `${m.id}:alt${i}`, label: a.label ?? `Variante ${i + 1}`, params: a.params, summary: a, order: m.proposal?.order ?? thread.order, by: m.author }),
      );
    }
    return out;
  }, [thread, threadId]);
  const latestBest = [...views].reverse().find((v) => v.full);
  const shown = views.find((v) => v.key === pickedKey) ?? latestBest ?? null;

  // ------------------------------------------------------------------ actions
  const send = async (text: string) => {
    const t = text.trim();
    if (!t || sending) return;
    if (!token) {
      setError("Saisissez le jeton humain (en haut à droite) pour écrire à l'assistant.");
      return;
    }
    setSending(true);
    setError(null);
    try {
      const r = await planningApi.send(t, token, threadId);
      setDraft("");
      setThread(r.thread);
      setThreadId(r.thread.id);
      setPickedKey(null);
      setNow(Date.now());
      refreshThreads();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  };

  const fallback = async () => {
    if (!threadId || !token) return;
    try {
      const r = await planningApi.fallback(threadId, token);
      setThread(r.thread);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const newConversation = () => {
    setThreadId(null);
    setThread(null);
    setPickedKey(null);
    setError(null);
    setDraft("");
  };

  const lastUser = [...messages].reverse().find((m) => m.role === "user");
  const waitingS = thread?.status === "waiting" && lastUser ? Math.max(0, (now - new Date(lastUser.at).getTime()) / 1000) : 0;
  const canFallback = thread?.status === "waiting" && info != null && waitingS >= info.agent_timeout_s;

  return (
    <div className="flex h-screen flex-col bg-slate-100 text-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2">
        <div>
          <h1 className="text-sm font-semibold">Planification de production</h1>
          <p className="text-[11px] text-slate-500">
            Décrivez la production voulue : l&apos;agent raisonne, simule sur le jumeau et propose le réglage des machines. L&apos;usine réelle ne
            change pas.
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

      <main className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,1fr)_380px]">
        {/* ---------------------------------------------------------------- conversations */}
        <aside className="hidden min-h-0 flex-col border-r border-slate-200 bg-white lg:flex">
          <div className="p-3">
            <button
              type="button"
              onClick={newConversation}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-left text-xs font-medium hover:bg-slate-50"
            >
              + Nouvelle conversation
            </button>
          </div>
          <nav className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-2">
            {threads.length === 0 && <p className="px-2 text-[11px] text-slate-400">Aucune conversation.</p>}
            {threads.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setThreadId(t.id);
                  setPickedKey(null);
                  setError(null);
                }}
                className={`block w-full rounded-lg px-2 py-1.5 text-left ${t.id === threadId ? "bg-slate-100" : "hover:bg-slate-50"}`}
              >
                <span className="flex items-center gap-1.5">
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${t.status === "answered" ? "bg-slate-300" : t.status === "working" ? "animate-pulse bg-blue-600" : "bg-amber-500"}`}
                  />
                  <span className="truncate text-xs font-medium text-slate-800">{t.title}</span>
                </span>
                <span className="mt-0.5 block truncate pl-3 text-[10px] text-slate-500">{t.status === "answered" ? t.last_text.replace(/\*\*/g, "") : t.status_label}</span>
              </button>
            ))}
          </nav>
          {info && <ModeBadge info={info} />}
        </aside>

        {/* ---------------------------------------------------------------- chat */}
        <section className="flex min-h-0 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto max-w-3xl space-y-5 px-4 py-6">
              {messages.length === 0 && <EmptyState catalog={catalog} onPick={(s) => setDraft(s)} />}
              {messages.map((m, i) =>
                m.role === "user" ? (
                  <UserBubble key={m.id} m={m} />
                ) : (
                  <AssistantMessage
                    key={m.id}
                    m={m}
                    catalog={catalog}
                    latest={i === messages.length - 1}
                    shownKey={shown?.key ?? null}
                    onShow={setPickedKey}
                  />
                ),
              )}
              {thread?.status === "waiting" && thread.id === threadId && (
                <div className="flex items-start gap-3">
                  <Avatar author={thread.handler === "builtin" ? "builtin" : "agent"} />
                  <div className="rounded-2xl rounded-tl-sm bg-white px-4 py-3 text-xs text-slate-600 shadow-sm">
                    <Dots /> {thread.handler === "builtin" ? "L'assistant prend la demande…" : "En attente de l'agent d'optimisation…"}
                    {canFallback && (
                      <div className="mt-2 border-t border-slate-100 pt-2">
                        <p className="text-[11px] text-slate-500">L&apos;agent ne répond pas ({Math.round(waitingS)} s).</p>
                        <button type="button" onClick={fallback} className="mt-1 text-[11px] font-medium text-blue-700 hover:underline">
                          Laisser l&apos;assistant de démonstration répondre
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          </div>

          {/* saisie */}
          <div className="border-t border-slate-200 bg-white px-4 py-3">
            <div className="mx-auto max-w-3xl">
              {error && <p className="mb-2 rounded-md bg-red-50 px-2 py-1 text-xs text-red-700">{error}</p>}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  send(draft);
                }}
                className="flex items-end gap-2 rounded-2xl border border-slate-300 bg-white px-3 py-2 focus-within:border-slate-500"
              >
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      send(draft);
                    }
                  }}
                  rows={Math.min(5, Math.max(1, draft.split("\n").length))}
                  maxLength={2000}
                  placeholder={
                    threadId ? "Affinez : « et en 2 jours ? », « sans heures sup », « ajoute 100 utilitaires »…" : "Décrivez la production voulue : modèles, quantités, délai…"
                  }
                  className="max-h-40 min-h-[1.5rem] flex-1 resize-none bg-transparent text-sm outline-none placeholder:text-slate-400"
                  aria-label="Message à l'assistant de planification"
                />
                <button
                  type="submit"
                  disabled={sending || busy || !draft.trim()}
                  className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-40"
                >
                  {sending ? "Envoi…" : busy ? "Réflexion…" : "Envoyer"}
                </button>
              </form>
              <p className="mt-1 text-[10px] text-slate-400">
                Entrée pour envoyer, Maj+Entrée pour aller à la ligne. Chaque simulation est jouée par le moteur sur une usine neuve.
              </p>
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------------------- réglage figé */}
        <aside className="hidden min-h-0 overflow-y-auto border-l border-slate-200 bg-white xl:block">
          {catalog ? <SettingsPanel catalog={catalog} view={shown} views={views} onPick={setPickedKey} /> : <p className="p-4 text-xs text-slate-400">Chargement…</p>}
        </aside>
      </main>
    </div>
  );
}

// ==================================================================== composants du fil
function ModeBadge({ info }: { info: AssistantInfo }) {
  const agent = info.mode === "agent";
  return (
    <div className="border-t border-slate-200 p-3 text-[10px] leading-snug text-slate-500">
      <span className={`mb-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${agent ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
        <span className={`h-1.5 w-1.5 rounded-full ${agent ? "bg-emerald-600" : "bg-amber-500"}`} />
        {agent ? "Agent d'optimisation" : "Mode démonstration"}
      </span>
      <p>
        {agent
          ? "Les demandes réveillent l'agent OpenClaw, qui simule sur le jumeau et répond ici."
          : "Assistant à règles simples, sans IA. L'agent d'optimisation le remplacera par les mêmes canaux (outils MCP planning_*)."}
      </p>
    </div>
  );
}

function EmptyState({ catalog, onPick }: { catalog: PlanCatalog | null; onPick: (s: string) => void }) {
  return (
    <div className="pt-10 text-center">
      <h2 className="text-xl font-semibold text-slate-900">Quelle production voulez-vous ?</h2>
      <p className="mx-auto mt-2 max-w-lg text-sm text-slate-500">
        Donnez les modèles, les quantités et le délai. L&apos;agent analyse le mix, lance des simulations et vous propose le réglage des machines,
        chiffré par le jumeau.
      </p>
      <div className="mx-auto mt-6 grid max-w-2xl gap-2 sm:grid-cols-2">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onPick(s)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left text-xs text-slate-700 shadow-sm hover:border-slate-400"
          >
            {s}
          </button>
        ))}
      </div>
      {catalog && (
        <p className="mt-6 text-[11px] text-slate-400">
          Modèles : {catalog.models.map((m) => m.label).join(" · ")} — délai jusqu&apos;à {catalog.calendar.max_days} jours, {catalog.calendar.shifts_per_day}{" "}
          postes de {catalog.calendar.shift_min / 60} h par jour par défaut.
        </p>
      )}
    </div>
  );
}

function UserBubble({ m }: { m: ChatMessage }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[80%] rounded-2xl rounded-tr-sm bg-slate-900 px-4 py-2.5 text-sm whitespace-pre-wrap text-white">
        {m.text}
        <div className="mt-1 text-right text-[10px] text-slate-400">{hhmm(m.at)}</div>
      </div>
    </div>
  );
}

function Avatar({ author }: { author: ChatMessage["author"] }) {
  const agent = author === "agent";
  return (
    <div
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${agent ? "bg-blue-700 text-white" : "bg-amber-100 text-amber-800"}`}
      title={agent ? "Agent d'optimisation" : "Assistant de démonstration"}
    >
      {agent ? "IA" : "D"}
    </div>
  );
}

function Dots() {
  return (
    <span className="mr-1 inline-flex gap-0.5 align-middle">
      {[0, 150, 300].map((d) => (
        <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" style={{ animationDelay: `${d}ms` }} />
      ))}
    </span>
  );
}

function AssistantMessage({
  m,
  catalog,
  latest,
  shownKey,
  onShow,
}: {
  m: ChatMessage;
  catalog: PlanCatalog | null;
  latest: boolean;
  shownKey: string | null;
  onShow: (k: string) => void;
}) {
  const [open, setOpen] = useState<boolean | null>(null);
  const steps = m.steps ?? [];
  const expanded = open ?? (!m.done || latest);
  const stationName = (id: string) => catalog?.stations.find((s) => s.id === id)?.name ?? id;
  return (
    <div className="flex items-start gap-3">
      <Avatar author={m.author} />
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-baseline gap-2 text-[11px]">
          <b className="text-slate-800">{m.author === "agent" ? "Agent d'optimisation" : m.author === "builtin" ? "Assistant de démonstration" : "Humain"}</b>
          <span className="text-slate-400">{hhmm(m.at)}</span>
        </div>

        {steps.length > 0 && (
          <div className="mb-2 rounded-xl border border-slate-200 bg-slate-50">
            <button type="button" onClick={() => setOpen(!expanded)} className="flex w-full items-center justify-between px-3 py-2 text-left text-[11px] text-slate-600">
              <span>
                {!m.done && <Dots />}
                Raisonnement · {steps.length} étape{steps.length > 1 ? "s" : ""}
                {steps.filter((s) => s.kind === "simulation" || s.kind === "search").length > 0 &&
                  ` · ${steps.reduce((a, s) => a + (s.kind === "search" ? (s.result?.evaluated ?? 0) : s.kind === "simulation" ? 1 : 0), 0)} simulations`}
              </span>
              <span className="text-slate-400">{expanded ? "▾" : "▸"}</span>
            </button>
            {expanded && (
              <ol className="space-y-2 border-t border-slate-200 px-3 py-2">
                {steps.map((s, i) => (
                  <li key={i} className="flex gap-2">
                    <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${STEP_ICON[s.kind]?.tone ?? STEP_ICON.note.tone}`}>
                      {STEP_ICON[s.kind]?.icon ?? "•"}
                    </span>
                    <div className="min-w-0 text-xs">
                      <p className="font-medium text-slate-800">{s.title}</p>
                      <p className="text-slate-600">{s.text}</p>
                      {s.result?.top && s.result.top.length > 0 && (
                        <ul className="mt-1 space-y-0.5">
                          {s.result.top.map((r, k) => (
                            <li key={k} className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                              <span className="text-slate-400">{k + 1}.</span> {r.label}
                              <ResultChips r={r} stationName={stationName} />
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}

        {m.text ? (
          <div className="rounded-2xl rounded-tl-sm bg-white px-4 py-3 text-sm text-slate-800 shadow-sm">
            <RichText text={m.text} />
          </div>
        ) : (
          !m.done && (
            <p className="text-xs text-slate-500">
              <Dots /> Réflexion en cours…
            </p>
          )
        )}

        {m.proposal && (
          <button
            type="button"
            onClick={() => onShow(`${m.id}:best`)}
            className={`mt-2 w-full rounded-xl border px-3 py-2.5 text-left transition ${shownKey === `${m.id}:best` ? "border-blue-600 bg-blue-50" : "border-slate-200 bg-white hover:border-slate-400"}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900">
                <span className="mr-1.5 rounded bg-blue-700 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-white">Réglage proposé</span>
                {m.proposal.label}
              </span>
              <span className="text-[11px] text-blue-700">Voir le réglage machine →</span>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
              <ResultChips r={m.proposal} stationName={stationName} />
            </div>
          </button>
        )}

        {(m.alternatives?.length ?? 0) > 0 && (
          <div className="mt-2 rounded-xl border border-slate-200 bg-white">
            <p className="px-3 pt-2 text-[10px] uppercase tracking-wide text-slate-500">Autres réglages simulés</p>
            <ul className="divide-y divide-slate-100">
              {m.alternatives!.map((a, i) => (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => onShow(`${m.id}:alt${i}`)}
                    className={`flex w-full flex-wrap items-center gap-1.5 px-3 py-1.5 text-left text-[11px] ${shownKey === `${m.id}:alt${i}` ? "bg-blue-50" : "hover:bg-slate-50"}`}
                  >
                    <span className="mr-1 text-slate-700">{a.label}</span>
                    <ResultChips r={a} stationName={stationName} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

function ResultChips({ r, stationName }: { r: Partial<PlanCompact>; stationName: (id: string) => string }) {
  if (r.feasible === undefined) return null;
  return (
    <>
      {r.feasible ? (
        <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700">{r.on_time_without_overtime === false ? "délai tenu (heures sup)" : "délai tenu"}</span>
      ) : (
        <span className="rounded bg-red-50 px-1.5 py-0.5 font-semibold text-red-700">manque {Math.round(r.shortfall_veh ?? 0)} véh</span>
      )}
      {r.completion && (
        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">
          fin J{r.completion.day} P{r.completion.shift} {fmtHM(r.completion.minute_in_shift)}
        </span>
      )}
      {r.risk && <span className={`rounded px-1.5 py-0.5 font-semibold ${RISK_CLASS[r.risk]}`}>risque {r.risk_label}</span>}
      {r.breakdowns && r.breakdowns.length > 0 && (
        <span className="rounded bg-red-50 px-1.5 py-0.5 text-red-700">casse {stationName(r.breakdowns[0].station)}</span>
      )}
      {r.total_cost_eur !== undefined && <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium tabular-nums text-slate-700">{eur(r.total_cost_eur)}</span>}
    </>
  );
}

/** Mise en forme légère des réponses : paragraphes, listes « - », **gras**. */
function RichText({ text }: { text: string }) {
  const blocks: { list: boolean; lines: string[] }[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();
    const isItem = /^\s*[-•]\s+/.test(line);
    if (!line.trim()) {
      blocks.push({ list: false, lines: [] });
      continue;
    }
    const last = blocks[blocks.length - 1];
    const content = isItem ? line.replace(/^\s*[-•]\s+/, "") : line;
    if (last && last.list === isItem && last.lines.length) last.lines.push(content);
    else blocks.push({ list: isItem, lines: [content] });
  }
  const inline = (s: string) =>
    s.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
      part.startsWith("**") && part.endsWith("**") ? (
        <strong key={i} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      ) : (
        <span key={i}>{part}</span>
      ),
    );
  return (
    <div className="space-y-2 leading-relaxed">
      {blocks
        .filter((b) => b.lines.length)
        .map((b, i) =>
          b.list ? (
            <ul key={i} className="list-disc space-y-0.5 pl-5">
              {b.lines.map((l, k) => (
                <li key={k}>{inline(l)}</li>
              ))}
            </ul>
          ) : (
            <p key={i}>{b.lines.map((l, k) => (
              <span key={k}>
                {k > 0 && <br />}
                {inline(l)}
              </span>
            ))}</p>
          ),
        )}
    </div>
  );
}

function fmtHM(min: number) {
  return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}`;
}

// ==================================================================== réglage machine figé
function SettingsPanel({
  catalog,
  view,
  views,
  onPick,
}: {
  catalog: PlanCatalog;
  view: SettingView | null;
  views: SettingView[];
  onPick: (k: string) => void;
}) {
  const params: PlanParams = view?.params ?? { rate_increase_pct: 0, overtime_min: 0, station_speed_pct: {} };
  const full = view?.full ?? null;
  const res: Partial<PlanCompact> | null = full ?? view?.summary ?? null;
  const lines = view?.order?.lines ?? [];
  const lineRate = catalog.base_rate_vph * (1 + params.rate_increase_pct / 100);
  const bestViews = views.filter((v) => v.full);

  return (
    <div className="space-y-4 p-4">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Réglage des machines</h2>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600" title="Le réglage est choisi par l'agent : il n'est pas modifiable à la main.">
            🔒 figé
          </span>
        </div>
        {view ? (
          <p className="mt-1 text-xs text-slate-600">
            <b>{view.label}</b> — {view.full ? "proposé" : "variante simulée"} par {view.by === "agent" ? "l'agent d'optimisation" : "l'assistant de démonstration"}.
          </p>
        ) : (
          <p className="mt-1 text-xs text-slate-500">Réglage nominal. Décrivez une production : le réglage proposé par l&apos;agent s&apos;affichera ici.</p>
        )}
        {bestViews.length > 1 && (
          <select
            value={view?.key ?? ""}
            onChange={(e) => onPick(e.target.value)}
            className="mt-2 w-full rounded-md border border-slate-300 px-2 py-1 text-xs"
            aria-label="Réglage affiché"
          >
            {views.map((v) => (
              <option key={v.key} value={v.key}>
                {v.full ? "★ " : "   "}
                {v.label}
              </option>
            ))}
          </select>
        )}
      </div>

      {res && (
        <div className="grid grid-cols-2 gap-2">
          <Kpi label="Délai" value={res.feasible ? (res.on_time_without_overtime === false ? "tenu (h. sup)" : "tenu") : `manque ${Math.round(res.shortfall_veh ?? 0)}`} tone={res.feasible ? "ok" : "bad"} />
          <Kpi label="Fin" value={res.completion ? `J${res.completion.day} P${res.completion.shift} ${fmtHM(res.completion.minute_in_shift)}` : "—"} />
          <Kpi label="Risque" value={res.risk_label ?? "—"} tone={res.risk === "low" ? "ok" : res.risk === "medium" ? undefined : "bad"} />
          <Kpi label="Coût total" value={res.total_cost_eur !== undefined ? eur(res.total_cost_eur) : "—"} />
        </div>
      )}

      <div>
        <p className="mb-1 text-[10px] uppercase tracking-wide text-slate-500">Ligne</p>
        <Fixed label={catalog.levers.rate_increase_pct.label} value={`${params.rate_increase_pct >= 0 ? "+" : ""}${params.rate_increase_pct} %`} hint={`${lineRate.toFixed(1)} véh/h`} />
        <Fixed label={catalog.levers.overtime_min.label} value={`${params.overtime_min} min`} hint={full ? `${full.overtime_used_min} min utilisées` : undefined} />
      </div>

      <div>
        <p className="mb-1 text-[10px] uppercase tracking-wide text-slate-500">Machines</p>
        <ul className="space-y-2.5">
          {catalog.stations.map((s) => {
            const pct = params.station_speed_pct[s.id] ?? 100;
            const st = full?.stations.find((x) => x.id === s.id);
            const cap = st?.effective_capacity_vph ?? (s.capacity_vph * pct) / 100 / (lines.length ? mixFactor(catalog.models, lines, s.id) : 1);
            const pos = ((pct - s.min) / (s.max - s.min)) * 100;
            const nominalPos = ((100 - s.min) / (s.max - s.min)) * 100;
            const isBottleneck = full?.bottleneck === s.id;
            return (
              <li key={s.id} className={`rounded-lg border px-2.5 py-2 ${isBottleneck ? "border-amber-300 bg-amber-50" : "border-slate-200"}`} title={s.limit ? `Limite : ${s.limit}` : undefined}>
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-800">
                    {s.name}
                    {isBottleneck && <span className="ml-1 text-[10px] font-semibold text-amber-700">goulot</span>}
                  </span>
                  <span className={`tabular-nums ${pct !== 100 ? "font-semibold text-blue-700" : "text-slate-500"}`}>{pct} %</span>
                </div>
                <div className="mt-0.5 flex items-baseline justify-between gap-2 text-[11px] text-slate-600">
                  <span>{s.parameter}</span>
                  <span className="tabular-nums">
                    <b className="text-slate-900">{physicalValue(s, pct)}</b> {s.unit}
                    {pct !== 100 && <span className="text-slate-400"> (nominal {s.nominal})</span>}
                  </span>
                </div>
                {/* jauge figée : bornes autorisées, nominal, réglage */}
                <div className="relative mt-1.5 h-1.5 rounded-full bg-slate-200" aria-hidden>
                  <div className="absolute top-[-2px] h-2.5 w-px bg-slate-400" style={{ left: `${nominalPos}%` }} />
                  <div className={`absolute top-[-3px] h-3 w-3 -translate-x-1/2 rounded-full border-2 border-white ${pct !== 100 ? "bg-blue-700" : "bg-slate-500"}`} style={{ left: `${pos}%` }} />
                </div>
                <div className="mt-0.5 flex justify-between text-[9px] text-slate-400">
                  <span>{s.min} %</span>
                  <span>{s.max} %</span>
                </div>
                <div className="mt-1 flex flex-wrap gap-x-3 text-[10px] text-slate-500">
                  <span>capacité {cap.toFixed(1)} véh/h</span>
                  {st && <span>utilisation {Math.round(st.utilization_pct)} %</span>}
                  {st && (
                    <span className={st.damage_peak >= 0.8 ? "font-semibold text-red-600" : st.damage_peak >= 0.4 ? "text-amber-700" : ""}>
                      usure pic {Math.round(st.damage_peak * 100)} %
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {full && (
        <div className="text-xs">
          <p className="mb-1 text-[10px] uppercase tracking-wide text-slate-500">Coûts simulés</p>
          <Row label="Heures supplémentaires" value={`${eur(full.costs_eur.overtime)}`} />
          <Row label="Pénalités de retard" value={eur(full.costs_eur.late_penalty)} />
          <Row label={`Retouches (FPY ${full.first_pass_yield_pct.toFixed(1)} %)`} value={eur(full.costs_eur.rework)} />
          <Row label={`Réparations (${full.breakdowns.length} casse${full.breakdowns.length > 1 ? "s" : ""})`} value={eur(full.costs_eur.repairs)} />
          <Row label="Total" value={eur(full.total_cost_eur)} strong />
          <p className="mt-2 text-[11px] text-slate-500">Goulot : {full.bottleneck_note}.</p>
        </div>
      )}

      <p className="rounded-lg bg-slate-50 px-2.5 py-2 text-[10px] leading-snug text-slate-500">
        Réglage choisi par l&apos;agent et chiffré par le jumeau, en lecture seule. L&apos;appliquer à l&apos;usine réelle passera par la validation humaine
        (à venir). {catalog.note}
      </p>
    </div>
  );
}

function Kpi({ label, value, tone }: { label: string; value: string; tone?: "ok" | "bad" }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5">
      <div className="text-[10px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`text-sm font-semibold tabular-nums ${tone === "ok" ? "text-emerald-700" : tone === "bad" ? "text-red-600" : "text-slate-900"}`}>{value}</div>
    </div>
  );
}

function Fixed({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-t border-slate-100 py-1 text-xs">
      <span className="text-slate-600">{label}</span>
      <span className="tabular-nums">
        <b>{value}</b>
        {hint && <span className="ml-1.5 text-[10px] text-slate-500">{hint}</span>}
      </span>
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
