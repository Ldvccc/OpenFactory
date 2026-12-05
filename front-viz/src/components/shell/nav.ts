import type { PixelIconName } from "./Pixel";

export type NavItem = { href: string; label: string; icon: PixelIconName; hint: string; external?: boolean; match?: string[] };
export type Tab = { href: string; label: string };

export const COMPANY = process.env.NEXT_PUBLIC_COMPANY_NAME ?? "BID";

/** Main menu (top of the sidebar), in order of use. Sub-pages live in the tabs of their section. */
export const TOP_NAV: NavItem[] = [
  { href: "/chat", label: "Chat", icon: "chat", hint: "agents question web search exa sources" },
  { href: "/console", label: "Console", icon: "console", hint: "digital twin commands variables events decision" },
  { href: "/supervision", label: "Supervision", icon: "supervision", hint: "line overview 3d performance history alarms instrumentation", match: ["/dashboard", "/backend", "/history", "/alarms"] },
  { href: "/agents", label: "Agents", icon: "agents", hint: "atlas mercury titan oracle medic sentinel openclaw crew" },
];

/** Bottom of the sidebar: documentation, connections, settings and the operator's profile. */
export const BOTTOM_NAV: NavItem[] = [
  { href: "/docs", label: "Docs", icon: "book", hint: "documentation guide github api agents" },
  { href: "/connections", label: "API & Connections", icon: "plug", hint: "twin openclaw agents claude exa mcp status api" },
  { href: "/settings", label: "Settings", icon: "settings", hint: "preferences theme notifications security about" },
  { href: "/profile", label: "Profile", icon: "agents", hint: "name email signature" },
];

/** Tabs shown at the top of a section's pages. */
export const SECTION_TABS: { match: string[]; tabs: Tab[] }[] = [
  {
    match: ["/supervision", "/dashboard", "/history", "/alarms", "/backend"],
    tabs: [
      { href: "/supervision", label: "Line & 3D" },
      { href: "/dashboard", label: "Performance" },
      { href: "/alarms", label: "Alarms" },
      { href: "/history", label: "History" },
      { href: "/backend", label: "Instrumentation" },
    ],
  },
];

/** Every page of the app (breadcrumb of the top bar). */
export const ALL_NAV: NavItem[] = [
  ...TOP_NAV,
  ...BOTTOM_NAV,
  { href: "/dashboard", label: "Performance", icon: "dashboard", hint: "kpi oee mttr mtbf charts" },
  { href: "/alarms", label: "Alarms", icon: "alert", hint: "alarm list acknowledge isa 18.2" },
  { href: "/backend", label: "Instrumentation", icon: "cube", hint: "machines sensors variables faults curves" },
  { href: "/history", label: "History", icon: "dashboard", hint: "simulated year incidents mtbf mttr reliability" },
];

/** A search result: a page, a section of a page (#anchor) or an action run in place. */
export type SearchItem = { id: string; label: string; group: string; icon: PixelIconName; hint: string; href?: string; action?: "theme" };

/** Everything the search box can open, by category. Only real pages, anchors and actions. */
export const SEARCH_ITEMS: SearchItem[] = [
  ...TOP_NAV.map((n) => ({ id: n.href.slice(1), group: "Plant", href: n.href, label: n.label, icon: n.icon, hint: n.hint })),
  { id: "performance", group: "Supervision", href: "/dashboard", label: "Performance", icon: "dashboard", hint: "kpi oee mttr mtbf charts production" },
  { id: "alarms", group: "Supervision", href: "/alarms", label: "Alarms", icon: "alert", hint: "alarm list acknowledge isa 18.2 sound" },
  { id: "history", group: "Supervision", href: "/history", label: "History", icon: "dashboard", hint: "simulated year incidents mtbf mttr reliability archive" },
  { id: "instrumentation", group: "Supervision", href: "/backend", label: "Instrumentation", icon: "cube", hint: "machines sensors variables faults curves advanced" },
  ...BOTTOM_NAV.map((n) => ({ id: n.href.slice(1), group: "Workspace", href: n.href, label: n.label, icon: n.icon, hint: n.hint })),
  { id: "preferences", group: "Settings", href: "/settings#preferences", label: "Preferences", icon: "settings", hint: "theme dark light sidebar language" },
  { id: "notifications", group: "Settings", href: "/settings#notifications", label: "Notifications", icon: "bell", hint: "alarm sound beep critical" },
  { id: "security", group: "Settings", href: "/settings#security", label: "Access & Security", icon: "plug", hint: "human token agent key permissions" },
  { id: "about", group: "Settings", href: "/settings#about", label: "About", icon: "info", hint: "version licence credits" },
  { id: "theme", group: "Actions", action: "theme", label: "Switch light / dark theme", icon: "settings", hint: "theme dark light mode appearance" },
];

export const isActive = (pathname: string, n: { href: string; match?: string[] }) =>
  [n.href, ...(n.match ?? [])].some((h) => pathname === h || pathname.startsWith(`${h}/`));
