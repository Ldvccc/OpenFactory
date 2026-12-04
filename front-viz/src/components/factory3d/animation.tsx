"use client";

// Boucle d'animation unique : un seul useFrame parcourt tous les objets animés enregistrés.
// Les composants ne font que s'enregistrer (useTick) ; ils ne lisent jamais d'autre source que /state.

import { createContext, ReactNode, useContext, useEffect, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";

export type TickFn = (elapsed: number, dt: number) => void;

const TickContext = createContext<Set<{ current: TickFn }> | null>(null);

export function AnimationLoop({ children }: { children: ReactNode }) {
  const [subscribers] = useState(() => new Set<{ current: TickFn }>());
  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.1); // évite les sauts après un onglet en arrière-plan
    const t = clock.elapsedTime;
    subscribers.forEach((s) => s.current(t, dt));
  });
  return <TickContext.Provider value={subscribers}>{children}</TickContext.Provider>;
}

/** Enregistre `fn` dans la boucle commune ; la dernière version de `fn` est toujours utilisée. */
export function useTick(fn: TickFn) {
  const subs = useContext(TickContext);
  const ref = useRef(fn);
  useEffect(() => {
    ref.current = fn;
  });
  useEffect(() => {
    if (!subs) return;
    subs.add(ref);
    return () => {
      subs.delete(ref);
    };
  }, [subs]);
}

/**
 * Phase d'animation qui avance à la vitesse `speed` (0 = figé) : une machine qui ralentit ou
 * s'arrête garde sa position au lieu de sauter.
 */
export function usePhase(speed: number) {
  const phase = useRef(0);
  const target = useRef(speed);
  const current = useRef(speed);
  useEffect(() => {
    target.current = speed;
  }, [speed]);
  useTick((_, dt) => {
    // Lissage de la vitesse pour des démarrages / arrêts progressifs.
    const gap = target.current - current.current;
    current.current = Math.abs(gap) < 0.005 ? target.current : current.current + gap * Math.min(1, dt * 3);
    if (current.current !== 0) phase.current += dt * current.current;
  });
  return phase;
}
