import type { PixelIconName } from "./Pixel";

export type NavItem = { href: string; label: string; icon: PixelIconName; hint: string; external?: boolean; match?: string[] };
export type Tab = { href: string; label: string };

export const COMPANY = process.env.NEXT_PUBLIC_COMPANY_NAME ?? "BID";

/** Main menu, in order of use. Sub-pages live in the tabs of their section. */
export const NAV_SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: `${COMPANY} plant`,
    items: [
      { href: "/chat", label: "Chat", icon: "chat", hint: "agents question web search exa sources" },
      { href: "/supervision", label: "Supervision", icon: "supervision", hint: "line overview 3d plant performance backend history", match: ["/dashboard", "/backend", "/history"] },
      { href: "/console", label: "Console", icon: "console", hint: "digital twin agents commands variables events decision" },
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
];

/** Every page of the app (used for the breadcrumb of the top bar). */
export const ALL_NAV: NavItem[] = [
  ...NAV_SECTIONS.flatMap((s) => s.items),
  { href: "/dashboard", label: "Performance", icon: "dashboard", hint: "kpi oee mttr mtbf charts" },
  { href: "/backend", label: "Backend", icon: "cube", hint: "instrumentation faults sensors variables curves" },
  { href: "/history", label: "History", icon: "dashboard", hint: "simulated year incidents mtbf mttr reliability archive" },
  { href: "/account", label: "Settings", icon: "settings", hint: "parameters account preferences" },
];

/** A search result: a page, a section of a page (#anchor) or an action run in place. */
export type SearchItem = { id: string; label: string; group: string; icon: PixelIconName; hint: string; href?: string; action?: "theme" };

/** Everything the search box can open, by category. Only real pages, anchors and actions. */
export const SEARCH_ITEMS: SearchItem[] = [
  { id: "chat", group: "Plant", href: "/chat", label: "Chat", icon: "chat", hint: "agents question ask web search exa sources" },
  { id: "supervision", group: "Plant", href: "/supervision", label: "Supervision", icon: "supervision", hint: "line overview 3d plant synoptic stations machines" },
  { id: "console", group: "Plant", href: "/console", label: "Console", icon: "console", hint: "digital twin commands variables events decision" },
  { id: "agents", group: "Plant", href: "/agents", label: "Agents", icon: "agents", hint: "atlas mercury titan sentinel oracle openclaw team" },
  { id: "alarms", group: "Plant", href: "/alarms", label: "Alarms", icon: "alert", hint: "alarm list acknowledge isa 18.2 sound" },
  { id: "performance", group: "Supervision", href: "/dashboard", label: "Performance", icon: "dashboard", hint: "kpi oee trs mttr mtbf charts production" },
  { id: "history", group: "Supervision", href: "/history", label: "History", icon: "dashboard", hint: "simulated year incidents mtbf mttr reliability archive" },
  { id: "backend", group: "Supervision", href: "/backend", label: "Backend", icon: "cube", hint: "instrumentation faults sensors variables curves" },
  { id: "settings", group: "Settings", href: "/account", label: "Settings", icon: "settings", hint: "parameters account preferences" },
  { id: "notifications", group: "Settings", href: "/account#notifications", label: "Notifications", icon: "bell", hint: "alarm sound beep critical" },
  { id: "appearance", group: "Settings", href: "/account#appearance", label: "Appearance", icon: "supervision", hint: "theme dark light menu collapsed sidebar" },
  { id: "system", group: "Settings", href: "/account#system", label: "System", icon: "plug", hint: "twin connection status human token api mcp" },
  { id: "connect", group: "Settings", href: "/account#connect", label: "Connect an agent", icon: "agents", hint: "mcp openclaw claude code client key" },
  { id: "about", group: "Settings", href: "/account#about", label: "About & Legal", icon: "info", hint: "openfactory guide help documentation credits licence version limits data" },
  { id: "theme", group: "Actions", action: "theme", label: "Switch light / dark theme", icon: "settings", hint: "theme dark light mode appearance" },
];

export const isActive = (pathname: string, n: { href: string; match?: string[] }) =>
  [n.href, ...(n.match ?? [])].some((h) => pathname === h || pathname.startsWith(`${h}/`));
