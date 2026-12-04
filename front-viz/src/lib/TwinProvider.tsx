"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { API } from "./twinClient";
import { useTwin } from "./useTwin";

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Raw twin state (contract shared/schema/factory_state.schema.json), read as is. */
export type RawState = Record<string, any>;

/** One sample per simulated minute, for business charts. */
export type Sample = { t: number; vph: number; oee: number | null; produced: number | null; reference: number | null; lostEur: number | null };

type TwinData = ReturnType<typeof useTwin> & {
  raw: RawState | null;
  samples: Sample[];
  /** Line throughput history (veh/h), kept for the small sparkline. */
  history: number[];
};

const TwinContext = createContext<TwinData | null>(null);
const MAX_SAMPLES = 480;

/** One poll of the twin for the whole app: every page reads the same state. */
export function TwinProvider({ children }: { children: ReactNode }) {
  const twin = useTwin();
  const [raw, setRaw] = useState<RawState | null>(null);
  const [samples, setSamples] = useState<Sample[]>([]);
  const lastT = useRef(-1);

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
        const t = s.clock?.sim_minute ?? 0;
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
  return <TwinContext.Provider value={{ ...twin, raw, samples, history }}>{children}</TwinContext.Provider>;
}

export function useTwinData(): TwinData {
  const ctx = useContext(TwinContext);
  if (!ctx) throw new Error("useTwinData must be used inside <TwinProvider>");
  return ctx;
}
