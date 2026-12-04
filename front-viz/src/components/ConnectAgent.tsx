"use client";

import { useEffect, useState } from "react";
import { PixelIcon } from "@/components/shell/Pixel";
import { Card, Chip } from "@/components/ui";

const TWIN_PUBLIC = (process.env.NEXT_PUBLIC_TWIN_PUBLIC_URL ?? "http://127.0.0.1:8080").replace(/\/$/, "");

const TABS = {
  openclaw: {
    label: "OpenClaw",
    lang: "json5",
    code: `// openclaw config patch --file twin-mcp.patch.json5
{
  mcp: {
    servers: {
      twin: {
        url: "${TWIN_PUBLIC}/mcp",
        transport: "streamable-http",
        headers: { Authorization: "Bearer \${TWIN_AGENT_KEY}" },
      },
    },
  },
}`,
  },
  claude: {
    label: "Claude Code",
    lang: "shell",
    code: `claude mcp add --transport http twin ${TWIN_PUBLIC}/mcp \\
  --header "Authorization: Bearer $TWIN_AGENT_KEY"`,
  },
  any: {
    label: "Tout client MCP",
    lang: "json",
    code: `{
  "mcpServers": {
    "twin": {
      "type": "http",
      "url": "${TWIN_PUBLIC}/mcp",
      "headers": { "Authorization": "Bearer \${TWIN_AGENT_KEY}" }
    }
  }
}`,
  },
} as const;

const TOOLS = ["get_state", "get_variables", "get_forecast", "get_history", "get_events", "simulate", "record_diagnosis", "propose_action", "escalate", "send_chat", "planning_*"];

export default function ConnectAgent() {
  const [tab, setTab] = useState<keyof typeof TABS>("openclaw");
  const [gw, setGw] = useState<{ ok: boolean; copilot: boolean } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch("/api/gateway", { cache: "no-store" }).then((r) => r.json()).then(setGw).catch(() => setGw({ ok: false, copilot: false }));
  }, []);

  return (
    <div id="connect" className="scroll-mt-6">
      <Card
        title="Connecter votre agent"
        action={
          <div className="flex gap-2">
            <Chip tone={gw?.ok ? "acid" : "neutral"}><span className={`size-1.5 ${gw?.ok ? "bg-acid" : "bg-slate-400"}`} />gateway OpenClaw {gw == null ? "…" : gw.ok ? "en ligne" : "absente"}</Chip>
            <Chip tone={gw?.copilot ? "acid" : "neutral"}>copilote {gw?.copilot ? "actif" : "inactif"}</Chip>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0">
            <p className="text-[13.5px] text-ink-soft">
              OpenFactory est open source : le jumeau expose un serveur <strong className="text-ink">MCP</strong>. Branche ton propre agent
              (OpenClaw, Claude Code, ou n&apos;importe quel client MCP) et il lit l&apos;usine, simule et propose, comme nos agents.
            </p>
            <div className="mt-4 flex border-b border-line font-mono text-[11.5px]">
              {(Object.keys(TABS) as (keyof typeof TABS)[]).map((k) => (
                <button key={k} type="button" onClick={() => setTab(k)} className={`-mb-px border-b-2 px-3 py-2 ${tab === k ? "border-acid text-ink" : "border-transparent text-muted hover:text-ink"}`}>
                  {TABS[k].label}
                </button>
              ))}
            </div>
            <div className="relative">
              <pre className="blueprint overflow-x-auto border border-t-0 border-line p-4 font-mono text-[12px] leading-relaxed text-ink-soft">{TABS[tab].code}</pre>
              <button type="button" onClick={() => { navigator.clipboard.writeText(TABS[tab].code); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
                className="absolute right-2 top-2 border border-line bg-paper px-2 py-0.5 font-mono text-[10.5px] text-muted hover:text-ink">
                {copied ? "copié" : "copier"}
              </button>
            </div>
            <p className="mt-2 font-mono text-[11px] text-muted">
              La clé <span className="text-ink-soft">TWIN_AGENT_KEY</span> reste dans le fichier .env de ton agent. Elle ne donne jamais les droits humains (démo, horloge, validation).
            </p>
          </div>
          <div>
            <p className="eyebrow !text-[10px]">Outils exposés</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {TOOLS.map((t) => <span key={t} className="border border-line px-1.5 py-0.5 font-mono text-[11px] text-ink-soft">{t}</span>)}
            </div>
            <p className="eyebrow mt-5 !text-[10px]">Ensuite</p>
            <ul className="mt-2 flex flex-col gap-2 text-[12.5px] text-ink-soft">
              <li className="flex gap-2"><PixelIcon name="check" size={12} className="mt-0.5 shrink-0 text-acid" />Le jumeau réveille ton agent sur alarme (webhook <code className="font-mono text-[11px]">/hooks/wake</code>).</li>
              <li className="flex gap-2"><PixelIcon name="check" size={12} className="mt-0.5 shrink-0 text-acid" />Ses propositions arrivent ici, en attente de validation humaine.</li>
              <li className="flex gap-2"><PixelIcon name="check" size={12} className="mt-0.5 shrink-0 text-acid" />Teste-le avec les scénarios de la page Workflows.</li>
            </ul>
          </div>
        </div>
      </Card>
    </div>
  );
}
