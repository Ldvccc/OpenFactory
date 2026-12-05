"use client";

// Settings: only what the application really supports. Preferences live in this browser; connection
// and security facts come from real checks (GET /api/status), never from assumptions.

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import AboutLegal from "@/components/AboutLegal";
import { COMPANY } from "@/components/shell/nav";
import { PixelIcon, type PixelIconName } from "@/components/shell/Pixel";
import { toggleTheme, useDarkTheme } from "@/components/shell/ThemeToggle";
import { Button, Card, Chip, PageHeader, Switch } from "@/components/ui";
import { useTwinData } from "@/lib/TwinProvider";
import { useStatus } from "@/lib/useStatus";
import pkg from "../../../../package.json";

const SOUND_KEY = "of.alarms.sound";
const NOTIFY_KEY = "of.alarms.notify";
const COLLAPSE_KEY = "of.sidebar.collapsed";
const TOKEN_KEY = "openfactory.humanToken"; // same key as src/lib/twinClient.ts (session storage)

const SECTIONS: { id: string; label: string; icon: PixelIconName }[] = [
  { id: "preferences", label: "Preferences", icon: "settings" },
  { id: "notifications", label: "Notifications", icon: "bell" },
  { id: "connections", label: "Connections", icon: "plug" },
  { id: "security", label: "Access & Security", icon: "check" },
  { id: "about", label: "About", icon: "info" },
];

function Setting({ title, help, children }: { title: string; help: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line/70 py-4 first:pt-0 last:border-0 last:pb-0">
      <div className="min-w-0 max-w-[56ch] flex-1">
        <p className="text-[14px] text-ink">{title}</p>
        <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{help}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </div>
  );
}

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

function Ok({ ok, yes, no }: { ok: boolean | null | undefined; yes: string; no: string }) {
  if (ok == null) return <Chip>checking…</Chip>;
  return <Chip tone={ok ? "ok" : "bad"}><span className={`size-1.5 ${ok ? "bg-emerald-500" : "bg-red-500"}`} />{ok ? yes : no}</Chip>;
}

export default function SettingsPage() {
  const { raw } = useTwinData();
  const { status } = useStatus(30000);
  const dark = useDarkTheme();
  const [sound, setSound] = useState(false);
  const [notify, setNotify] = useState(false);
  const [permission, setPermission] = useState<string>("default");
  const [collapsed, setCollapsed] = useState(false);
  const [hasToken, setHasToken] = useState(false);

  useEffect(() => {
    const read = () => {
      try {
        setSound(localStorage.getItem(SOUND_KEY) === "1");
        setNotify(localStorage.getItem(NOTIFY_KEY) === "1");
        setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1");
        setHasToken(!!sessionStorage.getItem(TOKEN_KEY));
        setPermission(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
      } catch {}
    };
    const first = setTimeout(read, 0);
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
  const enableNotify = async (on: boolean) => {
    if (on && typeof Notification !== "undefined" && Notification.permission !== "granted") {
      const p = await Notification.requestPermission();
      setPermission(p);
      if (p !== "granted") return;
    }
    setNotify(on);
    save(NOTIFY_KEY, on);
  };
  const forgetToken = () => {
    try {
      sessionStorage.removeItem(TOKEN_KEY);
    } catch {}
    setHasToken(false);
  };

  const installed = status?.agents.filter((a) => a.installed).length ?? null;

  return (
    <div className="pb-12">
      <PageHeader eyebrow="Workspace" title="Settings">
        <p className="max-w-md text-right text-[12px] text-muted">Preferences are saved in this browser. Everything else is checked live.</p>
      </PageHeader>

      <div className="grid grid-cols-1 gap-8 px-8 lg:grid-cols-[196px_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="lg:sticky lg:top-6 lg:self-start">
          <ul className="flex flex-wrap gap-1 lg:flex-col lg:gap-0 lg:border-l lg:border-line">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="-ml-px flex items-center gap-2.5 border border-line px-3 py-1.5 text-[13px] text-ink-soft hover:text-ink lg:border-0 lg:border-l lg:border-transparent lg:py-2 lg:hover:border-acid">
                  <PixelIcon name={s.icon} size={11} className="text-muted" />
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex min-w-0 max-w-4xl flex-col gap-10">
          <Section id="preferences" icon="settings" title="Preferences" description="Language, theme and layout of the interface.">
            <Card>
              <Setting title="Language" help="The whole application is in English; no other language is available.">
                <Chip>English</Chip>
              </Setting>
              <Setting title="Theme" help="Light or dark. Also available from the top bar.">
                <div className="inline-flex border border-line bg-paper p-0.5" role="group" aria-label="Theme">
                  {([["Light", false], ["Dark", true]] as const).map(([label, isDark]) => (
                    <button key={label} type="button" aria-pressed={dark === isDark} onClick={() => dark !== isDark && toggleTheme()} className={`px-3 py-1 text-[13px] ${dark === isDark ? "bg-white font-medium text-ink shadow-sm" : "text-muted hover:text-ink"}`}>
                      {label}
                    </button>
                  ))}
                </div>
              </Setting>
              <Setting title="Collapsed sidebar" help="Icons only, more room for the line. Same as the “Collapse sidebar” button.">
                <Switch label="Collapsed sidebar" checked={collapsed} onChange={(on) => { setCollapsed(on); save(COLLAPSE_KEY, on); window.dispatchEvent(new Event("of-sidebar")); }} />
              </Setting>
              <Setting title="Plant" help="Name of the plant, set on the server (NEXT_PUBLIC_COMPANY_NAME).">
                <Chip>{COMPANY}</Chip>
              </Setting>
            </Card>
          </Section>

          <Section id="notifications" icon="bell" title="Notifications" description="How a new critical alarm gets your attention.">
            <Card>
              <Setting title="Sound on new critical alarms" help="A beep once per new unacknowledged critical alarm while OpenFactory is open.">
                <Switch label="Sound on new critical alarms" checked={sound} onChange={(on) => { setSound(on); save(SOUND_KEY, on); }} />
              </Setting>
              <Setting title="Desktop notification on new critical alarms" help={permission === "denied" ? "Blocked by the browser: allow notifications for this site in the browser settings." : permission === "unsupported" ? "Not supported by this browser." : "A system notification, even when the OpenFactory tab is in the background."}>
                <Switch label="Desktop notification on new critical alarms" checked={notify} onChange={enableNotify} />
              </Setting>
              <Setting title="Unacknowledged alarm counter" help="Shown next to Supervision in the sidebar; it flashes red while a critical alarm is active.">
                <Chip>Always on</Chip>
              </Setting>
            </Card>
          </Section>

          <Section id="connections" icon="plug" title="Connections" description="What the web app is connected to right now. Details and live tests on the API & Connections page.">
            <Card>
              <Setting title="Digital twin" help={status ? `${status.twin.url} · ${status.twin.ok ? `${status.twin.latencyMs} ms, minute ${status.twin.minute}` : status.twin.error}` : "Checking…"}>
                <Ok ok={status?.twin.ok} yes="live" no="unreachable" />
              </Setting>
              <Setting title="OpenClaw" help={status ? `${status.openclaw.version ? `v${status.openclaw.version}` : "CLI not found"} · gateway ${status.openclaw.gateway ? "running" : "not running (agents run embedded, slower)"}` : "Checking…"}>
                <Ok ok={status ? status.openclaw.cli && status.openclaw.configFound : null} yes="installed" no="not installed" />
              </Setting>
              <Setting title="Agents" help="OpenFactory agents installed in OpenClaw. Test each one from the Agents page.">
                <Chip tone={installed === status?.agents.length ? "ok" : "warn"}>{installed == null ? "…" : `${installed}/${status?.agents.length} installed`}</Chip>
              </Setting>
              <Setting title="Exa web search" help="Key kept on the server (EXA_API_KEY).">
                <Ok ok={status?.exa.configured} yes="configured" no="no key" />
              </Setting>
              <div className="pt-3"><Link href="/connections" className="text-[13px] font-medium text-acid hover:underline">Open API & Connections →</Link></div>
            </Card>
          </Section>

          <Section id="security" icon="check" title="Access & Security" description="Who can do what. There is no login: the team removed it; actions are signed with the name of your profile.">
            <Card>
              <Setting title="Human token" help="Approving, rejecting, acknowledging, injecting faults and the clock need the twin's human token. It stays on the web server (TWIN_HUMAN_TOKEN); when it is not set there, it is typed once and kept for this browser session only.">
                {status ? <Chip tone={status.humanToken ? "ok" : "warn"}>{status.humanToken ? "set on the server" : "not set on the server"}</Chip> : <Chip>checking…</Chip>}
                {hasToken && <Button onClick={forgetToken} title="Remove the token typed in this browser session">Forget browser token</Button>}
              </Setting>
              <Setting title="Agents" help="Agents use a separate agent key, held by OpenClaw only. They can read, simulate and propose, never approve or acknowledge, and they never receive the human token.">
                <Chip>propose only</Chip>
              </Setting>
              <Setting title="Safety signals" help="Emergency stops, fire detection and doors are read-only for everyone, people and agents alike.">
                <Chip>read-only</Chip>
              </Setting>
              <Setting title="API keys" help="Exa and Claude keys stay on the servers (web app and OpenClaw). They are never sent to the browser.">
                <Chip>server-side</Chip>
              </Setting>
              <Setting title="Signature of your actions" help={<>Your actions appear under the name set on your <Link href="/profile" className="text-acid hover:underline">profile</Link> in the twin&apos;s audit log.</>}>
                <Link href="/profile" className="text-[13px] text-acid hover:underline">Profile →</Link>
              </Setting>
            </Card>
          </Section>

          <Section id="about" icon="info" title="About" description="Versions in use, then what OpenFactory is, its limits and credits.">
            <Card className="mb-4">
              <Setting title="Web app" help="front-viz (Next.js).">
                <Chip>v{pkg.version}</Chip>
              </Setting>
              <Setting title="Twin data contract" help="Version of the state schema published by the twin (shared/schema).">
                <Chip>{raw?.schema_version ?? status?.twin.schemaVersion ?? "unavailable"}</Chip>
              </Setting>
              <Setting title="Twin API" help="HTTP API and MCP server of the digital twin.">
                <Chip>/api/v1 · MCP (Streamable HTTP)</Chip>
              </Setting>
              <Setting title="OpenClaw" help="Agent runtime installed on this machine.">
                <Chip>{status?.openclaw.version ? `v${status.openclaw.version}` : "not found"}</Chip>
              </Setting>
              <Setting title="Agent model" help="Model configured for the OpenFactory agents in OpenClaw.">
                <Chip>{status?.claude.models.join(", ") || "unavailable"}</Chip>
              </Setting>
            </Card>
            <AboutLegal />
          </Section>
        </div>
      </div>
    </div>
  );
}
