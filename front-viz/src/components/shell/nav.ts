import type { PixelIconName } from "./Pixel";

export type NavItem = { href: string; label: string; icon: PixelIconName; hint: string; external?: boolean; match?: string[] };
export type Tab = { href: string; label: string };

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3002";
export const COMPANY = process.env.NEXT_PUBLIC_COMPANY_NAME ?? "BID";

/** Main menu, in order of use. Sub-pages live in the tabs of their section. */
export const NAV_SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: `${COMPANY} plant`,
    items: [
      { href: "/chat", label: "Chat", icon: "chat", hint: "agents question web search exa sources" },
      { href: "/supervision", label: "Supervision", icon: "supervision", hint: "line overview 3d plant performance backend history", match: ["/dashboard", "/backend", "/history"] },
      { href: "/console", label: "Console", icon: "console", hint: "digital twin agents planning workflows", match: ["/planning", "/workflows"] },
      { href: "/agents", label: "Agents", icon: "agents", hint: "atlas mercury titan sentinel oracle openclaw team" },
      { href: "/alarms", label: "Alarms", icon: "alert", hint: "alarm list acknowledge isa 18.2 history" },
    ],
  },
];

/** Tabs shown at the top of a section's pages. */
export const SECTION_TABS: { match: string[]; tabs: Tab[] }[] = [
  {
    match: ["/supervision", "/dashboard", "/history", "/backend"],
    tabs: [
      { href: "/supervision", label: "Line overview & 3D" },
      { href: "/dashboard", label: "Performance" },
      { href: "/history", label: "History" },
      { href: "/backend", label: "Backend" },
    ],
  },
  {
    match: ["/console", "/planning", "/workflows"],
    tabs: [
      { href: "/console", label: "Twin console" },
      { href: "/planning", label: "Planning" },
      { href: "/workflows", label: "Workflows" },
    ],
  },
];

/** Everything the search box can open. */
export const ALL_NAV: NavItem[] = [
  ...NAV_SECTIONS.flatMap((s) => s.items),
  { href: "/dashboard", label: "Performance", icon: "dashboard", hint: "kpi oee mttr mtbf charts" },
  { href: "/backend", label: "Backend", icon: "cube", hint: "instrumentation faults sensors variables curves" },
  { href: "/history", label: "History", icon: "dashboard", hint: "simulated year incidents mtbf mttr reliability archive" },
  { href: "/planning", label: "Planning", icon: "calendar", hint: "production order settings rate" },
  { href: "/workflows", label: "Workflows", icon: "flow", hint: "automated agent tests scenario" },
  { href: "/account", label: "Account", icon: "plug", hint: "parameters settings api mcp profile audit" },
  { href: `${SITE_URL}/docs`, label: "Documentation", icon: "book", hint: "docs guide api", external: true },
];

export const isActive = (pathname: string, n: { href: string; match?: string[] }) =>
  [n.href, ...(n.match ?? [])].some((h) => pathname === h || pathname.startsWith(`${h}/`));
