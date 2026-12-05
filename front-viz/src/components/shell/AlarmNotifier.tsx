"use client";

// Announces new unacknowledged critical alarms anywhere in the app: a beep and/or a desktop notification,
// depending on the Settings > Notifications preferences. Reads the twin's real alarm list.
import { useEffect, useRef } from "react";
import { API } from "@/lib/twinClient";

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
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    let active = true;
    const check = async () => {
      try {
        const res = await fetch(`${API}/alarms`, { cache: "no-store", signal: AbortSignal.timeout(3000) });
        if (!res.ok) return;
        const alarms: Alarm[] = (await res.json()).alarms ?? [];
        const critical = alarms.filter((a) => a.state === "active_unack" && a.severity === "critical");
        if (!active) return;
        // First read: remember what is already there, announce only what comes next.
        if (seen.current == null) {
          seen.current = new Set(critical.map((a) => a.id));
          return;
        }
        const fresh = critical.filter((a) => !seen.current!.has(a.id));
        fresh.forEach((a) => seen.current!.add(a.id));
        if (!fresh.length) return;
        if (localStorage.getItem(SOUND_KEY) === "1") beep();
        if (localStorage.getItem(NOTIFY_KEY) === "1" && typeof Notification !== "undefined" && Notification.permission === "granted") {
          const a = fresh[0];
          new Notification(`Critical alarm${a.station ? ` · ${a.station}` : ""}`, { body: a.text ?? a.message ?? "New critical alarm in OpenFactory.", tag: a.id });
        }
      } catch {
        /* twin unreachable: nothing to announce */
      }
    };
    check();
    const id = setInterval(check, 5000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);
  return null;
}
