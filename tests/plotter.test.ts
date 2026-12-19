import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DOMParser } from '@xmldom/xmldom';
import { SVGPathData } from 'svg-pathdata';
import { describe, expect, it } from 'vitest';
import { createPlotterRenderer } from '../src/core/index.ts';
import { centerlines } from '../src/core/plotter/centerline.ts';

const font = join(import.meta.dirname, '..', 'public', 'fonts', 'Pecita.ttf');

describe('траектории плоттера', () => {
  it('проводит толстый штрих один раз по центру и сохраняет отдельную точку', () => {
    const width = 24;
    const height = 20;
    const rgba = new Uint8Array(width * height * 4);
    for (let y = 8; y <= 12; y++) {
      for (let x = 4; x < 20; x++) rgba[(y * width + x) * 4 + 3] = 255;
    }
    rgba[(3 * width + 6) * 4 + 3] = 255;
    const paths = centerlines(rgba, width, height, { x: 0, y: 0 }, { x: 2.4, y: 2 });
    expect(paths).toHaveLength(2);
    const [dot, line] = paths;
    expect(dot![0]!.y).toBeCloseTo(0.35);
    expect(line).toHaveLength(2);
    expect(line!.every(p => Math.abs(p.y - 1.05) < 1e-8)).toBe(true);
    expect(Math.abs(line![0]!.x - line![1]!.x)).toBeGreaterThan(1);
  });

  it.skipIf(!existsSync(font))('выводит текст, LaTeX и SVG-рисунок как чёрные незалитые пути', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'konspekt-test-'));
    try {
      await writeFile(join(dir, 'figure.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40">
        <rect width="80" height="40" fill="white"/>
        <path d="M5 22H72" stroke="black"/>
        <circle cx="40" cy="22" r="3"/>
      </svg>`);
      const render = createPlotterRenderer(readFileSync(font));
      const options = {
        text: 'Текст $x_1$.\n\n![SVG](figure.svg)', sourcePath: join(dir, 'konsp.md'),
        sheet: 'a4' as const, seed: 1, penWidth: 0.3,
      };
      const ruled = { drawGrid: true, drawRule: true };
      const [svg] = await render({ ...options, notebook: ruled, hand: { fixes: 1, blots: 1, pressure: 1, ink: '#123456' } });
      const [clean] = await render({ ...options, notebook: { drawGrid: false, drawRule: false } });
      expect(svg).toBe(clean);
      const doc = new DOMParser().parseFromString(svg!, 'image/svg+xml');
      const root = doc.documentElement!;
      expect(root.getAttribute('width')).toBe('210mm');
      expect(root.getAttribute('height')).toBe('297mm');
      const paths = Array.from(doc.getElementsByTagName('path'));
      expect(paths.length).toBeGreaterThan(10);
      expect(Array.from(doc.getElementsByTagName('*')).every(e => ['svg', 'g', 'path'].includes(e.tagName))).toBe(true);
      const group = paths[0]!.parentElement!;
      expect(group.getAttribute('stroke')).toBe('#000000');
      expect(group.getAttribute('fill')).toBe('none');
      expect(group.getAttribute('stroke-width')).toBe('0.3');
      expect(paths.some(path => new SVGPathData(path.getAttribute('d')!).getBounds().maxY > 50)).toBe(true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
