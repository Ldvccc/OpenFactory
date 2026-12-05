"use client";

// Settings: preferences of this browser, state of the connection to the twin, API & MCP access, and
// About & Legal. Only real settings: each control here changes something (no placeholder options).

import { useEffect, useState, type ReactNode } from "react";
import AboutLegal from "@/components/AboutLegal";
import ConnectAgent from "@/components/ConnectAgent";
import { COMPANY } from "@/components/shell/nav";
import { PixelIcon, type PixelIconName } from "@/components/shell/Pixel";
import { toggleTheme, useDarkTheme } from "@/components/shell/ThemeToggle";
import { Button, Card, Chip, PageHeader, Switch } from "@/components/ui";
import { useTwinData } from "@/lib/TwinProvider";

const SOUND_KEY = "of.alarms.sound";
const COLLAPSE_KEY = "of.sidebar.collapsed";
const TOKEN_KEY = "openfactory.humanToken"; // same key as src/lib/twinClient.ts (session storage)

const SECTIONS: { id: string; label: string; icon: PixelIconName }[] = [
  { id: "general", label: "General", icon: "settings" },
  { id: "notifications", label: "Notifications", icon: "bell" },
  { id: "appearance", label: "Appearance", icon: "supervision" },
  { id: "system", label: "System", icon: "plug" },
  { id: "connect", label: "Connect an agent", icon: "agents" },
  { id: "about", label: "About & Legal", icon: "info" },
];

const LINK_LABEL = { live: "Live", stale: "Data frozen", offline: "Offline", connecting: "Connecting…", none: "Not connected" } as const;
const LINK_TONE = { live: "ok", stale: "warn", offline: "bad", connecting: "neutral", none: "bad" } as const;

/** One setting: title and explanation on the left, its control on the right. */
function Setting({ title, help, children }: { title: string; help: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line/70 py-4 first:pt-0 last:border-0 last:pb-0">
      <div className="min-w-0 max-w-[52ch] flex-1">
        <p className="text-[14px] text-ink">{title}</p>
        <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{help}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </div>
  );
}

/** A titled group of settings, reachable at /account#id (side menu and search box). */
function Section({ id, icon, title, description, children }: { id: string; icon: PixelIconName; title: string; description: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6">
      <div className="mb-3 flex items-start gap-3">
        <span className="mt-0.5 grid size-7 shrink-0 place-items-center border border-line bg-paper text-acid">
          <PixelIcon name={icon} size={13} />
        </span>
        <div>
          <h2 className="text-[16px] font-medium leading-tight">{title}</h2>
          <p className="mt-1 text-[12px] text-muted">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

export default function SettingsPage() {
  const { state, raw, link } = useTwinData();
  const dark = useDarkTheme();
  const [sound, setSound] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [hasToken, setHasToken] = useState(false);

  useEffect(() => {
    const read = () => {
      try {
        setSound(localStorage.getItem(SOUND_KEY) === "1");
        setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1");
        setHasToken(!!sessionStorage.getItem(TOKEN_KEY));
      } catch {}
    };
    const first = setTimeout(read, 0);
    // The sidebar button also changes the menu preference, and a human action may store the token.
    window.addEventListener("focus", read);
    window.addEventListener("of-sidebar", read);
    return () => {
      clearTimeout(first);
      window.removeEventListener("focus", read);
      window.removeEventListener("of-sidebar", read);
    };
  }, []);

  const save = (key: string, on: boolean) => {
    try {
      localStorage.setItem(key, on ? "1" : "0");
    } catch {}
  };

  const forgetToken = () => {
    try {
      sessionStorage.removeItem(TOKEN_KEY);
    } catch {}
    setHasToken(false);
  };

  const c = state?.clock;
  const live = state?.source === "live";
  // Never answered yet: "connecting" for a moment, then the screen runs on demo data, not on the twin.
  const twinStatus = link.status === "connecting" && !live && state ? "none" : link.status;

  return (
    <div className="pb-12">
      <PageHeader eyebrow="Account" title="Settings">
        <p className="max-w-md text-right text-[12px] text-muted">Preferences are saved in this browser only.</p>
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
          <Section id="general" icon="settings" title="General" description="This workspace and how the app counts time.">
            <Card>
              <Setting title="Plant" help={<>Name shown in the menu. Set by the server (NEXT_PUBLIC_COMPANY_NAME).</>}>
                <Chip>{COMPANY}</Chip>
              </Setting>
              <Setting title="Interface language" help="Language of the web app interface.">
                <Chip>English</Chip>
              </Setting>
              <Setting title="Time base" help="The plant runs on simulated minutes (T+). Clock state and speed are shown in the Console.">
                <Chip>{live && state ? `T+${String(state.t).padStart(3, "0")} min · ×${c?.speed ?? 1}` : "N/A · twin offline"}</Chip>
              </Setting>
            </Card>
          </Section>

          <Section id="notifications" icon="bell" title="Notifications" description="How the app gets your attention.">
            <Card>
              <Setting title="Beep on new critical alarms" help="Played while the Alarms page is open, once per new unacknowledged critical alarm. Same switch as “Sound on / off” on the Alarms page.">
                <span className="w-7 text-right font-mono text-[11px] text-muted">{sound ? "On" : "Off"}</span>
                <Switch
                  label="Beep on new critical alarms"
                  checked={sound}
                  onChange={(on) => {
                    setSound(on);
                    save(SOUND_KEY, on);
                  }}
                />
              </Setting>
              <Setting title="Unacknowledged alarm counter" help="Always shown next to Alarms in the menu; it flashes red while a critical alarm is active.">
                <Chip tone="neutral">Always on</Chip>
              </Setting>
            </Card>
          </Section>

          <Section id="appearance" icon="supervision" title="Appearance" description="Theme and layout of the interface.">
            <Card>
              <Setting title="Theme" help="Light or dark. Also available from the top bar.">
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
              <Setting title="Collapsed menu" help="Icons only in the side menu, more room for the line. Same as the “Collapse menu” button.">
                <span className="w-7 text-right font-mono text-[11px] text-muted">{collapsed ? "On" : "Off"}</span>
                <Switch
                  label="Collapsed menu"
                  checked={collapsed}
                  onChange={(on) => {
                    setCollapsed(on);
                    save(COLLAPSE_KEY, on);
                    window.dispatchEvent(new Event("of-sidebar"));
                  }}
                />
              </Setting>
            </Card>
          </Section>

          <Section id="system" icon="plug" title="System" description="Connection to the digital twin, human actions and programmatic access.">
            <div className="flex flex-col gap-4">
              <Card>
                <Setting title="Digital twin" help="The web app reads the twin through its own server (relay /api/v1). Data on screen is never invented when the twin is unreachable.">
                  <Chip tone={LINK_TONE[twinStatus]}>
                    <span className={`size-1.5 ${twinStatus === "live" ? "bg-emerald-500" : twinStatus === "stale" ? "bg-amber-500" : twinStatus === "connecting" ? "bg-slate-400" : "bg-red-500"}`} />
                    {LINK_LABEL[twinStatus]}
                  </Chip>
                </Setting>
                <Setting title="Twin state schema" help="Version of the data contract published by the twin.">
                  <Chip>{raw?.schema_version ?? "N/A"}</Chip>
                </Setting>
                <Setting
                  title="Human token"
                  help="Needed to approve, reject or acknowledge. If the server has TWIN_HUMAN_TOKEN, nothing is asked; otherwise it is typed once and kept for this browser session only."
                >
                  <Chip tone={hasToken ? "ok" : "neutral"}>{hasToken ? "Saved for this session" : "Not stored in this browser"}</Chip>
                  {hasToken && (
                    <Button onClick={forgetToken} title="Remove the human token from this browser session">
                      Forget
                    </Button>
                  )}
                </Setting>
              </Card>

              <Card title="API & MCP">
                <div id="api" className="scroll-mt-20">
                  <ul className="flex flex-col gap-2.5 text-[13px] leading-relaxed">
                    <li><b className="font-medium">Twin API</b> <code className="font-mono text-[12px]">/api/v1</code>: state, variables, history, alarms, audit, planning (read: open; write: agent key or human token).</li>
                    <li><b className="font-medium">Live stream</b> <code className="font-mono text-[12px]">/api/v1/stream</code>: server-sent events, one message per simulated minute.</li>
                    <li><b className="font-medium">MCP server</b> <code className="font-mono text-[12px]">POST /mcp</code> on the twin: 23 tools for agents (get_state, simulate, propose_action, planning_*, archive_*…). Agents can never approve or acknowledge.</li>
                    <li><b className="font-medium">Human actions</b> from this app go through <code className="font-mono text-[12px]">/api/human</code> with the human token (TWIN_HUMAN_TOKEN on the server, or typed once in the browser).</li>
                  </ul>
                  <p className="mt-3 text-[12px] text-muted">Full reference: shared/API.md and shared/AGENT_INTEGRATION.md in the repository.</p>
                </div>
              </Card>
            </div>
          </Section>

          <Section id="connect" icon="agents" title="Connect an agent" description="Plug an OpenClaw agent or any MCP client into the twin.">
            <ConnectAgent />
          </Section>

          <Section id="about" icon="info" title="About & Legal" description="What OpenFactory is, how to use it, its limits and credits.">
            <AboutLegal />
          </Section>
        </div>
      </div>
    </div>
  );
}
