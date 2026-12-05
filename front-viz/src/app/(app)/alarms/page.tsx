"use client";

// Alarm list (ISA-18.2): active alarms first, unacknowledged ones flashing. The operator acknowledges
// (human token); acknowledging never clears an alarm and never executes anything. An alarm that returned
// to normal stays listed until it has been acknowledged.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PixelIcon } from "@/components/shell/Pixel";
import { Button, Card, Chip, EmptyState, PageHeader } from "@/components/ui";
import { humanPost } from "@/lib/humanApi";
import { ALARM_STATE_LABEL, minutes, SEVERITY_LABEL } from "@/lib/labels";
import { twinApi } from "@/lib/twinClient";
import { useTwinData } from "@/lib/TwinProvider";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Alarm = {
  id: string;
  station: string | null;
  severity: "critical" | "warning" | "info";
  title: string;
  variables: string[];
  raised_at_min: number;
  resolved_at_min: number | null;
  status: "open" | "resolved";
  state: "active_unack" | "active_ack" | "rtn_unack" | "cleared";
  escalated: boolean;
  owner_role: string;
  acknowledged?: boolean;
  acked_by?: string | null;
  acked_at_min?: number | null;
  ack_note?: string;
};
type Counts = { active: number; unacknowledged: number; returned_unacknowledged: number; critical_active: number };

const SEV_STYLE: Record<string, string> = {
  critical: "bg-red-600 text-white",
  warning: "bg-amber-400 text-amber-950",
  info: "bg-sky-100 text-sky-900",
};
const SOUND_KEY = "of.alarms.sound";

function beep() {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "square";
    o.frequency.value = 880;
    g.gain.value = 0.04;
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.25);
  } catch {
    /* audio unavailable */
  }
}

export default function AlarmsPage() {
  const { raw } = useTwinData();
  const [scope, setScope] = useState<"active" | "all">("active");
  const [alarms, setAlarms] = useState<Alarm[] | null>(null);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [minute, setMinute] = useState(0);
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sound, setSound] = useState(false);
  const heard = useRef<Set<string>>(new Set());

  const load = useCallback(async () => {
    try {
      const r = await twinApi<{ alarms: Alarm[]; counts: Counts; minute: number }>(`/alarms?scope=${scope}`);
      setAlarms(r.alarms);
      setCounts(r.counts);
      setMinute(r.minute);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [scope]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const id = setInterval(load, 2000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [load]);

  useEffect(() => {
    try {
      const on = localStorage.getItem(SOUND_KEY) === "1";
      if (on) setTimeout(() => setSound(true), 0);
    } catch {}
    twinApi<{ variables: any[] }>("/variables")
      .then((r) => setLabels(Object.fromEntries(r.variables.map((v) => [v.id, `${v.machine_label} · ${v.label}`]))))
      .catch(() => {});
  }, []);

  // Audible annunciation of new unacknowledged critical alarms.
  useEffect(() => {
    if (!alarms) return;
    const fresh = alarms.filter((a) => a.state === "active_unack" && a.severity === "critical" && !heard.current.has(a.id));
    fresh.forEach((a) => heard.current.add(a.id));
    if (sound && fresh.length) beep();
  }, [alarms, sound]);

  const stations: Record<string, string> = useMemo(
    () => Object.fromEntries(((raw?.stations as any[]) ?? []).map((s) => [s.id, s.name])),
    [raw?.stations],
  );

  const ack = async (id: string | null) => {
    setBusy(id ?? "all");
    setError(null);
    const res = await humanPost(id ? `/alarms/${id}/ack` : "/alarms/ack-all", {});
    setBusy(null);
    if (!res.ok) setError(res.error);
    load();
  };

  const toggleSound = () => {
    const next = !sound;
    setSound(next);
    try {
      localStorage.setItem(SOUND_KEY, next ? "1" : "0");
    } catch {}
    if (next) beep();
  };

  const unacked = counts?.unacknowledged ?? 0;

  return (
    <div className="pb-10">
      <PageHeader eyebrow="Alarm management · ISA-18.2" title="Alarms">
        <Chip tone={counts?.critical_active ? "bad" : "neutral"}>{counts?.critical_active ?? 0} critical active</Chip>
        <Chip tone={counts?.active ? "warn" : "ok"}>{counts?.active ?? 0} active</Chip>
        <Chip tone={unacked ? "bad" : "neutral"}>{unacked} unacknowledged</Chip>
        <span className="mx-1 hidden h-6 w-px bg-line sm:block" aria-hidden />
        <Button
          onClick={toggleSound}
          pressed={sound}
          title={sound ? "Sound on: a beep announces each new critical alarm. Click to mute." : "Sound off: click to beep on each new critical alarm."}
        >
          <PixelIcon name={sound ? "bell" : "bellOff"} size={13} />
          <span className="w-16.5 text-left">{sound ? "Sound on" : "Sound off"}</span>
        </Button>
        <Button tone="ink" disabled={!unacked || busy != null} onClick={() => ack(null)}>
          Acknowledge all
        </Button>
      </PageHeader>

      <div className="px-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex border border-line bg-paper p-0.5" role="group" aria-label="Alarm list scope">
            {(
              [
                ["active", "Active & unacknowledged"],
                ["all", "History"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setScope(k)}
                aria-pressed={scope === k}
                className={`px-3 py-1.5 text-[13px] ${scope === k ? "bg-white font-medium text-ink shadow-sm" : "text-muted hover:text-ink"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="text-[12px] text-muted">
            Acknowledging confirms the alarm was seen. It does not clear it and executes nothing: corrective actions go through the
            decision panel.
          </p>
        </div>
        {error && <p className="mb-3 border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">{error}</p>}

        <Card bodyClassName="p-0">
          {alarms == null ? (
            <EmptyState>Loading alarms…</EmptyState>
          ) : alarms.length === 0 ? (
            <EmptyState>{scope === "active" ? "No active alarm. The line is running normally." : "No alarm recorded yet."}</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] text-[13px]">
                <thead>
                  <tr className="border-b border-line text-left text-[11px] uppercase tracking-wide text-muted">
                    <th className="px-4 py-2.5 font-medium">Priority</th>
                    <th className="px-3 py-2.5 font-medium">State</th>
                    <th className="px-3 py-2.5 font-medium">Station</th>
                    <th className="px-3 py-2.5 font-medium">Alarm</th>
                    <th className="px-3 py-2.5 font-medium">Raised</th>
                    <th className="px-3 py-2.5 font-medium">Duration</th>
                    <th className="px-3 py-2.5 font-medium">Acknowledged</th>
                    <th className="px-4 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {alarms.map((a) => {
                    const unack = a.state === "active_unack" || a.state === "rtn_unack";
                    const active = a.state.startsWith("active");
                    const end = a.resolved_at_min ?? minute;
                    return (
                      <tr key={a.id} className={`border-b border-line align-top ${active ? "" : "text-muted"} ${unack ? "bg-red-50/40" : ""}`}>
                        <td className="px-4 py-2.5">
                          <span className={`inline-block px-2 py-0.5 font-mono text-[11px] font-semibold ${SEV_STYLE[a.severity]} ${a.state === "active_unack" ? "animate-pulse" : ""}`}>
                            {SEVERITY_LABEL[a.severity] ?? a.severity}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="flex items-center gap-1.5">
                            <span className={`size-2 shrink-0 ${unack ? "animate-pulse bg-red-600" : active ? "bg-amber-500" : "bg-slate-300"}`} />
                            {ALARM_STATE_LABEL[a.state] ?? a.state}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">{a.station ? (stations[a.station] ?? a.station) : "Line"}</td>
                        <td className="px-3 py-2.5">
                          <p className={active ? "font-medium text-ink" : ""}>{a.title}</p>
                          {a.variables.length > 0 && (
                            <p className="mt-0.5 text-[11.5px] text-muted">{a.variables.map((v) => labels[v] ?? v).join(" · ")}</p>
                          )}
                          {a.escalated && <p className="mt-0.5 text-[11.5px] text-amber-700">Escalated to {a.owner_role}</p>}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[12px]">t = {a.raised_at_min}</td>
                        <td className="px-3 py-2.5 font-mono text-[12px]">
                          {minutes(end - a.raised_at_min)}
                          {a.resolved_at_min != null && <span className="block text-[11px] text-muted">back to normal at t = {a.resolved_at_min}</span>}
                        </td>
                        <td className="px-3 py-2.5 text-[12px]">
                          {a.acknowledged ? (
                            <>
                              by {a.acked_by === "human" ? "operator" : a.acked_by} at t = {a.acked_at_min}
                              {a.ack_note && <span className="block text-muted">“{a.ack_note}”</span>}
                            </>
                          ) : (
                            <span className="text-red-700">not yet</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {!a.acknowledged && (
                            <Button onClick={() => ack(a.id)} disabled={busy != null}>
                              {busy === a.id ? "…" : "Acknowledge"}
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
