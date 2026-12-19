import { existsSync } from 'node:fs';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { graphicHandwriting } from '../src/core/markdown/handwritten-font.ts';
import type { GraphicDraw } from '../src/core/types.ts';
import { renderMarkdown } from '../src/core/markdown/index.ts';
import { layoutMarkdown } from '../src/core/markdown/layout.ts';
import { renderLatex } from '../src/core/markdown/latex.ts';
import { defaultHand, defaultNotebook } from '../src/core/presets.ts';

const fontPath = join(import.meta.dirname, '..', 'public', 'fonts', 'Pecita.ttf');
const notebook = { ...defaultNotebook('a5'), indent: false };
const hand = { ...defaultHand(), ink: '#123456', blots: 0, fixes: 0 };
const layout = { notebook, measure: (text: string) => text.length * 2, spaceWidth: 2, seed: 1 };

describe('интервалы в Markdown', () => {
  const steadyHand = { ...hand, jitter: 0, drift: 0 };

  it.each([[undefined, 5], [0, 0], [2.5, 2.5], [10, 10]])(
    'задаёт дополнительный интервал %s мм только между абзацами', async (paragraphGap, expected) => {
      const text = `${'a'.repeat(35)} ${'b'.repeat(35)}\n\nСледующий`;
      const [page] = await renderMarkdown({ ...layout, text }, steadyHand, { paragraphGap });
      const [first, second, nextParagraph] = page!.words;
      expect(second!.baseline - first!.baseline).toBeCloseTo(10);
      expect(nextParagraph!.baseline - second!.baseline).toBeCloseTo(10 + expected!);
    },
  );

  it('начинает новую страницу без накопленного интервала', async () => {
    const shortPage = { ...notebook, pageH: notebook.top + notebook.bottom + 20 };
    const pages = await renderMarkdown({ ...layout, notebook: shortPage, text: 'Один\n\nДва' }, steadyHand, {});
    expect(pages).toHaveLength(2);
    expect(pages[1]!.words[0]!.baseline).toBeCloseTo(pages[0]!.words[0]!.baseline);
  });

  it.each([[{}, 5, 5], [{ blockGapBefore: 2.5, blockGapAfter: 0 }, 2.5, 0]] as const)(
    'задаёт отступы блочной графики (%j) и сохраняет базовую линию строчной формулы',
    (spacing, before, after) => {
      const text = 'Первый $x$\n\nВторой\n\n[рисунок]\n\nТретий';
      const formula = text.indexOf('$x$');
      const picture = text.indexOf('[рисунок]');
      const png = new Uint8Array();
      const [page] = layoutMarkdown({ ...layout, text }, steadyHand, [
        { start: formula, end: formula + 3, graphic: { png, width: 4, height: 3, ascent: 2 }, block: false },
        { start: picture, end: picture + '[рисунок]'.length, graphic: { png, width: 10, height: 10, ascent: 0 }, block: true },
      ], spacing);
      const [first, second, third] = page!.words;
      const [inline, block] = page!.graphics!;
      expect(inline!.top + 2).toBeCloseTo(first!.baseline);
      expect(second!.baseline - first!.baseline).toBeCloseTo(15);
      expect(block!.top - (second!.baseline - 7.2 + 10)).toBeCloseTo(before);
      expect(third!.baseline - 7.2 - (block!.top + block!.height)).toBeCloseTo(after);
    },
  );

  it('берёт больший отступ между формулой и рисунком и снимает отступ при переносе', () => {
    const text = '[формула]\n\n[рисунок]';
    const graphic = { png: new Uint8Array(), width: 10, height: 10, ascent: 0 };
    const spans = [
      { start: 0, end: text.indexOf('\n'), graphic, block: true },
      { start: text.indexOf('[рисунок]'), end: text.length, graphic, block: true },
    ];
    const spacing = { blockGapBefore: 2, blockGapAfter: 4 };
    const [page] = layoutMarkdown({ ...layout, text }, steadyHand, spans, spacing);
    expect(page!.graphics!.map(box => box.top - notebook.top)).toEqual([0, 14]);

    const shortPage = { ...notebook, pageH: notebook.top + notebook.bottom + 20 };
    const pages = layoutMarkdown({ ...layout, notebook: shortPage, text }, steadyHand, spans, spacing);
    expect(pages.map(p => p.graphics!.map(box => box.top - notebook.top))).toEqual([[0], [0]]);
  });
});

describe('графика в Markdown', () => {
  it('разрешает SVG и PNG от исходного файла и сохраняет маску PNG', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'konspekt-test-'));
    try {
      await mkdir(join(dir, 'notes'));
      const png = new PNG({ width: 3, height: 1 });
      png.data.set([0, 0, 0, 0, 200, 190, 180, 110, 255, 0, 0, 255]);
      await writeFile(join(dir, 'пример рисунка.png'), PNG.sync.write(png));
      await writeFile(join(dir, 'image.svg'), [
        '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32">',
        '<rect width="32" height="32" fill="#fff"/>',
        '<rect x="8" y="8" width="16" height="16" fill="#000"/></svg>',
      ].join(''));

      const text = [
        String.raw`$\unknown$`,
        '![PNG](../пример%20рисунка.png)',
        '![SVG][figure]',
        '[figure]: ../image.svg',
      ].join('\n\n');
      const pages = await renderMarkdown({ ...layout, text }, hand, {
        images: true, sourcePath: join(dir, 'notes', 'theme.md'),
      });
      const graphics = pages!.flatMap(page => page.graphics!);
      expect(graphics).toHaveLength(2);
      expect([...PNG.sync.read(Buffer.from(graphics[0]!.png)).data]).toEqual([
        18, 52, 86, 0, 18, 52, 86, 110, 18, 52, 86, 255,
      ]);
      const svg = PNG.sync.read(Buffer.from(graphics[1]!.png));
      expect(svg.data[3]).toBe(0);
      const center = 4 * (Math.floor(svg.height / 2) * svg.width + Math.floor(svg.width / 2));
      expect([...svg.data.subarray(center, center + 4)]).toEqual([18, 52, 86, 255]);
      expect(pages!.flatMap(page => page.words).some(word => word.text === String.raw`$\unknown$`)).toBe(true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('рисует строчную формулу целиком и оставляет ссылки на изображения без флага', async () => {
    const text = [
      'До $x<0$, затем $x$.',
      '![SVG](missing.svg)',
      ['$$', String.raw`\begin{aligned}x&=1\\ y&=\text{два}\end{aligned}`, '$$'].join('\n'),
      ['$$', String.raw`x=1\tag{1.1}`, '$$'].join('\n'),
    ].join('\n\n');
    const pages = await renderMarkdown({ ...layout, text }, hand, { latex: true });
    const [comparison, variable, display, tagged] = pages!.flatMap(page => page.graphics!);
    expect(comparison!.width).toBeGreaterThan(variable!.width * 2);
    expect(display!.height).toBeGreaterThan(variable!.height);
    const tag = PNG.sync.read(Buffer.from(tagged!.png));
    expect(tag.data.some((value, i) => i % 4 === 3 && value > 0
      && Math.floor(i / 4) % tag.width > tag.width * 0.75)).toBe(true);
    expect(pages!.flatMap(page => page.words).map(word => word.text)).toContain('![SVG](missing.svg)');
  });
});

describe.skipIf(!existsSync(fontPath))('рукописная графика в Markdown', () => {
  it.each([false, true])('стилизует знак суммы без изменения габаритов (display=%s)', async (display) => {
    const style = graphicHandwriting(await readFile(fontPath), 17);
    const args = [String.raw`\sum`, display, hand.ink, hand.size, 80, 30, 30] as const;
    const { png: plain, ...metrics } = await renderLatex(...args);
    const { png: handwritten, ...styledMetrics } = await renderLatex(...args, style);
    expect(handwritten).not.toEqual(plain);
    expect(styledMetrics).toEqual(metrics);
  });

  it.each([
    [String.raw`\pi`, false],
    [String.raw`\Pi`, false],
    [String.raw`\prod`, true],
    [String.raw`\oplus`, false],
    [String.raw`\veebar`, false],
    [String.raw`\int`, false],
    [String.raw`\int`, true],
    [String.raw`\iint`, true],
    [String.raw`\oint`, true],
    [String.raw`\oiint`, true],
    [String.raw`\in`, false],
    [String.raw`\mathbb Z`, false],
  ] as const)('стилизует %s, сохраняя габариты (display=%s)', async (tex, display) => {
    const style = graphicHandwriting(await readFile(fontPath), 17);
    const args = [tex, display, hand.ink, hand.size, 80, 30, 30] as const;
    const { png: plain, ...metrics } = await renderLatex(...args);
    const { png: handwritten, ...styledMetrics } = await renderLatex(...args, style);
    expect(handwritten).not.toEqual(plain);
    expect(styledMetrics).toEqual(metrics);
  });

  it.each(['n', 'N'])('стилизует жирный символ %s, сохраняя габариты', async (letter) => {
    const style = graphicHandwriting(await readFile(fontPath), 17);
    const args = [String.raw`\mathbf{${letter}}`, false, hand.ink, hand.size, 80, 30, 30] as const;
    const { png: plain, ...metrics } = await renderLatex(...args);
    const { png: handwritten, ...styledMetrics } = await renderLatex(...args, style);
    expect(handwritten).not.toEqual(plain);
    expect(styledMetrics).toEqual(metrics);
  });

  it('сохраняет стрелки, PNG и раскладку формул при включении стилизации', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'konspekt-test-'));
    try {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40">
        <defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="10" markerHeight="10" orient="auto">
          <path d="M0 0L10 5 0 10Z"/>
        </marker></defs>
        <g fill="none" stroke="black" marker-end="url(#arrow)"><path d="M5 22H72"/></g>
        <text x="30" y="16" font-family="serif" font-weight="bold">n₁</text>
      </svg>`;
      const png = new PNG({ width: 5, height: 5 });
      png.data.fill(255);
      await writeFile(join(dir, 'image.svg'), svg);
      await writeFile(join(dir, 'ink.png'), PNG.sync.write(png));
      const testLayout = { ...layout, text: ['![SVG](image.svg)', '![PNG](ink.png)',
        String.raw`До $\frac{x_1}{\sqrt{a^2+b^2}}$, после.`,
      ].join('\n\n') };
      const sourcePath = join(dir, 'notes.md');
      const fontBytes = await readFile(fontPath);
      const render = async (seed?: number) => {
        const options = seed === undefined ? { images: true, latex: true } : { handwrittenImages: true, handwrittenLatex: true };
        const style = seed === undefined ? undefined : graphicHandwriting(fontBytes, seed);
        const pages = await renderMarkdown(testLayout, hand, { sourcePath, ...options }, { handwriting: style });
        return pages!.flatMap(page => page.graphics!);
      };
      const plain = await render();
      const styled = await render(17);
      const repeated = await render(17);
      const alternate = await render(18);
      expect(styled).toHaveLength(3);
      const metrics = ({ png: _png, ...geometry }: GraphicDraw) => geometry;
      expect(styled.map(metrics)).toEqual(plain.map(metrics));
      expect(styled.map(image => image.png)).toEqual(repeated.map(image => image.png));
      expect(styled[0]!.png).not.toEqual(plain[0]!.png);
      expect(styled[1]!.png).toEqual(plain[1]!.png);
      expect(styled[2]!.png).not.toEqual(plain[2]!.png);
      expect(styled[0]!.png).not.toEqual(alternate[0]!.png);
      expect(styled[2]!.png).not.toEqual(alternate[2]!.png);
      const chart = PNG.sync.read(Buffer.from(styled[0]!.png));
      const pixel = (x: number, y: number) => chart.data[(Math.floor(y / 40 * chart.height) * chart.width
        + Math.floor(x / 80 * chart.width)) * 4 + 3];
      expect(pixel(65, 20)).toBeGreaterThan(0);
      expect(pixel(65, 24)).toBeGreaterThan(0);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
