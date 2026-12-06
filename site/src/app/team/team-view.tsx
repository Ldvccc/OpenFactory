"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { ClawHackBadge } from "@/components/clawhack-badge";
import { PixelPhoto } from "@/components/pixel-photo";
import { DecryptText } from "@/components/decrypt-text";
import { ArrowUpRight } from "@/components/icons";
import { useT } from "@/lib/i18n";

const TEAM = [
  { name: "Sacha Mairesse", linkedin: "https://www.linkedin.com/in/sacha-mairesse/" },
  { name: "Antoine Goffard", linkedin: "https://www.linkedin.com/in/antoine-goffard-1a597a24b/" },
  { name: "Ludovic Blondeau", linkedin: "https://www.linkedin.com/in/ludovic-blondeau17/" },
  { name: "Mathieu Perrin", linkedin: "https://www.linkedin.com/in/mathieu-perrin-44b82b24b/" },
];

// 5x5 mirrored pixel avatar derived from the name (same pixel family as the logo).
function PixelAvatar({ seed, size = 36 }: { seed: string; size?: number }) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const cells: { x: number; y: number }[] = [];
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 3; x++)
      if ((h >>> (y * 3 + x)) & 1) {
        cells.push({ x, y });
        if (x < 2) cells.push({ x: 4 - x, y });
      }
  return (
    <svg width={size} height={size} viewBox="-1 -1 7 7" shapeRendering="crispEdges" aria-hidden className="px-in shrink-0 bg-field">
      {cells.map(({ x, y }) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="var(--color-acid)" style={{ "--d": `${(x + y) * 60}ms` } as CSSProperties} />
      ))}
    </svg>
  );
}

// One infinite column of photos. The list is rendered twice so the -50% translate loops seamlessly.
function PhotoColumn({ photos, down, speed, onOpen }: { photos: string[]; down?: boolean; speed: number; onOpen: (src: string) => void }) {
  return (
    <div className="min-h-0 overflow-hidden">
      <div className={down ? "marquee-down" : "marquee-up"} style={{ "--speed": `${speed}s` } as CSSProperties}>
        {[...photos, ...photos].map((src, i) => (
          <button key={i} type="button" onClick={() => onOpen(src)} className="mb-3 block w-full cursor-zoom-in" aria-label="Open photo">
            <PixelPhoto src={src} />
          </button>
        ))}
      </div>
    </div>
  );
}

// Shown until real photos are dropped in public/site-static/hackathon/.
function PlaceholderColumn({ down, speed, seed }: { down?: boolean; speed: number; seed: number }) {
  const tiles = Array.from({ length: 6 }, (_, i) => (i * 7 + seed) % 5);
  return (
    <div className="min-h-0 overflow-hidden">
      <div className={down ? "marquee-down" : "marquee-up"} style={{ "--speed": `${speed}s` } as CSSProperties}>
        {[...tiles, ...tiles].map((k, i) => (
          <div key={i} className="site-grid mb-3 border border-line bg-field" style={{ aspectRatio: k % 2 ? "4 / 5" : "4 / 3" }} />
        ))}
      </div>
    </div>
  );
}

// Full-screen photo viewer: click to open, arrows to browse, Esc or click outside to close.
function Lightbox({ photos, index, onIndex }: { photos: string[]; index: number; onIndex: (i: number | null) => void }) {
  const go = useCallback((step: number) => onIndex((index + step + photos.length) % photos.length), [index, photos.length, onIndex]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onIndex(null);
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [go, onIndex]);
  const nav = "absolute top-1/2 -translate-y-1/2 border border-white/20 bg-black/40 px-4 py-3 font-mono text-white transition-colors hover:bg-acid";
  return (
    <div role="dialog" aria-modal className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-6 backdrop-blur-sm" onClick={() => onIndex(null)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img key={index} src={photos[index]} alt="" className="rise max-h-full max-w-full object-contain" onClick={(e) => e.stopPropagation()} />
      <button type="button" aria-label="Previous" className={`${nav} left-4`} onClick={(e) => { e.stopPropagation(); go(-1); }}>←</button>
      <button type="button" aria-label="Next" className={`${nav} right-4`} onClick={(e) => { e.stopPropagation(); go(1); }}>→</button>
      <p className="absolute bottom-4 left-1/2 -translate-x-1/2 font-mono text-[0.7rem] tracking-[0.14em] text-white/70">
        {String(index + 1).padStart(2, "0")} / {String(photos.length).padStart(2, "0")} · ESC
      </p>
    </div>
  );
}

export function TeamView({ photos }: { photos: string[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const openSrc = useCallback((src: string) => setOpen(photos.indexOf(src)), [photos]);
  const t = useT();
  // Spread photos across 3 columns; with few photos, every column shows all of them (offset) so none looks empty.
  const cols = [0, 1, 2].map((c) =>
    photos.length >= 9 ? photos.filter((_, i) => i % 3 === c) : [...photos.slice(c), ...photos.slice(0, c)],
  );
  const speeds = [55, 70, 62];

  return (
    <section className="relative min-h-0 flex-1 px-4 pb-4 sm:px-6">
      <div className="corners site-grid relative mx-auto grid h-full max-w-[1400px] overflow-hidden border-x border-b border-line lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {/* who */}
        <div className="relative z-10 flex min-h-0 flex-col px-8 pb-8 pt-12 sm:px-12 md:pt-16">
          <p className="rise eyebrow"><DecryptText text="ClawHack · OpenClaw Shenzhen · 2026" /></p>
          <h1 className="rise display mt-5 text-[2.4rem] text-ink sm:text-[3.2rem]" style={{ "--d": "100ms" } as CSSProperties}>
            {t({ fr: "Quatre builders, une usine ouverte.", en: "Four builders, one open factory.", zh: "四位创作者，一座开放工厂。" })}
          </h1>
          <p className="rise mt-4 max-w-[440px] text-ink-soft" style={{ "--d": "200ms" } as CSSProperties}>
            {t({
              fr: "Construit pendant le hackathon ClawHack à Shenzhen. Tout le code est open source.",
              en: "Built during the ClawHack hackathon in Shenzhen. All the code is open source.",
              zh: "在深圳 ClawHack 黑客松期间打造，所有代码均已开源。",
            })}
          </p>
          <ul className="mt-8 border-l border-t border-line">
            {TEAM.map((m, i) => (
              <li key={m.name} className="rise border-b border-r border-line bg-canvas/70" style={{ "--d": `${300 + i * 90}ms` } as CSSProperties}>
                <a href={m.linkedin} target="_blank" rel="noreferrer" className="group flex items-center gap-4 px-5 py-3 transition-colors hover:bg-field">
                  <PixelAvatar seed={m.name} />
                  <span className="flex-1 text-[1rem] text-ink">{m.name}</span>
                  <span className="flex items-center gap-1 font-mono text-[0.68rem] uppercase tracking-[0.12em] text-muted transition-colors group-hover:text-acid">
                    LinkedIn <ArrowUpRight className="size-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </span>
                </a>
              </li>
            ))}
          </ul>
          <div className="rise mt-auto pt-8" style={{ "--d": "700ms" } as CSSProperties}>
            <ClawHackBadge />
          </div>
        </div>

        {/* photo wall */}
        <div className="marquee-pause fade-y hidden min-h-0 grid-cols-3 gap-3 border-l border-line px-3 lg:grid">
          {photos.length
            ? cols.map((c, i) => <PhotoColumn key={i} photos={c} down={i === 1} speed={speeds[i]} onOpen={openSrc} />)
            : speeds.map((s, i) => <PlaceholderColumn key={i} seed={i} down={i === 1} speed={s / 2} />)}
        </div>
        {open !== null && <Lightbox photos={photos} index={open} onIndex={setOpen} />}
      </div>
    </section>
  );
}
