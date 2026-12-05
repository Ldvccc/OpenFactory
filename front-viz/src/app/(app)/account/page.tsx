"use client";

// Settings. Six sections, each control either changes something real (browser preferences) or shows a
// real state read from the servers. Server-controlled values are read-only. Nothing secret is shown.

import { useEffect, useState, type ReactNode } from "react";
import pkg from "../../../../package.json";
import { COMPANY } from "@/components/shell/nav";
import { PixelIcon, type PixelIconName } from "@/components/shell/Pixel";
import { toggleTheme, useDarkTheme } from "@/components/shell/ThemeToggle";
import { Button, Card, Chip, PageHeader, Switch } from "@/components/ui";
import { useTwinData } from "@/lib/TwinProvider";
import { twinApi } from "@/lib/twinClient";
import { useOps } from "@/lib/useOps";

const SOUND_KEY = "of.alarms.sound";
const COUNTER_KEY = "of.alarms.counter"; // read by the sidebar; "0" hides the unacknowledged counter
const COLLAPSE_KEY = "of.sidebar.collapsed";
const TOKEN_KEY = "openfactory.humanToken"; // same key as src/lib/twinClient.ts (session storage)
const REPO_URL = "https://github.com/Ldvccc/OpenFactory";

const SECTIONS: { id: string; label: string; icon: PixelIconName }[] = [
  { id: "general", label: "General", icon: "settings" },
  { id: "notifications", label: "Notifications", icon: "bell" },
  { id: "appearance", label: "Appearance", icon: "supervision" },
  { id: "connections", label: "Connections", icon: "plug" },
  { id: "security", label: "Security", icon: "check" },
  { id: "system", label: "System information", icon: "info" },
];

type Conn = "connected" | "disconnected" | "connecting" | "unavailable" | "stale";
const CONN: Record<Conn, { label: string; tone: "ok" | "bad" | "neutral" | "warn"; dot: string }> = {
  connected: { label: "Connected", tone: "ok", dot: "bg-emerald-500" },
  stale: { label: "Connected · data frozen", tone: "warn", dot: "bg-amber-500" },
  disconnected: { label: "Disconnected", tone: "bad", dot: "bg-red-500" },
  connecting: { label: "Connecting…", tone: "neutral", dot: "bg-slate-400 animate-pulse" },
  unavailable: { label: "Unavailable", tone: "neutral", dot: "bg-slate-300" },
};

function ConnChip({ state }: { state: Conn }) {
  const c = CONN[state];
  return (
    <Chip tone={c.tone}>
      <span className={`size-1.5 ${c.dot}`} />
      {c.label}
    </Chip>
  );
}

/** One setting: title and explanation on the left, its control or value on the right. */
function Setting({ title, help, children }: { title: string; help?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line/70 py-3.5 first:pt-0 last:border-0 last:pb-0">
      <div className="min-w-0 max-w-[54ch] flex-1">
        <p className="text-[14px] text-ink">{title}</p>
        {help && <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{help}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </div>
  );
}

function Section({ id, title, description, children }: { id: string; title: string; description: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6">
      <h2 className="text-[16px] font-medium leading-tight">{title}</h2>
      <p className="mb-3 mt-1 text-[12px] text-muted">{description}</p>
      {children}
    </section>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <>
      <span className="w-7 text-right font-mono text-[11px] text-muted">{checked ? "On" : "Off"}</span>
      <Switch label={label} checked={checked} onChange={onChange} />
    </>
  );
}

const readFlag = (key: string, fallback: boolean) => {
  try {
    const v = localStorage.getItem(key);
    return v == null ? fallback : v === "1";
  } catch {
    return fallback;
  }
};
const saveFlag = (key: string, on: boolean) => {
  try {
    localStorage.setItem(key, on ? "1" : "0");
  } catch {}
  window.dispatchEvent(new Event("of-prefs"));
};

export default function SettingsPage() {
  const { state, raw, link } = useTwinData();
  const { ops } = useOps();
  const dark = useDarkTheme();
  const [sound, setSound] = useState(false);
  const [counter, setCounter] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [browserToken, setBrowserToken] = useState(false);
  const [serverToken, setServerToken] = useState<boolean | null>(null);
  const [gateway, setGateway] = useState<{ ok: boolean; copilot: boolean } | null>(null);
  const [twinVersion, setTwinVersion] = useState<{ api: string; version: string } | null>(null);

  useEffect(() => {
    const read = () => {
      setSound(readFlag(SOUND_KEY, false));
      setCounter(readFlag(COUNTER_KEY, true));
      setCollapsed(readFlag(COLLAPSE_KEY, false));
      try {
        setBrowserToken(!!sessionStorage.getItem(TOKEN_KEY));
      } catch {}
    };
    const first = setTimeout(read, 0);
    window.addEventListener("focus", read);
    window.addEventListener("of-sidebar", read);
    window.addEventListener("of-prefs", read);
    return () => {
      clearTimeout(first);
      window.removeEventListener("focus", read);
      window.removeEventListener("of-sidebar", read);
      window.removeEventListener("of-prefs", read);
    };
  }, []);

  // Server states: probed on load and every 10 s (real answers only, never assumed).
  useEffect(() => {
    let alive = true;
    const probe = () => {
      fetch("/api/gateway", { cache: "no-store" })
        .then((r) => r.json())
        .then((g) => alive && setGateway({ ok: !!g.ok, copilot: !!g.copilot }))
        .catch(() => alive && setGateway({ ok: false, copilot: false }));
      fetch("/api/human/status", { cache: "no-store" })
        .then((r) => r.json())
        .then((h) => alive && setServerToken(!!h.serverToken))
        .catch(() => alive && setServerToken(null));
      twinApi<{ api?: string; version?: string }>("/health")
        .then((h) => alive && setTwinVersion(h.api ? { api: h.api, version: h.version ?? "" } : null))
        .catch(() => alive && setTwinVersion(null));
    };
    probe();
    const id = setInterval(probe, 10_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  const forgetToken = () => {
    try {
      sessionStorage.removeItem(TOKEN_KEY);
    } catch {}
    setBrowserToken(false);
  };

  const live = state?.source === "live";
  const clock = state?.clock;
  const twin: Conn =
    link.status === "live" ? "connected" : link.status === "stale" ? "stale" : link.status === "connecting" && !state ? "connecting" : "disconnected";
  const gw: Conn = gateway == null ? "connecting" : gateway.ok ? "connected" : "disconnected";
  const agents: Conn = gateway == null ? "connecting" : !gateway.copilot ? "unavailable" : gateway.ok ? "connected" : "disconnected";
  const opsConn: Conn = ops == null ? "connecting" : ops.reachable ? "connected" : "disconnected";
  const authorized = serverToken === true || browserToken;

  return (
    <div className="pb-12">
      <PageHeader eyebrow="OpenFactory" title="Settings">
        <p className="max-w-md text-right text-[12px] text-muted">Preferences are saved in this browser. Server values are read-only.</p>
      </PageHeader>

      <div className="grid grid-cols-1 gap-8 px-8 lg:grid-cols-[196px_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="lg:sticky lg:top-6 lg:self-start">
          <ul className="flex flex-wrap gap-1 lg:flex-col lg:gap-0 lg:border-l lg:border-line">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  className="-ml-px flex items-center gap-2.5 border border-line px-3 py-1.5 text-[13px] text-ink-soft hover:text-ink lg:border-0 lg:border-l lg:border-transparent lg:py-2 lg:hover:border-acid"
                >
                  <PixelIcon name={s.icon} size={11} className="text-muted" />
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex min-w-0 max-w-4xl flex-col gap-10">
          <Section id="general" title="General" description="The plant shown in the app, and the simulation it runs on.">
            <div className="flex flex-col gap-4">
              <Card title="Plant">
                <Setting title="Plant name" help="Set on the server (NEXT_PUBLIC_COMPANY_NAME).">
                  <Chip>{COMPANY}</Chip>
                </Setting>
                <Setting title="Interface language" help="The web app is in English. Agents answer in the language of your question.">
                  <Chip>English</Chip>
                </Setting>
              </Card>
              <Card title="Live simulation · read-only">
                <Setting title="Simulated time" help="Minute of the current shift. A new shift starts automatically when one ends.">
                  <Chip>{live && state ? `T+${String(state.t).padStart(3, "0")} / ${raw?.clock?.shift_duration_min ?? 480} min` : "Not available"}</Chip>
                </Setting>
                <Setting title="Simulation speed" help="Simulated minutes per real minute. Changed from the Console by the on-call operator.">
                  <Chip>{live ? `×${clock?.speed ?? 1}` : "Not available"}</Chip>
                </Setting>
                <Setting title="Clock" help="The clock freezes on its own while an agent analyses an alarm, then resumes.">
                  <Chip tone={!live ? "neutral" : clock?.paused ? "warn" : "ok"}>
                    {!live ? "Not available" : clock?.paused ? (clock.pauseReason === "auto" ? "Frozen · agent analysing" : "Paused") : "Running"}
                  </Chip>
                </Setting>
              </Card>
            </div>
          </Section>

          <Section id="notifications" title="Notifications" description="How the app gets your attention when something goes wrong.">
            <Card>
              <Setting title="Sound for critical alarms" help="A short beep for each new critical alarm, while the Alarms page is open.">
                <Toggle
                  label="Sound for critical alarms"
                  checked={sound}
                  onChange={(on) => {
                    setSound(on);
                    saveFlag(SOUND_KEY, on);
                  }}
                />
              </Setting>
              <Setting title="Alarm counter in the menu" help="Number of alarms nobody has acknowledged yet, next to Alarms. It flashes red during a critical alarm.">
                <Toggle
                  label="Alarm counter in the menu"
                  checked={counter}
                  onChange={(on) => {
                    setCounter(on);
                    saveFlag(COUNTER_KEY, on);
                  }}
                />
              </Setting>
            </Card>
          </Section>

          <Section id="appearance" title="Appearance" description="Theme and layout of the interface.">
            <Card>
              <Setting title="Theme" help="Also available from the top bar.">
                <div className="inline-flex border border-line bg-paper p-0.5" role="group" aria-label="Theme">
                  {([["Light", false], ["Dark", true]] as const).map(([label, isDark]) => (
                    <button
                      key={label}
                      type="button"
                      aria-pressed={dark === isDark}
                      onClick={() => dark !== isDark && toggleTheme()}
                      className={`px-3 py-1 text-[13px] ${dark === isDark ? "bg-white font-medium text-ink shadow-sm" : "text-muted hover:text-ink"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </Setting>
              <Setting title="Compact menu" help="Icons only in the side menu, more room for the line.">
                <Toggle
                  label="Compact menu"
                  checked={collapsed}
                  onChange={(on) => {
                    setCollapsed(on);
                    saveFlag(COLLAPSE_KEY, on);
                    window.dispatchEvent(new Event("of-sidebar"));
                  }}
                />
              </Setting>
            </Card>
          </Section>

          <Section id="connections" title="Connections" description="Live state of each service, checked every few seconds. Read-only.">
            <Card>
              <Setting title="Digital twin" help="Simulation engine. The app reads it through its own server; nothing is shown when it does not answer.">
                <ConnChip state={twin} />
              </Setting>
              <Setting title="OpenClaw gateway" help="Runs the agents on this machine (default port 18789).">
                <ConnChip state={gw} />
              </Setting>
              <Setting
                title="Agents in the Chat"
                help={agents === "unavailable" ? "Turned off on the server: set OPENCLAW_COPILOT=1 in front-viz/.env.local." : "The Chat sends questions to the OpenClaw agents through the gateway."}
              >
                <ConnChip state={agents} />
              </Setting>
              <Setting title="Agents ops service" help="Badges, instructions and agent memory (agents/ops, port 8001).">
                <ConnChip state={opsConn} />
              </Setting>
            </Card>
          </Section>

          <Section id="security" title="Security" description="Who may do what. No token or key is ever shown here.">
            <div className="flex flex-col gap-4">
              <Card>
                <Setting title="Human authorization" help="Needed to approve or reject a decision, acknowledge an alarm, inject a fault or control the clock.">
                  <Chip tone={authorized ? "ok" : "warn"}>{authorized ? "Active" : "Not active"}</Chip>
                </Setting>
                <Setting
                  title="Human token on the server"
                  help="When the server holds the token (TWIN_HUMAN_TOKEN), human actions work without typing anything."
                >
                  <Chip tone={serverToken ? "ok" : "neutral"}>{serverToken == null ? "Unknown" : serverToken ? "Configured" : "Not configured"}</Chip>
                </Setting>
                <Setting title="Token for this browser session" help="Otherwise the token is typed once and kept for this tab session only (never in local storage).">
                  <Chip tone={browserToken ? "ok" : "neutral"}>{browserToken ? "Stored for this session" : "None"}</Chip>
                  {browserToken && (
                    <Button onClick={forgetToken} title="Remove the human token from this browser session">
                      Forget
                    </Button>
                  )}
                </Setting>
              </Card>
              <Card title="Permissions">
                <ul className="flex flex-col gap-2 text-[13px] leading-relaxed text-ink-soft">
                  <li>
                    <b className="font-medium text-ink">Humans</b> (human token): approve or reject decisions, acknowledge alarms, inject faults, reset the plant, control the clock.
                  </li>
                  <li>
                    <b className="font-medium text-ink">Agents</b> (agent key): read the twin, simulate, propose an action, write to the chat. They can never approve, reject or acknowledge.
                  </li>
                  <li>
                    <b className="font-medium text-ink">Everyone</b>: read the plant state, alarms and history.
                  </li>
                </ul>
              </Card>
            </div>
          </Section>

          <Section id="system" title="System information" description="Versions of the running components.">
            <Card>
              <Setting title="Web application">
                <Chip>v{pkg.version}</Chip>
              </Setting>
              <Setting title="Twin API">
                <Chip>{twinVersion ? `${twinVersion.api} · ${twinVersion.version}` : "Not available"}</Chip>
              </Setting>
              <Setting title="Twin state schema">
                <Chip>{raw?.schema_version ?? "Not available"}</Chip>
              </Setting>
              <Setting title="Documentation" help="API, MCP integration, agents, security and simulation.">
                <a href={`${REPO_URL}#documentation`} target="_blank" rel="noreferrer" className="font-mono text-[12px] text-acid hover:underline">
                  Open on GitHub ↗
                </a>
              </Setting>
            </Card>
          </Section>
        </div>
      </div>
    </div>
  );
}
