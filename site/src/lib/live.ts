"use client";

import { useEffect, useState } from "react";

export type Live = {
  live: boolean;
  t?: number | null;
  oee?: number | null;
  vph?: number | null;
  target?: number | null;
  produced?: number | null;
  lostEur?: number | null;
  stations?: { id: string; name: string; andon: string; status: string; load: number | null }[];
  buffers?: { level: number | null; max: number | null }[];
  agent?: string | null;
};

/** Polls the site's /api/live route (server side read of the twin) every 3 s. */
export function useLive(): Live | null {
  const [data, setData] = useState<Live | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/live", { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => alive && setData(d))
        .catch(() => alive && setData({ live: false }));
    load();
    const id = setInterval(load, 3000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);
  return data;
}
