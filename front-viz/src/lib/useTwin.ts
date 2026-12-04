"use client";

import { useEffect, useRef, useState } from "react";
import {
  ActionCatalogue,
  fetchActions,
  fetchEvents,
  fetchTwinState,
  LiveTwinState,
  TwinEvent,
} from "./twinClient";

const MAX_EVENTS = 400;

/** État du jumeau (1 s), journal `/events` (1 s) et catalogue `/actions` (une fois). */
export function useTwin() {
  const [state, setState] = useState<LiveTwinState | null>(null);
  const [events, setEvents] = useState<TwinEvent[]>([]);
  const [actions, setActions] = useState<ActionCatalogue | null>(null);
  const sinceRef = useRef(0);
  const lastTRef = useRef(-1);

  useEffect(() => {
    let active = true;

    const tick = async () => {
      const s = await fetchTwinState();
      if (!active) return;

      // Reset du jumeau (bouton du backend) : le temps et les ids d'événements repartent de 0.
      if (s.source === "live" && s.t < lastTRef.current) {
        sinceRef.current = 0;
        setEvents([]);
      }
      lastTRef.current = s.t;
      setState(s);

      if (s.source === "live") {
        const fresh = await fetchEvents(sinceRef.current);
        if (!active || !fresh || fresh.length === 0) return;
        sinceRef.current = fresh[fresh.length - 1].id;
        setEvents((prev) => {
          const resetIdx = fresh.findLastIndex((e) => e.type === "reset");
          const base = resetIdx >= 0 ? fresh.slice(resetIdx) : [...prev, ...fresh];
          return base.slice(-MAX_EVENTS);
        });
      }
    };

    let actionsLoaded = false;
    const loadActions = async () => {
      const a = await fetchActions();
      if (active && a) {
        actionsLoaded = true;
        setActions(a);
      }
    };

    tick();
    loadActions();
    const id = setInterval(tick, 1000);
    // Le catalogue change rarement : nouvelle tentative tant qu'il n'est pas chargé.
    const idActions = setInterval(() => {
      if (!actionsLoaded) loadActions();
    }, 5000);
    return () => {
      active = false;
      clearInterval(id);
      clearInterval(idActions);
    };
  }, []);

  return { state, events, actions };
}
