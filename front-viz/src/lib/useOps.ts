"use client";

import { useEffect, useRef, useState } from "react";
import { fetchOps, fetchOpsEvents, OpsEvent, OpsSnapshot } from "./opsClient";

const MAX_EVENTS = 300;

/** Service ops des agents (marché, badges, tâches, événements), interrogé toutes les 3 s. */
export function useOps() {
  const [ops, setOps] = useState<OpsSnapshot | null>(null);
  const [events, setEvents] = useState<OpsEvent[]>([]);
  const sinceRef = useRef(0);

  useEffect(() => {
    let active = true;
    const tick = async () => {
      const snap = await fetchOps();
      if (!active) return;
      setOps(snap);
      if (!snap.reachable) return;
      const fresh = await fetchOpsEvents(sinceRef.current);
      // Limite connue : après un POST /reset du service ops, les ids repartent de 1 et les nouveaux
      // événements n'apparaissent qu'après rechargement de la page.
      if (!active || !fresh || fresh.length === 0) return;
      sinceRef.current = fresh[fresh.length - 1].id;
      const receivedAt = Date.now();
      setEvents((prev) => [...prev, ...fresh.map((e) => ({ ...e, receivedAt }))].slice(-MAX_EVENTS));
    };
    tick();
    const id = setInterval(tick, 3000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  return { ops, opsEvents: events };
}
