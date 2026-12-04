"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useTwin } from "./useTwin";

type TwinData = ReturnType<typeof useTwin> & {
  /** Line throughput (veh/h), one point per simulated minute, last 60 minutes. */
  history: number[];
};

const TwinContext = createContext<TwinData | null>(null);

/** One poll of the twin for the whole app: every page reads the same state. */
export function TwinProvider({ children }: { children: ReactNode }) {
  const twin = useTwin();
  const [history, setHistory] = useState<number[]>([]);
  const lastT = useRef(-1);

  const t = twin.state?.t;
  const vph = twin.state?.kpis.throughputPerHour;
  useEffect(() => {
    if (t == null || vph == null) return;
    if (t < lastT.current) setHistory([]); // twin reset
    if (t !== lastT.current) setHistory((h) => [...h, vph].slice(-60));
    lastT.current = t;
  }, [t, vph]);

  return <TwinContext.Provider value={{ ...twin, history }}>{children}</TwinContext.Provider>;
}

export function useTwinData(): TwinData {
  const ctx = useContext(TwinContext);
  if (!ctx) throw new Error("useTwinData must be used inside <TwinProvider>");
  return ctx;
}
