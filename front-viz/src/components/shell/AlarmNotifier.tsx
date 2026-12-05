"use client";

// Announces new unacknowledged critical alarms anywhere in the app: a beep and/or a desktop notification,
// depending on the Settings > Notifications preferences. Reads the twin's real alarm list from the app's
// single poll (TwinProvider), no extra request.
import { useEffect, useRef } from "react";
import { useTwinData } from "@/lib/TwinProvider";

const SOUND_KEY = "of.alarms.sound";
const NOTIFY_KEY = "of.alarms.notify";

export function beep() {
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

type Alarm = { id: string; state: string; severity: string; text?: string; message?: string; station?: string };

export default function AlarmNotifier() {
  const { raw } = useTwinData();
  const seen = useRef<Set<string> | null>(null);
  const alarms: Alarm[] | null = raw ? (raw.alarms ?? []) : null;
  const key = alarms ? alarms.filter((a) => a.state === "active_unack" && a.severity === "critical").map((a) => a.id).join(",") : null;

  useEffect(() => {
    if (key == null || !alarms) return;
    const critical = alarms.filter((a) => a.state === "active_unack" && a.severity === "critical");
    // First read: remember what is already there, announce only what comes next.
    if (seen.current == null) {
      seen.current = new Set(critical.map((a) => a.id));
      return;
    }
    const fresh = critical.filter((a) => !seen.current!.has(a.id));
    fresh.forEach((a) => seen.current!.add(a.id));
    if (!fresh.length) return;
    try {
      if (localStorage.getItem(SOUND_KEY) === "1") beep();
      if (localStorage.getItem(NOTIFY_KEY) === "1" && typeof Notification !== "undefined" && Notification.permission === "granted") {
        const a = fresh[0];
        new Notification(`Critical alarm${a.station ? ` · ${a.station}` : ""}`, { body: a.text ?? a.message ?? "New critical alarm in OpenFactory.", tag: a.id });
      }
    } catch {
      /* storage or notifications unavailable */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}
