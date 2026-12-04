import type { PixelIconName } from "./Pixel";

export type NavItem = { href: string; label: string; icon: PixelIconName; hint: string; external?: boolean };

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3002";

export const NAV_SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: "Pilotage",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: "dashboard", hint: "vue d'ensemble kpi trs oee mttr" },
      { href: "/supervision", label: "Supervision", icon: "supervision", hint: "3d 2d usine ligne decision machine" },
      { href: "/console", label: "Console", icon: "console", hint: "jumeau demo horloge variables evenements pannes" },
      { href: "/planning", label: "Planification", icon: "calendar", hint: "ordre production reglage cadence plan" },
    ],
  },
  {
    title: "Intelligence",
    items: [
      { href: "/copilot", label: "Copilote", icon: "chat", hint: "agent question rapport compte rendu simulation" },
      { href: "/workflows", label: "Workflows", icon: "flow", hint: "tests automatiques scenario campagne" },
      { href: "/agents", label: "Agents & Alertes", icon: "agents", hint: "openclaw alarmes badges journal mcp" },
    ],
  },
  {
    title: "Ressources",
    items: [
      { href: "/agents#connect", label: "Connecter un agent", icon: "plug", hint: "mcp openclaw cle integration" },
      { href: `${SITE_URL}/docs`, label: "Documentation", icon: "book", hint: "docs guide api", external: true },
    ],
  },
];

export const ALL_NAV = NAV_SECTIONS.flatMap((s) => s.items);
