import type { Text } from "@/lib/i18n";
import type { PixelIconName } from "./Pixel";

// The web app's five spaces. Each one may group a few pages (shown indented under it).
export type NavItem = { href: string; label: Text; icon: PixelIconName; hint: string; external?: boolean; children?: NavItem[] };

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3002";

export const NAV: NavItem[] = [
  { href: "/chat", label: { en: "Chat", fr: "Chat", zh: "对话" }, icon: "chat", hint: "copilot agent question web search exa sources report simulation" },
  {
    href: "/supervision",
    label: { en: "Supervision", fr: "Supervision", zh: "监控" },
    icon: "supervision",
    hint: "supervision line 3d plant station machine",
    children: [
      { href: "/supervision", label: { en: "Line overview", fr: "Vue de la ligne", zh: "产线总览" }, icon: "supervision", hint: "line synoptic 3d" },
      { href: "/backend", label: { en: "Backend", fr: "Backend", zh: "后端" }, icon: "cube", hint: "instrumentation faults sensors variables curves" },
      { href: "/dashboard", label: { en: "Performance", fr: "Performance", zh: "绩效" }, icon: "dashboard", hint: "dashboard kpi oee mttr mtbf charts" },
    ],
  },
  {
    href: "/console",
    label: { en: "Console", fr: "Console", zh: "控制台" },
    icon: "console",
    hint: "digital twin console agents clock variables events",
    children: [
      { href: "/console", label: { en: "Digital twin", fr: "Jumeau numérique", zh: "数字孪生" }, icon: "console", hint: "twin demo clock" },
      { href: "/planning", label: { en: "Planning", fr: "Planification", zh: "排产" }, icon: "calendar", hint: "production order settings rate plan chat" },
      { href: "/workflows", label: { en: "Workflows", fr: "Workflows", zh: "工作流" }, icon: "flow", hint: "automated tests scenario campaign" },
    ],
  },
  { href: "/agents", label: { en: "Agents", fr: "Agents", zh: "智能体" }, icon: "agents", hint: "atlas mercury titan sentinel oracle openclaw journal badges" },
  { href: "/alarms", label: { en: "Alarms", fr: "Alarmes", zh: "报警" }, icon: "alert", hint: "alarm list acknowledge isa 18.2 history" },
];

export const ACCOUNT_NAV: NavItem[] = [
  { href: "/settings", label: { en: "Settings", fr: "Paramètres", zh: "设置" }, icon: "plug", hint: "settings profile organization factory agents integrations notifications security appearance" },
  { href: `${SITE_URL}/docs`, label: { en: "Documentation", fr: "Documentation", zh: "文档" }, icon: "book", hint: "docs guide", external: true },
  { href: "/settings?tab=api", label: { en: "API", fr: "API", zh: "API" }, icon: "cube", hint: "api keys reference endpoints mcp" },
];

/** Every page, flat, for the search box and the breadcrumb. */
export const ALL_NAV: NavItem[] = [...NAV.flatMap((n) => n.children ?? [n]), ...ACCOUNT_NAV];
