import type { Text } from "./i18n";

// BID test accounts, one per teammate. The shared test password is never in git: only its SHA-256,
// in front-viz/.env.local (BID_PASSWORD_SHA256). BID is a fictional company for the demo.

export type Account = { email: string; name: string; initials: string; role: Text; team: string };

export const ORG = {
  name: "BID",
  legal: "BID Automotive (fictional)",
  site: "Shenzhen plant",
  line: "Final assembly line A",
  stations: 6,
  timezone: "Asia/Shanghai",
};

export const ACCOUNTS: Account[] = [
  { email: "sacha.hack@bid.com", name: "Sacha", initials: "SA", role: { en: "AI & agents lead", fr: "Responsable IA et agents", zh: "AI 与智能体负责人" }, team: "Agents" },
  { email: "ludovic.hack@bid.com", name: "Ludovic", initials: "LU", role: { en: "Digital twin & backend", fr: "Jumeau numérique et backend", zh: "数字孪生与后端" }, team: "Twin" },
  { email: "mathieu.hack@bid.com", name: "Mathieu", initials: "MA", role: { en: "3D & front end", fr: "3D et front", zh: "3D 与前端" }, team: "Front" },
  { email: "antoine.hack@bid.com", name: "Antoine", initials: "AN", role: { en: "Machines agent", fr: "Agent machines", zh: "设备智能体" }, team: "Agents" },
];
