import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { defaultPenWidth } from '../core/plotter/generate.ts';
import { numberOption } from './numbers.ts';

export const plotterFlags = {
  plotter: { type: 'boolean' },
  'pen-width': { type: 'string' },
} as const;

export const plotterHelp = `      --plotter              Экспортировать страницы отдельными SVG для плоттера
      --pen-width <мм>       Ширина штриха SVG в режиме плоттера (по умолчанию ${defaultPenWidth})`;

export function plotterOptions(values: { plotter?: boolean; 'pen-width'?: string; booklet?: boolean }) {
  const penWidth = numberOption(values['pen-width'], 'pen-width', n => n > 0);
  if (!values.plotter) {
    if (penWidth !== undefined) throw new Error('--pen-width требует --plotter.');
    return undefined;
  }
  if (values.booklet) throw new Error('--plotter сохраняет отдельные листы и несовместим с --booklet.');
  return { penWidth };
}

export async function writeSvgPages(output: string, pages: string[]) {
  const directory = resolve(output);
  const parent = dirname(directory);
  await mkdir(parent, { recursive: true });
  const pending = await mkdtemp(join(parent, '.konspekt-plotter-'));
  const digits = Math.max(3, String(pages.length).length);
  try {
    for (const [index, page] of pages.entries()) {
      const number = String(index + 1).padStart(digits, '0');
      await writeFile(join(pending, `page-${number}.svg`), page);
    }
    await rename(pending, directory).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'EEXIST' || error.code === 'ENOTEMPTY' || error.code === 'ENOTDIR') {
        throw new Error(`Для SVG выберите новую или пустую папку: ${output}`, { cause: error });
      }
      throw error;
    });
  } finally {
    await rm(pending, { recursive: true, force: true });
  }
}
