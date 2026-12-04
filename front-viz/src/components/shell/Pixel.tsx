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
export function AgentAvatar({ seed, size = 40, color = "#c4f03b", bg = "#0b0c0e" }: { seed: string; size?: number; color?: string; bg?: string }) {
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
