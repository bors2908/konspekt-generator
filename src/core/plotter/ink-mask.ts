// Clockwise neighbours, starting at north. The order also breaks routing ties.
const dx = [0, 1, 1, 1, 0, -1, -1, -1];
const dy = [-1, -1, 0, 1, 1, 1, 0, -1];

const inkAlphaThreshold = 72;

/** Builds a padded ink mask and thins it to a one-pixel skeleton. */
export function skeletonize(rgba: Uint8Array, width: number, height: number) {
  const stride = width + 2;
  const mask = new Uint8Array(stride * (height + 2));
  const ink: number[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (rgba[(y * width + x) * 4 + 3]! < inkAlphaThreshold) continue;
      const p = (y + 1) * stride + x + 1;
      mask[p] = 1;
      ink.push(p);
    }
  }
  const steps = dx.map((x, i) => x + dy[i]! * stride);
  thin(mask, ink, steps);
  return { mask, ink, steps, stride };
}

/** Guo–Hall thinning. Apply each subiteration simultaneously to preserve connectivity. */
function thin(mask: Uint8Array, ink: number[], steps: number[]) {
  let changed: boolean;
  do {
    changed = false;
    for (const pass of [0, 1]) {
      const remove: number[] = [];
      for (const p of ink) {
        if (!mask[p]) continue;
        const n = mask[p + steps[0]!]!, ne = mask[p + steps[1]!]!;
        const e = mask[p + steps[2]!]!, se = mask[p + steps[3]!]!;
        const s = mask[p + steps[4]!]!, sw = mask[p + steps[5]!]!;
        const w = mask[p + steps[6]!]!, nw = mask[p + steps[7]!]!;
        const components = (1 - n) * (ne | e) + (1 - e) * (se | s)
          + (1 - s) * (sw | w) + (1 - w) * (nw | n);
        if (components !== 1) continue;
        const pairs = Math.min((nw | n) + (ne | e) + (se | s) + (sw | w),
          (n | ne) + (e | se) + (s | sw) + (w | nw));
        const keep = pass === 0 ? (s | sw | (1 - nw)) & w : (n | ne | (1 - se)) & e;
        if (pairs >= 2 && pairs <= 3 && !keep) remove.push(p);
      }
      for (const p of remove) mask[p] = 0;
      if (remove.length) changed = true;
    }
  } while (changed);
}
