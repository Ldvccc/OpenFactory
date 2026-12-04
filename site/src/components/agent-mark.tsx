// Pixel mark for an agent (one colour per agent, see docs/design/README.md).
const cells = [
  [0, 1, 0, 1, 0],
  [1, 1, 1, 0, 1],
  [0, 1, 1, 1, 0],
  [1, 0, 1, 1, 1],
  [0, 1, 0, 1, 0],
];

export function AgentMark({ color = "var(--color-acid)", size = 28 }: { color?: string; size?: number }) {
  return (
    <svg viewBox="0 0 5 5" width={size} height={size} aria-hidden shapeRendering="crispEdges">
      {cells.flatMap((row, y) =>
        row.map((on, x) =>
          on ? <rect key={`${x}-${y}`} x={x + 0.08} y={y + 0.08} width={0.84} height={0.84} fill={color} opacity={(x + y) % 3 === 0 ? 0.45 : 1} /> : null,
        ),
      )}
    </svg>
  );
}
