// Pixel icons (8x8 grids drawn as crisp SVG squares) and generated agent avatars.

const ICONS = {
  dashboard: [
    "...##...",
    "..####..",
    ".######.",
    "########",
    ".##..##.",
    ".##..##.",
    ".##..##.",
    ".######.",
  ],
  console: [
    "########",
    "#......#",
    "#.#....#",
    "#..#...#",
    "#.#..###",
    "#......#",
    "########",
    "........",
  ],
  supervision: [
    "........",
    "..####..",
    ".#....#.",
    "#..##..#",
    "#..##..#",
    ".#....#.",
    "..####..",
    "........",
  ],
  agents: [
    "...##...",
    "########",
    "#.#..#.#",
    "#......#",
    "#.####.#",
    "########",
    ".#....#.",
    ".#....#.",
  ],
  alert: [
    "...##...",
    "..####..",
    ".######.",
    ".######.",
    ".######.",
    "########",
    "........",
    "...##...",
  ],
  history: [
    "..####..",
    ".#....#.",
    "#..#...#",
    "#..#...#",
    "#..###.#",
    "#......#",
    ".#....#.",
    "..####..",
  ],
  search: [
    ".####...",
    "#....#..",
    "#....#..",
    "#....#..",
    ".####...",
    "....##..",
    ".....##.",
    "......##",
  ],
  factory: [
    ".#......",
    ".#......",
    ".#.#..#.",
    ".####.##",
    "########",
    "#.##.#.#",
    "########",
    "########",
  ],
  cube: [
    "...##...",
    ".##..##.",
    "#......#",
    "#.####.#",
    "##.##.##",
    "#..##..#",
    ".#.##.#.",
    "...##...",
  ],
  check: [
    "........",
    ".......#",
    "......##",
    "#....##.",
    "##..##..",
    ".####...",
    "..##....",
    "........",
  ],
  exit: [
    "####....",
    "#.......",
    "#....#..",
    "#.######",
    "#....#..",
    "#.......",
    "####....",
    "........",
  ],
  calendar: [
    "########",
    "#.#..#.#",
    "########",
    "#......#",
    "#.##.#.#",
    "#......#",
    "#.#.##.#",
    "########",
  ],
  chat: [
    "########",
    "#......#",
    "#.####.#",
    "#......#",
    "#.##...#",
    "########",
    ".##.....",
    ".#......",
  ],
  flow: [
    "###.....",
    "#.#.....",
    "###.....",
    ".#......",
    ".####...",
    "....#...",
    "...###..",
    "...#.#..",
  ],
  plug: [
    "..#..#..",
    "..#..#..",
    ".######.",
    ".#....#.",
    ".#....#.",
    "..####..",
    "...##...",
    "...##...",
  ],
  book: [
    "######..",
    "#....##.",
    "#.##.#.#",
    "#....#.#",
    "#.##.#.#",
    "#....#.#",
    "######.#",
    ".#######",
  ],
  play: [
    ".#......",
    ".##.....",
    ".###....",
    ".####...",
    ".####...",
    ".###....",
    ".##.....",
    ".#......",
  ],
  bell: [
    "...##...",
    "..####..",
    ".######.",
    ".######.",
    ".######.",
    "########",
    "........",
    "...##...",
  ],
  bellOff: [
    "#..##...",
    ".#.###..",
    ".##.###.",
    ".###.##.",
    ".####.#.",
    "######.#",
    "......#.",
    "...##..#",
  ],
  settings: [
    "...##...",
    ".#.##.#.",
    "..####..",
    "###..###",
    "###..###",
    "..####..",
    ".#.##.#.",
    "...##...",
  ],
  info: [
    "..####..",
    ".#....#.",
    "#..##..#",
    "#......#",
    "#..##..#",
    "#..##..#",
    ".#....#.",
    "..####..",
  ],
} as const;

export type PixelIconName = keyof typeof ICONS;

export function PixelIcon({ name, size = 16, className }: { name: PixelIconName; size?: number; className?: string }) {
  const grid = ICONS[name];
  return (
    <svg width={size} height={size} viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden className={className}>
      {grid.flatMap((row, y) =>
        [...row].map((c, x) => (c === "#" ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="currentColor" /> : null)),
      )}
    </svg>
  );
}

function hash(text: string) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** Symmetric 5x5 identicon: each agent gets its own stable pixel face. */
export function AgentAvatar({ seed, size = 40, color = "var(--color-acid)", bg = "var(--avatar-bg)" }: { seed: string; size?: number; color?: string; bg?: string }) {
  const h = hash(seed);
  const cells: [number, number][] = [];
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 3; x++)
      if ((h >> (y * 3 + x)) & 1) {
        cells.push([x, y]);
        if (x < 2) cells.push([4 - x, y]);
      }
  return (
    <svg width={size} height={size} viewBox="-1 -1 7 7" shapeRendering="crispEdges" aria-hidden className="shrink-0">
      <rect x={-1} y={-1} width={7} height={7} fill={bg} />
      {cells.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={color} />
      ))}
    </svg>
  );
}

/** OpenFactory mark: a chamfered pixel "C" with three detached pixels (team logo). */
const MARK = [
  "......######",
  ".....#######",
  "#...###.....",
  "....###.....",
  ".#..###.....",
  "....###.....",
  ".....#######",
  "......######",
];
export function LogoMark({ size = 24, color = "var(--color-acid)" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={(size * 8) / 12} viewBox="0 0 12 8" shapeRendering="crispEdges" aria-hidden className="shrink-0">
      {MARK.flatMap((row, y) =>
        [...row].map((c, x) =>
          c === "#" ? <rect key={`${x}-${y}`} x={x + 0.06} y={y + 0.06} width={0.88} height={0.88} fill={color} opacity={x < 3 ? 0.85 : 0.75 + ((x + y) % 3) * 0.12} /> : null,
        ),
      )}
    </svg>
  );
}
