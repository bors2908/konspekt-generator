#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import { createPdfRenderer } from '../core/generate.ts';
import { help, parseCommandLine } from './arguments.ts';
import { writeSvgPages } from './plotter-output.ts';

async function main() {
  const command = parseCommandLine(process.argv.slice(2));
  if (!command) {
    console.log(help);
    return;
  }
  const { input, output, font, options, plotter } = command;
  const [text, fontBytes] = await Promise.all([readFile(input, 'utf8'), readFile(font)]);
  if (!text.trim()) throw new Error(`Входной файл пуст: ${input}`);

  if (plotter) {
    const { createPlotterRenderer } = await import('../core/plotter/generate.ts');
    const pages = await createPlotterRenderer(fontBytes)({ ...options, ...plotter, text });
    await writeSvgPages(output, pages);
    console.log(`${output} — ${pages.length} SVG`);
    return;
  }
  const { bytes, pageCount } = await createPdfRenderer(fontBytes)({ ...options, text });
  await writeFile(output, bytes);
  console.log(`${output} — ${pageCount} стр.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
