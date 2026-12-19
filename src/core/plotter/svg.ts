import { PNG } from 'pngjs';
import type { GraphicDraw, Notebook, PageDraw, WordDraw } from '../types.ts';
import { centerlines } from './centerline.ts';
import type { Point, Trail } from './geometry.ts';
import { createWordTracer } from './word-trace.ts';

export function renderPlotterSvg(
  pages: PageDraw[], notebook: Notebook, fontBytes: Uint8Array, textSize: number, penWidth: number,
): string[] {
  const traceWord = createWordTracer(fontBytes, textSize);
  const traceGraphic = createGraphicTracer();
  return pages.map(page => renderPage(page, notebook, penWidth, traceWord, traceGraphic));
}

function renderPage(
  page: PageDraw, notebook: Notebook, penWidth: number,
  traceWord: (text: string) => Trail[], traceGraphic: (graphic: GraphicDraw) => Trail[],
): string {
  const { pageW, pageH } = notebook;
  const paths: string[] = [];
  const draw = (trails: Trail[], place: (point: Point) => Point) => {
    for (const trail of trails) {
      const [start, ...rest] = trail.map(point => {
        const { x, y } = place(point);
        return `${coordinate(x, pageW)} ${coordinate(y, pageH)}`;
      });
      if (rest.some(point => point !== start)) paths.push(`  <path d="M${start} L${rest.join(' ')}"/>`);
    }
  };

  // Merge graphics into the reading order without reordering words by their handwritten drift.
  const graphics = [...page.graphics ?? []].sort((a, b) => a.top - b.top);
  const drawGraphic = (graphic: GraphicDraw) => {
    draw(traceGraphic(graphic), ({ x, y }) => ({ x: graphic.x + x, y: graphic.top + y }));
  };
  let nextGraphic = 0;
  for (const word of page.words) {
    for (let graphic = graphics[nextGraphic]; graphic && graphic.top + graphic.height <= word.baseline;) {
      drawGraphic(graphic);
      graphic = graphics[++nextGraphic];
    }
    draw(traceWord(word.text), placeWord(word));
  }
  for (; nextGraphic < graphics.length; nextGraphic++) drawGraphic(graphics[nextGraphic]!);

  if (notebook.pageNumbers) {
    const x = page.ruleRight ? pageW - notebook.field : notebook.edge;
    const baseline = pageH - (notebook.bottom - 5);
    draw(traceWord(String(page.number)), p => ({ x: x + p.x * 0.8, y: baseline + p.y * 0.8 }));
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${pageW}mm" height="${pageH}mm" viewBox="0 0 ${pageW} ${pageH}">
<g fill="none" stroke="#000000" stroke-width="${penWidth}" stroke-linecap="round" stroke-linejoin="round">
${paths.join('\n')}
</g>
</svg>\n`;
}

function createGraphicTracer() {
  const pictures = new WeakMap<Uint8Array, Trail[]>();
  return (graphic: GraphicDraw) => {
    const cached = pictures.get(graphic.png);
    if (cached) return cached;
    const png = PNG.sync.read(Buffer.from(graphic.png));
    const trails = centerlines(png.data, png.width, png.height, { x: 0, y: 0 }, { x: graphic.width, y: graphic.height });
    pictures.set(graphic.png, trails);
    return trails;
  };
}

function placeWord(word: WordDraw) {
  const radians = -word.rotate * Math.PI / 180;
  const cos = Math.cos(radians) * word.scale;
  const sin = Math.sin(radians) * word.scale;
  const skew = Math.tan(-word.skew * Math.PI / 180);
  return ({ x, y }: Point) => ({
    x: word.x + (x + y * skew) * cos - y * sin,
    y: word.baseline + (x + y * skew) * sin + y * cos,
  });
}

function coordinate(value: number, limit: number): number {
  return Math.round(Math.min(limit, Math.max(0, value)) * 1000) / 1000;
}
