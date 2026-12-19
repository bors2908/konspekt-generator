import { linesPerPage, ruleOnRight, type LayoutInput } from '../layout.ts';
import { makeStrokes } from '../handwriting.ts';
import type { GraphicDraw, Hand, Page, PageDraw } from '../types.ts';
import { splitBlocks } from './blocks.ts';
import { createParagraphWrapper } from './wrap.ts';

export interface Graphic {
  png: Uint8Array;
  width: number;
  height: number;
  ascent: number;
}

export interface GraphicSpan {
  start: number;
  end: number;
  graphic: Graphic;
  block: boolean;
}

export interface MarkdownSpacing {
  /** Дополнительный интервал между абзацами в мм. По умолчанию полстроки. */
  paragraphGap?: number;
  /** Дополнительный интервал перед отдельной формулой или рисунком в мм. По умолчанию полстроки. */
  blockGapBefore?: number;
  /** Дополнительный интервал после отдельной формулы или рисунка в мм. По умолчанию полстроки. */
  blockGapAfter?: number;
}

export function layoutMarkdown(
  input: LayoutInput, hand: Hand, spans: GraphicSpan[], spacing: MarkdownSpacing = {},
): PageDraw[] {
  const { notebook: nb } = input;
  const pitch = nb.cell * nb.cellsPerLine;
  const capacity = linesPerPage(nb) * pitch;
  const { paragraphGap = pitch / 2, blockGapBefore = pitch / 2, blockGapAfter = pitch / 2 } = spacing;
  for (const [label, value] of [
    ['между абзацами', paragraphGap],
    ['перед формулой или рисунком', blockGapBefore],
    ['после формулы или рисунка', blockGapAfter],
  ] as const) {
    if (!Number.isFinite(value) || value < 0) {
      throw new RangeError(`Интервал ${label} должен быть неотрицательным числом.`);
    }
  }
  const usable = nb.pageW - nb.field - nb.edge;
  const wrap = createParagraphWrapper<Graphic>(input);
  const pages: (Page & { graphics: GraphicDraw[]; lineOffsets: number[] })[] = [];
  let page: (typeof pages)[number] | undefined;
  let usedHeight = 0;
  let gap = 0;
  let previousWasGraphic: boolean | undefined;

  const reserve = (rows: number) => {
    const height = rows * pitch;
    if (!page || usedHeight + gap + height > capacity + 1e-9) {
      const ruleRight = ruleOnRight(nb.marginSide, pages.length);
      page = { lines: [], lineOffsets: [], graphics: [], ruleRight, textLeft: ruleRight ? nb.edge : nb.field };
      usedHeight = 0;
      pages.push(page);
    } else if (gap > 0) {
      // Пустая позиция сохраняет нумерацию строк для случайности почерка.
      page.lines.push(null);
      usedHeight += gap;
    }
    const offset = usedHeight;
    usedHeight += height;
    gap = 0;
    return { page, offset };
  };

  for (const block of splitBlocks(input.text, spans)) {
    const isGraphic = 'graphic' in block;
    if (previousWasGraphic !== undefined) {
      if (previousWasGraphic && isGraphic) gap = Math.max(blockGapAfter, blockGapBefore);
      else if (previousWasGraphic) gap = blockGapAfter;
      else gap = isGraphic ? blockGapBefore : paragraphGap;
    }
    previousWasGraphic = isGraphic;
    if (isGraphic) {
      const { graphic } = block;
      const rows = Math.max(1, Math.ceil(graphic.height / pitch - 1e-9));
      const { page: target, offset } = reserve(rows);
      const top = nb.top + offset + (rows * pitch - graphic.height) / 2;
      target.graphics.push({ ...graphic, x: target.textLeft + (usable - graphic.width) / 2, top });
      target.lines.length += rows;
    } else {
      for (const line of wrap(block.groups)) {
        const above = Math.max(0, ...line.boxes.map(({ box }) => box.ascent));
        const below = Math.max(0, ...line.boxes.map(({ box }) => box.height - box.ascent));
        const before = Math.max(0, Math.ceil(above / pitch - 0.72 - 1e-9));
        const after = Math.max(0, Math.ceil(below / pitch - 0.28 - 1e-9));
        const { page: target, offset } = reserve(before + 1 + after);
        const row = target.lines.length + before;
        const lineOffset = offset + before * pitch;
        const baseline = nb.top + lineOffset + pitch * 0.72;
        for (const { box, x } of line.boxes) {
          target.graphics.push({ ...box, x: target.textLeft + x, top: baseline - box.ascent });
        }
        target.lineOffsets[row] = lineOffset;
        target.lines[row] = line.words;
        target.lines.length += after;
      }
    }
  }

  return makeStrokes(pages, nb, hand, input.seed).map((drawing, i) => ({
    ...drawing,
    graphics: pages[i]!.graphics,
  }));
}
