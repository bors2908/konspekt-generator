import fontkit, { type Font } from '@pdf-lib/fontkit';
import { Resvg } from '@resvg/resvg-js';
import { centerlines } from './centerline.ts';
import type { Trail } from './geometry.ts';

const svgNamespace = 'http://www.w3.org/2000/svg';
const textPixelsPerMm = 40;
const wordCacheLimit = 4096;

export function createWordTracer(fontBytes: Uint8Array, size: number) {
  const font = fontkit.create(fontBytes);
  const words = new Map<string, Trail[]>();
  return (text: string) => {
    const cached = words.get(text);
    if (cached) return cached;
    const trails = traceWord(font, text, size);
    if (words.size >= wordCacheLimit) words.clear();
    words.set(text, trails);
    return trails;
  };
}

// Shape with the same font as the layout, then use the centre of its ink
// silhouette so the plotter draws each stroke instead of a letter outline.
function traceWord(font: Font, text: string, size: number): Trail[] {
  const run = font.layout(text);
  let advanceX = 0;
  let advanceY = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const paths: string[] = [];
  run.glyphs.forEach((glyph, i) => {
    const position = run.positions[i]!;
    const x = advanceX + position.xOffset;
    const y = advanceY + position.yOffset;
    advanceX += position.xAdvance;
    advanceY += position.yAdvance;
    const data = glyph.path.toSVG();
    if (!data) return;
    const box = glyph.bbox;
    minX = Math.min(minX, x + box.minX);
    maxX = Math.max(maxX, x + box.maxX);
    minY = Math.min(minY, -y - box.maxY);
    maxY = Math.max(maxY, -y - box.minY);
    paths.push(`<path transform="translate(${x} ${-y}) scale(1 -1)" d="${data}"/>`);
  });
  if (!paths.length || !Number.isFinite(minX + minY + maxX + maxY)) return [];
  const pad = 0.12;
  const scale = size / font.unitsPerEm;
  const origin = { x: minX * scale - pad, y: minY * scale - pad };
  const dimensions = { x: (maxX - minX) * scale + 2 * pad, y: (maxY - minY) * scale + 2 * pad };
  const width = Math.ceil(dimensions.x * textPixelsPerMm);
  const height = Math.ceil(dimensions.y * textPixelsPerMm);
  const viewBox = `${origin.x} ${origin.y} ${dimensions.x} ${dimensions.y}`;
  const source = `<svg xmlns="${svgNamespace}" width="${width}" height="${height}" viewBox="${viewBox}" preserveAspectRatio="none">
<g transform="scale(${scale})">${paths.join('')}</g>
</svg>`;
  const image = new Resvg(source, { font: { loadSystemFonts: false } }).render();
  return centerlines(image.pixels, width, height, origin, dimensions);
}
