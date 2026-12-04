import type { PixelIconName } from "./Pixel";

export type NavItem = { href: string; label: string; icon: PixelIconName; hint: string; external?: boolean };

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3002";

export const NAV_SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: "Operations",
    items: [
      { href: "/supervision", label: "Line overview", icon: "supervision", hint: "supervision line synoptic 3d plant station machine decision" },
      { href: "/alarms", label: "Alarms", icon: "alert", hint: "alarm list acknowledge isa 18.2 history" },
      { href: "/dashboard", label: "Performance", icon: "dashboard", hint: "dashboard kpi oee mttr mtbf charts" },
      { href: "/console", label: "Console", icon: "console", hint: "twin demo clock variables events" },
      { href: "/backend", label: "Backend", icon: "cube", hint: "instrumentation faults sensors variables curves" },
      { href: "/planning", label: "Planning", icon: "calendar", hint: "production order settings rate plan chat" },
    ],
  },
  {
    title: "Intelligence",
    items: [
      { href: "/copilot", label: "Copilot", icon: "chat", hint: "agent question report simulation" },
      { href: "/workflows", label: "Workflows", icon: "flow", hint: "automated tests scenario campaign" },
      { href: "/agents", label: "Agents & Alerts", icon: "agents", hint: "openclaw alerts badges journal mcp" },
    ],
  },
  {
    title: "Resources",
    items: [
      { href: "/agents#connect", label: "Connect an agent", icon: "plug", hint: "mcp openclaw key integration" },
      { href: `${SITE_URL}/docs`, label: "Documentation", icon: "book", hint: "docs guide api", external: true },
    ],
  },
];

export const ALL_NAV = NAV_SECTIONS.flatMap((s) => s.items);
