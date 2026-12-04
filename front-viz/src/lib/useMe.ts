"use client";

import { useEffect, useState } from "react";
import type { Account } from "./accounts";

export type Me = { authRequired: boolean; user: Account | null; org: { name: string; legal: string; site: string; line: string; stations: number; timezone: string } };

// One fetch per page load, shared by every component that asks.
let pending: Promise<Me | null> | null = null;
const load = () => (pending ??= fetch("/api/auth/me", { cache: "no-store" }).then((r) => r.json() as Promise<Me>).catch(() => null));

export function useMe(): Me | null {
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    let active = true;
    load().then((m) => active && setMe(m));
    return () => {
      active = false;
    };
  }, []);
  return me;
}

export async function signOut() {
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
  pending = null;
  window.location.href = "/login";
}
