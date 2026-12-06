"use client";

import { useEffect, useState } from "react";

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%/<>";

// Decrypted text (React Bits / Fancy Components idea): letters scramble, then lock in from left to right.
// Meant for short mono labels (eyebrows). Screen readers get the real text right away.
export function DecryptText({ text, delay = 0, speed = 28 }: { text: string; delay?: number; speed?: number }) {
  const [shown, setShown] = useState(text);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0, timer: ReturnType<typeof setInterval> | undefined;
    const start = setTimeout(() => {
      timer = setInterval(() => {
        frame++;
        const locked = Math.floor(frame / 2); // two scrambles per letter
        setShown(
          [...text].map((c, i) => (i < locked || c === " " || c === "·" ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join(""),
        );
        if (locked >= text.length) clearInterval(timer);
      }, speed);
    }, delay);
    return () => { clearTimeout(start); clearInterval(timer); };
  }, [text, delay, speed]);

  return (
    <span aria-label={text}>
      <span aria-hidden>{shown}</span>
    </span>
  );
}
