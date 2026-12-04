"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import ApiKeyCard from "@/components/ApiKeyCard";
import LangSwitch from "@/components/shell/LangSwitch";
import { SITE_URL } from "@/components/shell/nav";
import ThemeToggle from "@/components/shell/ThemeToggle";
import { Button, Card, Chip, PageHeader } from "@/components/ui";
import { ACCOUNTS } from "@/lib/accounts";
import { CREW, CREW_PLANNED } from "@/lib/crew";
import { useT, type Text } from "@/lib/i18n";
import { STATIONS } from "@/lib/stations";
import { signOut, useMe } from "@/lib/useMe";

// Account settings. Everything shown is real (session, twin config, crew, server flags); what is not
// built yet says so instead of pretending.

type Tab = "profile" | "organization" | "factory" | "agents" | "integrations" | "api" | "notifications" | "security" | "appearance" | "system";
const TABS: { id: Tab; label: Text }[] = [
  { id: "profile", label: { en: "Profile", fr: "Profil", zh: "个人资料" } },
  { id: "organization", label: { en: "Organization", fr: "Organisation", zh: "组织" } },
  { id: "factory", label: { en: "Factory configuration", fr: "Configuration usine", zh: "工厂配置" } },
  { id: "agents", label: { en: "AI & agents", fr: "IA et agents", zh: "AI 与智能体" } },
  { id: "integrations", label: { en: "Integrations", fr: "Intégrations", zh: "集成" } },
  { id: "api", label: { en: "API", fr: "API", zh: "API" } },
  { id: "notifications", label: { en: "Notifications", fr: "Notifications", zh: "通知" } },
  { id: "security", label: { en: "Security & access", fr: "Sécurité et accès", zh: "安全与访问" } },
  { id: "appearance", label: { en: "Appearance", fr: "Apparence", zh: "外观" } },
  { id: "system", label: { en: "Documentation & system", fr: "Documentation et système", zh: "文档与系统" } },
];

type System = { copilot: boolean; personalKeys: boolean; sharedLogin: boolean; exa: boolean; twin: boolean; gateway: boolean; model: string; node: string };

export default function SettingsPage() {
  return (
    <Suspense>
      <Settings />
    </Suspense>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-6 border-b border-line py-2.5 text-[13px] last:border-0">
      <span className="text-muted">{label}</span>
      <span className="text-right text-ink">{children}</span>
    </div>
  );
}

const Soon = ({ t }: { t: ReturnType<typeof useT> }) => <Chip>{t({ en: "coming soon", fr: "bientôt", zh: "即将推出" })}</Chip>;

function Settings() {
  const t = useT();
  const me = useMe();
  const param = useSearchParams().get("tab") as Tab | null;
  const tab: Tab = TABS.some((x) => x.id === param) ? param! : "profile";
  const [sys, setSys] = useState<System | null>(null);
  const [notif, setNotif] = useState<Record<string, boolean>>({});

  useEffect(() => {
    fetch("/api/system").then((r) => r.json()).then(setSys).catch(() => setSys(null));
    try {
      setTimeout(() => setNotif(JSON.parse(localStorage.getItem("of.notify") ?? "{}")), 0);
    } catch {}
  }, []);
  const toggleNotif = (k: string) =>
    setNotif((n) => {
      const next = { ...n, [k]: !(n[k] ?? true) };
      localStorage.setItem("of.notify", JSON.stringify(next));
      return next;
    });

  const u = me?.user;
  const org = me?.org;
  const on = (b: boolean | undefined) => (b ? <Chip tone="ok">{t({ en: "on", fr: "actif", zh: "开启" })}</Chip> : <Chip tone="warn">{t({ en: "off", fr: "inactif", zh: "关闭" })}</Chip>);

  return (
    <div className="pb-10">
      <PageHeader eyebrow={`${org?.name ?? "BID"} · ${u?.name ?? ""}`} title={t({ en: "Settings", fr: "Paramètres", zh: "设置" })} />
      <div className="grid grid-cols-1 gap-6 px-8 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav className="flex flex-col">
          {TABS.map((x) => (
            <Link key={x.id} href={`/settings?tab=${x.id}`} className={`border-l-2 px-3 py-2 text-[13px] ${tab === x.id ? "border-acid bg-white text-ink" : "border-transparent text-ink-soft hover:text-ink"}`}>
              {t(x.label)}
            </Link>
          ))}
        </nav>

        <div className="flex max-w-3xl flex-col gap-4">
          {tab === "profile" && (
            <Card title={t({ en: "Profile", fr: "Profil", zh: "个人资料" })}>
              <div className="mb-4 flex items-center gap-4">
                <span className="grid size-14 place-items-center border border-line bg-white font-mono text-[16px] text-acid">{u?.initials ?? "··"}</span>
                <div>
                  <p className="text-[16px] font-medium">{u?.name ?? "–"}</p>
                  <p className="text-[12.5px] text-muted">{u ? t(u.role) : ""}</p>
                </div>
              </div>
              <Row label="Email">{u?.email ?? "–"}</Row>
              <Row label={t({ en: "Team", fr: "Équipe", zh: "团队" })}>{u?.team ?? "–"}</Row>
              <Row label={t({ en: "Password", fr: "Mot de passe", zh: "密码" })}><span className="text-muted">{t({ en: "shared test password, changed by the admin", fr: "mot de passe de test partagé, changé par l'admin", zh: "共享测试密码，由管理员修改" })}</span></Row>
              <Row label={t({ en: "Avatar upload", fr: "Photo de profil", zh: "上传头像" })}><Soon t={t} /></Row>
            </Card>
          )}

          {tab === "organization" && (
            <Card title={org?.legal ?? "BID"}>
              <Row label={t({ en: "Site", fr: "Site", zh: "厂区" })}>{org?.site}</Row>
              <Row label={t({ en: "Line", fr: "Ligne", zh: "产线" })}>{org?.line}</Row>
              <Row label={t({ en: "Time zone", fr: "Fuseau horaire", zh: "时区" })}>{org?.timezone}</Row>
              <p className="eyebrow mb-2 mt-5">{t({ en: "Members", fr: "Membres", zh: "成员" })}</p>
              {ACCOUNTS.map((a) => (
                <Row key={a.email} label={a.name}>
                  <span className="font-mono text-[12px]">{a.email}</span> <span className="text-muted">· {t(a.role)}</span>
                </Row>
              ))}
              <Row label={t({ en: "Invitations, roles and permissions", fr: "Invitations, rôles et permissions", zh: "邀请、角色与权限" })}><Soon t={t} /></Row>
            </Card>
          )}

          {tab === "factory" && (
            <Card title={t({ en: "Line A · stations", fr: "Ligne A · postes", zh: "A 线 · 工位" })} bodyClassName="p-0">
              <table className="w-full text-[12.5px]">
                <thead className="text-left font-mono text-[10.5px] uppercase tracking-wider text-muted">
                  <tr><th className="px-5 py-2">#</th><th>{t({ en: "Station", fr: "Poste", zh: "工位" })}</th><th>{t({ en: "Equipment", fr: "Équipement", zh: "设备" })}</th><th className="pr-5 text-right">{t({ en: "Capacity", fr: "Capacité", zh: "产能" })}</th></tr>
                </thead>
                <tbody>
                  {STATIONS.map((s) => (
                    <tr key={s.id} className="border-t border-line">
                      <td className="px-5 py-2 font-mono text-muted">{s.order}</td>
                      <td>{s.name} {s.isBottleneck && <Chip tone="warn">{t({ en: "bottleneck", fr: "goulot", zh: "瓶颈" })}</Chip>}</td>
                      <td className="text-ink-soft">{s.equipment}</td>
                      <td className="pr-5 text-right font-mono">{s.capacityVph} veh/h</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="px-5 py-3 text-[11.5px] text-muted">{t({ en: "Source: the digital twin's configuration (backend/twin/config). Editing it from here is coming soon.", fr: "Source : configuration du jumeau (backend/twin/config). L'édition depuis cette page arrive bientôt.", zh: "来源：数字孪生配置（backend/twin/config）。即将支持在此编辑。" })}</p>
            </Card>
          )}

          {tab === "agents" && (
            <Card title={t({ en: "AI & agents", fr: "IA et agents", zh: "AI 与智能体" })}>
              {CREW.map((a) => (
                <Row key={a.id} label={`${a.name} · ${t(a.title)}`}>
                  <Chip tone="ok">{t({ en: "active", fr: "actif", zh: "已启用" })}</Chip> <span className="font-mono text-[11px] text-muted">{a.id}</span>
                </Row>
              ))}
              {CREW_PLANNED.map((a) => (
                <Row key={a.id} label={`${a.name} · ${t(a.title)}`}><Chip>{t({ en: "planned", fr: "prévu", zh: "计划中" })}</Chip></Row>
              ))}
              <Row label={t({ en: "Model (personal keys)", fr: "Modèle (clés personnelles)", zh: "模型（个人密钥）" })}><span className="font-mono text-[12px]">{sys?.model ?? "–"}</span></Row>
              <Row label={t({ en: "Autonomy", fr: "Autonomie", zh: "自主程度" })}>{t({ en: "read, simulate, propose; a human approves every action", fr: "lire, simuler, proposer ; un humain valide chaque action", zh: "读取、仿真、建议；每项操作需人工批准" })}</Row>
            </Card>
          )}

          {tab === "integrations" && (
            <>
              <ApiKeyCard />
              <Card title={t({ en: "Connections", fr: "Connexions", zh: "连接" })}>
                <Row label={t({ en: "Digital twin API", fr: "API du jumeau", zh: "孪生 API" })}>{on(sys?.twin)}</Row>
                <Row label="OpenClaw gateway">{on(sys?.gateway)}</Row>
                <Row label={t({ en: "Exa web search (Chat)", fr: "Recherche web Exa (Chat)", zh: "Exa 网络搜索（对话）" })}>{on(sys?.exa)}</Row>
                <Row label={t({ en: "Personal Anthropic keys", fr: "Clés Anthropic personnelles", zh: "个人 Anthropic 密钥" })}>{on(sys?.personalKeys)}</Row>
                <Row label={t({ en: "Host login fallback", fr: "Compte de la machine hôte", zh: "主机账号兜底" })}>{on(sys?.sharedLogin)}</Row>
                <Row label="OpenAI · webhooks · OPC UA"><Soon t={t} /></Row>
              </Card>
            </>
          )}

          {tab === "api" && (
            <Card title={t({ en: "API reference", fr: "Référence API", zh: "API 参考" })}>
              <p className="mb-3 text-[12.5px] text-muted">{t({ en: "The web app talks to the twin through /api/v1 (same origin). Agents use the MCP server with the agent key; humans approve with their own token.", fr: "La web app parle au jumeau via /api/v1 (même origine). Les agents passent par le serveur MCP avec la clé agent ; les humains valident avec leur propre jeton.", zh: "网页端通过 /api/v1（同源）访问孪生。智能体用 agent 密钥经 MCP 服务器访问；人工使用自己的令牌批准。" })}</p>
              {[
                ["GET", "/api/v1/state", "plant state, KPIs, stations, alarms"],
                ["GET", "/api/v1/forecast", "variables reaching a threshold"],
                ["GET", "/api/v1/events?since=", "event log"],
                ["POST", "/api/v1/simulate", "compare options on a copy of the plant"],
                ["POST", "/api/v1/actions/{id}/approve", "human only (Bearer token)"],
                ["POST", "/mcp", "MCP server for agents (Bearer agent key)"],
                ["POST", "/api/copilot", "ask an agent (session + personal key)"],
              ].map(([m, p, d]) => (
                <Row key={p} label={`${m} ${p}`}><span className="text-[12px] text-ink-soft">{d}</span></Row>
              ))}
              <a href={`${SITE_URL}/docs`} target="_blank" rel="noreferrer" className="mt-3 inline-block text-[12.5px] text-acid hover:underline">{t({ en: "Full documentation ↗", fr: "Documentation complète ↗", zh: "完整文档 ↗" })}</a>
            </Card>
          )}

          {tab === "notifications" && (
            <Card title={t({ en: "Notifications", fr: "Notifications", zh: "通知" })}>
              {[
                ["critical", { en: "Critical alarms", fr: "Alarmes critiques", zh: "严重报警" }],
                ["approval", { en: "Action waiting for my approval", fr: "Action en attente de ma validation", zh: "待我批准的操作" }],
                ["agents", { en: "Agent reports", fr: "Comptes rendus des agents", zh: "智能体报告" }],
              ].map(([k, label]) => (
                <Row key={k as string} label={t(label as Text)}>
                  <button type="button" onClick={() => toggleNotif(k as string)} className={`border px-2 py-0.5 font-mono text-[11px] ${notif[k as string] ?? true ? "border-acid bg-acid text-on-acid" : "border-line text-muted"}`}>
                    {notif[k as string] ?? true ? "ON" : "OFF"}
                  </button>
                </Row>
              ))}
              <Row label={t({ en: "Email notifications", fr: "Notifications par email", zh: "邮件通知" })}><Soon t={t} /></Row>
              <p className="mt-2 text-[11.5px] text-muted">{t({ en: "Saved in this browser for now.", fr: "Enregistré dans ce navigateur pour l'instant.", zh: "目前保存在此浏览器中。" })}</p>
            </Card>
          )}

          {tab === "security" && (
            <Card title={t({ en: "Security & access", fr: "Sécurité et accès", zh: "安全与访问" })}>
              <Row label={t({ en: "Session", fr: "Session", zh: "会话" })}>{t({ en: "signed cookie, 7 days, httpOnly", fr: "cookie signé, 7 jours, httpOnly", zh: "签名 Cookie，7 天，httpOnly" })}</Row>
              <Row label={t({ en: "Sign-in required", fr: "Connexion obligatoire", zh: "需要登录" })}>{on(me?.authRequired)}</Row>
              <Row label={t({ en: "Agent permissions", fr: "Permissions des agents", zh: "智能体权限" })}>{t({ en: "no approve, reject, inject or sensor forcing", fr: "ni valider, ni rejeter, ni injecter, ni forcer un capteur", zh: "不能批准、拒绝、注入或强制传感器" })}</Row>
              <Row label={t({ en: "Audit log", fr: "Journal d'audit", zh: "审计日志" })}><Link href="/agents" className="text-acid hover:underline">{t({ en: "agent journal", fr: "journal des agents", zh: "智能体日志" })}</Link></Row>
              <div className="mt-4"><Button tone="danger" onClick={signOut}>{t({ en: "Sign out", fr: "Se déconnecter", zh: "退出登录" })}</Button></div>
            </Card>
          )}

          {tab === "appearance" && (
            <Card title={t({ en: "Appearance & preferences", fr: "Apparence et préférences", zh: "外观与偏好" })}>
              <Row label={t({ en: "Language", fr: "Langue", zh: "语言" })}><LangSwitch /></Row>
              <Row label={t({ en: "Theme", fr: "Thème", zh: "主题" })}><ThemeToggle /></Row>
              <Row label={t({ en: "Units", fr: "Unités", zh: "单位" })}>{t({ en: "metric · vehicles/hour · €", fr: "métrique · véhicules/heure · €", zh: "公制 · 辆/小时 · €" })}</Row>
              <Row label={t({ en: "Dashboard density", fr: "Densité des tableaux", zh: "看板密度" })}><Soon t={t} /></Row>
            </Card>
          )}

          {tab === "system" && (
            <Card title={t({ en: "Documentation & system", fr: "Documentation et système", zh: "文档与系统" })}>
              <Row label={t({ en: "Documentation", fr: "Documentation", zh: "文档" })}><a href={`${SITE_URL}/docs`} target="_blank" rel="noreferrer" className="text-acid hover:underline">{SITE_URL}/docs ↗</a></Row>
              <Row label={t({ en: "Twin", fr: "Jumeau", zh: "孪生" })}>{on(sys?.twin)}</Row>
              <Row label="OpenClaw">{on(sys?.gateway)}</Row>
              <Row label="Chat">{on(sys?.copilot)}</Row>
              <Row label="Node.js"><span className="font-mono text-[12px]">{sys?.node ?? "–"}</span></Row>
              <Row label="Version"><span className="font-mono text-[12px]">web app beta</span></Row>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
