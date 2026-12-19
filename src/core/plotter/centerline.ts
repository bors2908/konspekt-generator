import { simplifyTrail, type Point, type Trail } from './geometry.ts';
import { skeletonize } from './ink-mask.ts';

const dotHalfWidth = 0.06;

/** Turns the ink mask into pen paths, with coordinates at pixel centres. */
export function centerlines(
  rgba: Uint8Array, width: number, height: number, origin: Point, size: Point,
): Trail[] {
  const { mask, ink, steps, stride } = skeletonize(rgba, width, height);
  const edges = new Uint8Array(mask.length);
  const starts: number[] = [];
  const sx = size.x / width;
  const sy = size.y / height;
  const point = (p: number) => ({
    x: origin.x + (p % stride - 0.5) * sx,
    y: origin.y + (Math.floor(p / stride) - 0.5) * sy,
  });
  const trails: Trail[] = [];
  for (const p of ink) {
    if (!mask[p]) continue;
    let links = 0;
    for (let d = 0; d < 8; d++) {
      if (!mask[p + steps[d]!]) continue;
      // A shared orthogonal neighbour already connects these pixels.
      if (d % 2 && (mask[p + steps[d - 1]!] || mask[p + steps[(d + 1) % 8]!])) continue;
      edges[p]! |= 1 << d;
      links++;
    }
    if (links % 2) starts.push(p);
    if (!links) {
      const { x, y } = point(p);
      // A zero-length SVG path is skipped by some plotter drivers.
      trails.push([{ x: x - dotHalfWidth, y }, { x: x + dotHalfWidth, y }]);
    }
  }
  // Start open trails at odd-degree vertices, then cover the remaining loops.
  for (const pass of [starts, ink]) {
    for (const start of pass) {
      while (edges[start]) {
        let current = start;
        let previousDirection = -1;
        const trail = [point(current)];
        while (edges[current]) {
          const d = direction(edges[current]!, previousDirection);
          const next = current + steps[d]!;
          edges[current]! &= ~(1 << d);
          edges[next]! &= ~(1 << ((d + 4) % 8));
          trail.push(point(next));
          current = next;
          previousDirection = d;
        }
        trails.push(simplifyTrail(trail));
      }
    }
  }
  return trails;
}

function direction(links: number, previous: number) {
  if (previous < 0) return 31 - Math.clz32(links & -links);
  for (const turn of [0, 1, -1, 2, -2, 3, -3, 4]) {
    const d = (previous + turn + 8) % 8;
    if (links & (1 << d)) return d;
  }
  throw new Error('Empty pen path.');
}
