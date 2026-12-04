"use client";

import { useT } from "@/lib/i18n";
import { useLive } from "@/lib/live";
import { AgentMark } from "./agent-mark";

// Product preview drawn as a small pixel factory: six stations, andon lights, buffers, a conveyor with
// moving cars, and the agent's proposal waiting for a human. Uses live twin data when it is running.

const DEFAULT_STATIONS = [
  { id: "stamp", fr: "Emboutissage", en: "Stamping", zh: "冲压" },
  { id: "weld", fr: "Ferrage", en: "Body", zh: "焊装" },
  { id: "paint", fr: "Peinture", en: "Paint", zh: "涂装" },
  { id: "trim", fr: "Habillage", en: "Trim", zh: "内饰" },
  { id: "marry", fr: "Mariage", en: "Marriage", zh: "合装" },
  { id: "qc", fr: "Contrôle", en: "QC", zh: "质检" },
];

const ANDON: Record<string, string> = { green: "#3fcf7a", orange: "#f0b44a", red: "#ff6b5f", blue: "#7c8089" };

export function ProductPreview() {
  const t = useT();
  const live = useLive();
  const demoAndon = ["green", "orange", "green", "green", "green", "green"];

  return (
    <div className="corners border border-line bg-paper text-left">
      {/* window bar */}
      <div className="flex items-center gap-3 border-b border-line px-4 py-2.5">
        <span className="flex gap-1.5">
          <span className="size-2 bg-line" />
          <span className="size-2 bg-line" />
          <span className="size-2 bg-acid" />
        </span>
        <span className="font-mono text-[0.68rem] text-muted">openfactory.app / supervision</span>
        <span className="ml-auto flex items-center gap-2 font-mono text-[0.64rem] text-muted">
          <span className={`size-1.5 ${live?.live ? "blink bg-acid" : "bg-muted"}`} />
          {live?.live
            ? `${t({ fr: "jumeau en direct", en: "live twin", zh: "实时孪生" })} · t+${live.t ?? 0} min`
            : t({ fr: "aperçu", en: "preview", zh: "预览" })}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_300px]">
        {/* the line */}
        <div className="blueprint relative overflow-hidden px-5 pb-6 pt-5">
          <p className="eyebrow">{t({ fr: "Ligne d'assemblage · 60 véh/h", en: "Assembly line · 60 veh/h", zh: "总装线 · 60 辆/小时" })}</p>
          <div className="mt-6 grid grid-cols-6 gap-2">
            {DEFAULT_STATIONS.map((s, i) => {
              const st = live?.stations?.[i];
              const andon = (st?.andon as string) ?? demoAndon[i];
              const color = ANDON[andon] ?? ANDON.green;
              return (
                <div key={s.id} className="flex flex-col items-center">
                  {/* pixel building: roof teeth + body + door */}
                  <svg viewBox="0 0 16 14" className="w-full max-w-[72px]" shapeRendering="crispEdges" aria-hidden>
                    <rect x="1" y="3" width="3" height="2" fill="#2a2d33" />
                    <rect x="5" y="3" width="3" height="2" fill="#2a2d33" />
                    <rect x="9" y="3" width="3" height="2" fill="#2a2d33" />
                    <rect x="12" y="0" width="2" height="5" fill="#2a2d33" />
                    <rect x="1" y="5" width="14" height="9" fill="#1b1d22" />
                    <rect x="3" y="7" width="2" height="2" fill={color} opacity="0.9" />
                    <rect x="6" y="7" width="2" height="2" fill="#3a3d44" />
                    <rect x="9" y="7" width="2" height="2" fill="#3a3d44" />
                    <rect x="6" y="10" width="4" height="4" fill="#0e0f12" />
                    <rect x="13" y="1" width="1" height="1" fill={color} className={andon !== "green" ? "blink" : ""} />
                  </svg>
                  <p className="mt-2 truncate text-center font-mono text-[0.58rem] text-ink-soft">
                    {i + 1}. {t(s)}
                  </p>
                  <p className="font-mono text-[0.56rem]" style={{ color }}>
                    {typeof st?.load === "number" ? `${Math.round(st.load as number)} %` : andon === "orange" ? t({ fr: "usure", en: "wear", zh: "磨损" }) : "ok"}
                  </p>
                </div>
              );
            })}
          </div>

          {/* conveyor + buffers */}
          <div className="relative mt-4 h-5 border-y border-line bg-[#0b0c0e]">
            <div className="absolute inset-0 opacity-40" style={{ backgroundImage: "repeating-linear-gradient(90deg, #2a2d33 0 2px, transparent 2px 10px)" }} />
            {[0, 1, 2, 3, 4].map((n) => (
              <span key={n} className="car absolute top-1/2 -mt-1.5 block h-3 w-6" style={{ animationDelay: `${-n * 2.8}s`, left: "-6%" }}>
                <svg viewBox="0 0 12 6" className="h-full w-full" shapeRendering="crispEdges" aria-hidden>
                  <rect x="2" y="0" width="7" height="2" fill="#c4f03b" />
                  <rect x="0" y="2" width="12" height="2" fill="#c4f03b" />
                  <rect x="2" y="4" width="2" height="2" fill="#eceae4" />
                  <rect x="8" y="4" width="2" height="2" fill="#eceae4" />
                </svg>
              </span>
            ))}
          </div>
          <div className="mt-2 grid grid-cols-5 gap-2 px-[6%]">
            {[0, 1, 2, 3, 4].map((i) => {
              const b = live?.buffers?.[i];
              const pct = b?.level != null && b?.max ? Math.min(100, (100 * b.level) / b.max) : [70, 18, 55, 40, 30][i];
              return (
                <div key={i}>
                  <div className="h-1 bg-line">
                    <div className="h-full bg-ink-soft" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="mt-1 text-center font-mono text-[0.52rem] text-muted">
                    {t({ fr: "tampon", en: "buffer", zh: "缓存" })} {b?.level != null ? `${Math.round(b.level)}/${b.max}` : `${Math.round(pct)}%`}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* agent proposal */}
        <div className="flex flex-col border-t border-line md:border-l md:border-t-0">
          <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
            <AgentMark size={22} />
            <div className="leading-tight">
              <p className="text-[0.8rem] text-ink">of-chief</p>
              <p className="font-mono text-[0.58rem] text-muted">{t({ fr: "agent OpenClaw · via MCP", en: "OpenClaw agent · via MCP", zh: "OpenClaw 智能体 · 经 MCP" })}</p>
            </div>
          </div>
          <div className="flex-1 space-y-2 px-4 py-3 font-mono text-[0.66rem] leading-relaxed">
            <p className="text-muted">› get_state · get_forecast</p>
            <p className="text-muted">› simulate A · B · C</p>
            <p className="type-in text-ink-soft">
              {t({
                  fr: "Usure du ferrage détectée. Option B : maintenance à la pause. 0 véhicule perdu, 4 000 €.",
                  en: "Body-shop wear detected. Option B: maintenance at break time. 0 vehicles lost, €4,000.",
                  zh: "检测到焊装磨损。方案 B：休息时维护。损失 0 辆，4,000 欧元。",
                })}
            </p>
          </div>
          <div className="grid grid-cols-3 border-t border-line text-center font-mono text-[0.6rem]">
            {[
              ["A", "−18", "54k €"],
              ["B", "0", "4k €"],
              ["C", "−6", "21k €"],
            ].map(([o, v, c]) => (
              <div key={o} className={`px-2 py-2 ${o === "B" ? "bg-acid/10 text-acid" : "text-muted"} border-r border-line last:border-r-0`}>
                <p>{o}</p>
                <p className="text-ink-soft">{v} {t({ fr: "véh", en: "veh", zh: "辆" })}</p>
                <p>{c}</p>
              </div>
            ))}
          </div>
          <div className="flex gap-2 border-t border-line p-3">
            <span className="flex-1 bg-acid py-1.5 text-center text-[0.72rem] font-medium text-canvas">{t({ fr: "Valider B", en: "Approve B", zh: "批准 B" })}</span>
            <span className="flex-1 border border-line py-1.5 text-center text-[0.72rem] text-ink-soft">{t({ fr: "Refuser", en: "Reject", zh: "拒绝" })}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
