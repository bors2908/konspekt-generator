import { readFile } from 'node:fs/promises';
import { dirname, extname, isAbsolute, resolve, win32 } from 'node:path';
import type { GraphicHandwriting } from './handwritten-font.ts';
import { inkPng, inkSvg, type Raster } from './raster.ts';

export function resolveImage(sourcePath: string | undefined, url: string): string {
  const relative = decodeURIComponent(url);
  if (!relative || isAbsolute(relative) || win32.isAbsolute(relative)
      || /^[a-z][a-z\d+.-]*:/i.test(relative)) {
    throw new Error('нужен относительный путь к изображению');
  }
  if (!sourcePath) throw new Error('укажите sourcePath для разрешения относительного пути');
  const path = resolve(dirname(sourcePath), relative);
  const extension = extname(path).toLowerCase();
  if (extension !== '.png' && extension !== '.svg') throw new Error('ожидается SVG или PNG');
  return path;
}

export type SvgImageTransform = (source: Buffer, handwriting?: GraphicHandwriting) => Promise<string | Buffer>;

async function renderSvg(source: Buffer, handwriting?: GraphicHandwriting): Promise<string | Buffer> {
  return handwriting ? (await import('./handwritten-svg.ts')).handwrittenSvg(source, handwriting) : source;
}

export async function renderImage(
  path: string, ink: string, width: number, height: number, handwriting?: GraphicHandwriting,
  transformSvg: SvgImageTransform = renderSvg,
): Promise<Raster> {
  const bytes = await readFile(path);
  if (extname(path).toLowerCase() !== '.svg') return inkPng(bytes, ink);
  return inkSvg(await transformSvg(bytes, handwriting), ink, width, height, true);
}
