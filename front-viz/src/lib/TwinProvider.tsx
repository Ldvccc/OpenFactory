"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { API } from "./twinClient";
import { useTwin } from "./useTwin";

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Raw twin state (contract shared/schema/factory_state.schema.json), read as is. */
export type RawState = Record<string, any>;

/** One sample per simulated minute, for business charts. */
export type Sample = { t: number; vph: number; oee: number | null; produced: number | null; reference: number | null; lostEur: number | null };

/** Freshness of the data on screen: live, frozen (clock running but no new minute) or offline. */
export type LinkStatus = { status: "live" | "stale" | "offline" | "connecting"; since: number | null };

type TwinData = ReturnType<typeof useTwin> & {
  raw: RawState | null;
  samples: Sample[];
  /** Line throughput history (veh/h), kept for the small sparkline. */
  history: number[];
  link: LinkStatus;
};

const OFFLINE_AFTER_MS = 6000;

const TwinContext = createContext<TwinData | null>(null);
const MAX_SAMPLES = 480;

/** One poll of the twin for the whole app: every page reads the same state. */
export function TwinProvider({ children }: { children: ReactNode }) {
  const twin = useTwin();
  const [raw, setRaw] = useState<RawState | null>(null);
  const [samples, setSamples] = useState<Sample[]>([]);
  const lastT = useRef(-1);
  const lastOk = useRef<number | null>(null);
  const lastChange = useRef<number | null>(null);
  const clockRef = useRef<{ paused: boolean; speed: number; ended: boolean }>({ paused: false, speed: 60, ended: false });
  const sawAdvance = useRef(false); // the clock has advanced at least once: a stop is then meaningful
  const [link, setLink] = useState<LinkStatus>({ status: "connecting", since: null });

  // Freshness watchdog: a SCADA must never show old values as if they were live.
  useEffect(() => {
    const id = setInterval(() => {
      const now = Date.now();
      let next: LinkStatus;
      if (lastOk.current == null) next = { status: "connecting", since: null };
      else if (now - lastOk.current > OFFLINE_AFTER_MS) next = { status: "offline", since: lastOk.current };
      else {
        const { paused, speed, ended } = clockRef.current;
        // One simulated minute takes 60/speed real seconds; allow three of them (at least 8 s).
        // A paused clock or an ended shift is a normal stop, not frozen data.
        const limit = Math.max(8000, (3 * 60000) / Math.max(1, speed));
        next = sawAdvance.current && !paused && !ended && lastChange.current != null && now - lastChange.current > limit
          ? { status: "stale", since: lastChange.current }
          : { status: "live", since: null };
      }
      setLink((prev) => (prev.status === next.status && prev.since === next.since ? prev : next));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch(`${API}/state?view=summary`, { cache: "no-store", signal: AbortSignal.timeout(2500) });
        if (!res.ok) return;
        const body = await res.json();
        if (!active || !body.state) return;
        const s = body.state;
        setRaw(s);
        const now = Date.now();
        lastOk.current = now;
        const t = s.clock?.sim_minute ?? 0;
        clockRef.current = { paused: !!s.clock?.paused, speed: s.clock?.speed ?? 60, ended: t >= (s.clock?.shift_duration_min ?? Infinity) };
        if (lastT.current >= 0 && t > lastT.current) sawAdvance.current = true;
        if (t < lastT.current) sawAdvance.current = false; // reset: wait for the clock to move again
        if (t !== lastT.current || lastChange.current == null || s.clock?.paused) lastChange.current = now;
        if (t < lastT.current) setSamples([]);
        if (t !== lastT.current) {
          const k = s.kpis ?? {};
          setSamples((prev) =>
            [...prev, { t, vph: k.throughput_vph ?? 0, oee: k.oee_pct ?? null, produced: k.vehicles_produced ?? null, reference: k.reference_veh ?? null, lostEur: k.lost_value_eur ?? null }].slice(-MAX_SAMPLES),
          );
        }
        lastT.current = t;
      } catch {
        /* twin unreachable: pages fall back to the mapped state */
      }
    };
    load();
    const id = setInterval(load, 2000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  const history = samples.map((s) => s.vph);
  return <TwinContext.Provider value={{ ...twin, raw, samples, history, link }}>{children}</TwinContext.Provider>;
}

export function useTwinData(): TwinData {
  const ctx = useContext(TwinContext);
  if (!ctx) throw new Error("useTwinData must be used inside <TwinProvider>");
  return ctx;
}
