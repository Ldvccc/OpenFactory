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
      if (!s) {
        // Twin unreachable: keep the last values received, marked offline (cached), never invent new ones.
        setState((prev) => (prev ? { ...prev, source: "offline" } : null));
        return;
      }

      // Reset du jumeau (bouton du backend) : le temps et les ids d'événements repartent de 0.
      if (s.source === "live" && s.t < lastTRef.current) {
        sinceRef.current = 0;
        setEvents([]);
      }
      lastTRef.current = s.t;
      setState(s);

      if (s.source === "live") {
        const fetched = await fetchEvents(sinceRef.current);
        if (!active || !fetched || fetched.length === 0) return;
        // Heure de réception : sert à fusionner ce journal avec celui du service ops.
        const receivedAt = Date.now();
        const fresh = fetched.map((e) => ({ ...e, receivedAt }));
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
