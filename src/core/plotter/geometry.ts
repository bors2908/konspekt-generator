export interface Point { x: number; y: number }
export type Trail = Point[];

// Douglas–Peucker simplification within a tolerance in millimetres.
export function simplifyTrail(points: Trail): Trail {
  const last = points.length - 1;
  if (last < 2) return points;
  const toleranceSquared = 0.045 ** 2;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[last] = 1;
  const pending: [number, number][] = [[0, last]];
  while (pending.length) {
    const [start, end] = pending.pop()!;
    const a = points[start]!;
    const b = points[end]!;
    const x = b.x - a.x;
    const y = b.y - a.y;
    const length = x * x + y * y;
    let furthest = -1;
    let error = toleranceSquared;
    for (let i = start + 1; i < end; i++) {
      const u = points[i]!.x - a.x;
      const v = points[i]!.y - a.y;
      const fraction = length ? Math.max(0, Math.min(1, (u * x + v * y) / length)) : 0;
      const distance = (u - fraction * x) ** 2 + (v - fraction * y) ** 2;
      if (distance > error) {
        error = distance;
        furthest = i;
      }
    }
    if (furthest < 0) continue;
    keep[furthest] = 1;
    pending.push([start, furthest], [furthest, end]);
  }
  // A tiny closed stroke can simplify to identical endpoints.
  if (points[0]!.x === points[last]!.x && points[0]!.y === points[last]!.y && !keep.subarray(1, last).some(Boolean)) return points;
  return points.filter((_, i) => keep[i]);
}
