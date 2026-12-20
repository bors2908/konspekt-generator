import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { snoise } from '../rng.ts';
import { graphicSeed, type GraphicHandwriting } from './handwritten-font.ts';

import { stylizeGeometry } from './svg-geometry.ts';
import { readSvg, writeSvg } from './svg-xml.ts';

const round = (value: number) => Number(value.toFixed(4));

export async function handwrittenSvg(bytes: Buffer, style: GraphicHandwriting): Promise<string> {
  const source = bytes.toString('utf8');
  const seed = graphicSeed(style.seed, source);
  const input = readSvg(source);
  let labels = false;
  Array.from(input.getElementsByTagNameNS('*', 'text')).forEach((text, index) => {
    const value = text.textContent;
    if (!value?.trim() || Array.from(value).some(char => !/\s/u.test(char)
      && !style.font.hasGlyphForCodePoint(char.codePointAt(0)!))) return;
    labels = true;
    const runs = [text, ...Array.from(text.getElementsByTagNameNS('*', 'tspan'))];
    for (const run of runs) {
      const inline = run.getAttribute('style')?.trim();
      const font = 'font-family:cursive;font-style:normal;font-weight:normal';
      run.setAttribute('style', inline ? `${inline.replace(/;$/, '')};${font}` : font);
    }
    if (runs.every(run => !run.hasAttribute('rotate'))) {
      const letters = Array.from(value.trim().replace(/\s+/gu, ' '));
      text.setAttribute('rotate', letters.map((_, letter) => round(snoise(seed, index, letter, 7) * 2.8)).join(' '));
    }
    const x = Number(text.getAttribute('x') ?? 0);
    const y = Number(text.getAttribute('y') ?? 0);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      const transform = text.getAttribute('transform');
      text.setAttribute('transform', `${transform ? `${transform} ` : ''}rotate(${round(snoise(seed, index, 1) * 2.4)} ${x} ${y})`);
    }
  });

  // resvg раскрывает use, маркеры и текстовые якоря до обработки геометрии.
  const normalized = await normalizeSvg(writeSvg(input), labels ? style : undefined);
  return stylizeGeometry(normalized, seed);
}

export async function normalizeSvg(svg: string, style?: GraphicHandwriting): Promise<string> {
  if (!style) return new Resvg(svg, { logLevel: 'off' }).toString();
  const dir = await mkdtemp(join(tmpdir(), 'konspekt-font-'));
  try {
    const file = join(dir, 'hand.ttf');
    await writeFile(file, style.fontBytes);
    return new Resvg(svg, {
      logLevel: 'off', font: { fontFiles: [file], cursiveFamily: style.font.familyName },
    }).toString();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
