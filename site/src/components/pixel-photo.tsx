"use client";

import { useEffect, useRef, useState } from "react";

// Light pixel filter: the photo is drawn on a small canvas (`cells` pixels wide, ~160 is a barely-there texture) and scaled up without smoothing,
// with a light brand-blue wash. On hover the sharp photo fades in on top. Works for any photo, no build step.
export function PixelPhoto({ src, cells = 160, className = "" }: { src: string; cells?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ratio, setRatio] = useState<number | null>(null);

  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      const canvas = ref.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;
      const r = img.naturalHeight / img.naturalWidth;
      canvas.width = cells;
      canvas.height = Math.max(1, Math.round(cells * r));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      setRatio(r); // set from the load callback, not the effect body
    };
    img.src = src;
  }, [src, cells]);

  return (
    <span className={`group relative block overflow-hidden border border-line bg-field ${className}`} style={{ aspectRatio: ratio ? `1 / ${ratio}` : "4 / 5" }}>
      <canvas ref={ref} aria-hidden className="absolute inset-0 size-full" style={{ imageRendering: "pixelated" }} />
      {/* brand wash on the pixel version only */}
      <span aria-hidden className="absolute inset-0 bg-acid/5 mix-blend-multiply transition-opacity duration-500 group-hover:opacity-0" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" loading="lazy" className="absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
    </span>
  );
}
