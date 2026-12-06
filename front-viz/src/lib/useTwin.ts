"use client";

import { useEffect, useRef, useState } from "react";
import { ActionCatalogue, catalogueFrom, fetchEvents, fetchRawState, lastEventSeq, LiveTwinState, toState, TwinEvent } from "./twinClient";

const MAX_EVENTS = 400;

/* eslint-disable @typescript-eslint/no-explicit-any */
export type RawState = Record<string, any>;

/**
 * The app's only poll of the twin: one `GET /state?view=all` per second. The mapped state, the raw state
 * (business pages), the option catalogue and the journal all come from it. `/events` is only called when
 * the state shows events the page has not received yet.
 */
export function useTwin() {
  const [state, setState] = useState<LiveTwinState | null>(null);
  const [raw, setRaw] = useState<RawState | null>(null);
  const [events, setEvents] = useState<TwinEvent[]>([]);
  const [actions, setActions] = useState<ActionCatalogue | null>(null);
  const sinceRef = useRef(0);
  const lastTRef = useRef(-1);

  useEffect(() => {
    let active = true;
    let busy = false;

    const tick = async () => {
      if (busy) return; // a slow twin must not pile up requests
      busy = true;
      try {
        const r = await fetchRawState();
        if (!active) return;
        if (!r) {
          // Twin unreachable: keep the last values received, marked offline (cached), never invent new ones.
          setState((prev) => (prev ? { ...prev, source: "offline" } : null));
          return;
        }
        const s = toState(r);
        // Twin reset (backend button): time and event numbers restart from 0.
        if (s.t < lastTRef.current) {
          sinceRef.current = 0;
          setEvents([]);
        }
        lastTRef.current = s.t;
        setRaw(r);
        setState(s);
        const cat = catalogueFrom(r);
        setActions((prev) => (JSON.stringify(prev) === JSON.stringify(cat) ? prev : cat));

        if (lastEventSeq(r) <= sinceRef.current) return;
        const fetched = await fetchEvents(sinceRef.current);
        if (!active || !fetched || fetched.length === 0) return;
        // Reception time: used to merge this journal with the ops service's.
        const receivedAt = Date.now();
        const fresh = fetched.map((e) => ({ ...e, receivedAt }));
        sinceRef.current = fresh[fresh.length - 1].id;
        setEvents((prev) => {
          const resetIdx = fresh.findLastIndex((e) => e.type === "reset");
          const base = resetIdx >= 0 ? fresh.slice(resetIdx) : [...prev, ...fresh];
          return base.slice(-MAX_EVENTS);
        });
      } finally {
        busy = false;
      }
    };

    tick();
    const id = setInterval(tick, 1000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  return { state, raw, events, actions };
}
