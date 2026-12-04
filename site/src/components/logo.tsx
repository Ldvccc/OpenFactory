import Link from "next/link";

// OpenFactory mark: a chamfered pixel "C" with three detached pixels (team logo).
const MARK = ["......######", ".....#######", "#...###.....", "....###.....", ".#..###.....", "....###.....", ".....#######", "......######"];

export function LogoMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={(size * 8) / 12} viewBox="0 0 12 8" shapeRendering="crispEdges" aria-hidden className="shrink-0">
      {MARK.flatMap((row, y) =>
        [...row].map((c, x) =>
          c === "#" ? <rect key={`${x}-${y}`} x={x + 0.06} y={y + 0.06} width={0.88} height={0.88} fill="var(--color-acid)" opacity={x < 3 ? 0.85 : 0.72 + ((x + y) % 3) * 0.14} /> : null,
        ),
      )}
    </svg>
  );
}

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="OpenFactory">
      <LogoMark />
      <span className="text-[1.1rem] font-medium tracking-[-0.03em] text-ink">OpenFactory</span>
    </Link>
  );
}
