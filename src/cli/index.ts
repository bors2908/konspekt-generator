#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import { parseArgs } from 'node:util';
import { createPdfRenderer, SHEETS, type SheetKey } from '../core/index.ts';

const help = `Использование: konspekt [параметры] <файл.md|файл.txt>

  -f, --font <путь>          Шрифт .ttf или .otf (обязательно)
  -o, --output <путь.pdf>    По умолчанию PDF рядом с исходником
      --sheet <формат>       a5 (по умолчанию), a4 или school
      --size <мм>            Размер почерка
      --cells-per-line <ч>   Высота строки в клетках
      --page-numbers         Нумеровать страницы конспекта
      --no-blots             Убрать кляксы
      --no-fixes             Убрать описки
      --seed <число>         Целое число для воспроизводимого почерка
      --booklet              Разложить страницы под сшивку
      --signature <листы>    Листов в тетрадке (по умолчанию 4, 0 — одна тетрадь)
      --binding <сторона>    left (по умолчанию) или right
      --flip-backs           Развернуть обороты на 180°
  -h, --help                 Показать справку

Markdown передаётся как исходный текст.`;

function numberOption(value: string | undefined, name: string, valid: (n: number) => boolean) {
  if (value === undefined) return undefined;
  const number = Number(value);
  if (!value.trim() || !Number.isFinite(number) || !valid(number)) {
    throw new Error(`Некорректное значение --${name}: ${value}`);
  }
  return number;
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      font: { type: 'string', short: 'f' },
      output: { type: 'string', short: 'o' },
      sheet: { type: 'string', default: 'a5' },
      size: { type: 'string' },
      'cells-per-line': { type: 'string' },
      'page-numbers': { type: 'boolean' },
      'no-blots': { type: 'boolean' },
      'no-fixes': { type: 'boolean' },
      seed: { type: 'string' },
      booklet: { type: 'boolean' },
      signature: { type: 'string' },
      binding: { type: 'string' },
      'flip-backs': { type: 'boolean' },
    },
  });

  if (values.help) {
    console.log(help);
    return;
  }

  const [input] = positionals;
  if (!input || positionals.length !== 1 || !values.font) {
    throw new Error('Укажите один входной файл и путь к шрифту через --font. См. --help.');
  }
  const extension = extname(input);
  if (!['.md', '.txt'].includes(extension.toLowerCase())) {
    throw new Error(`Ожидается файл .md или .txt: ${input}`);
  }
  const output = values.output ?? `${input.slice(0, -extension.length)}${values.booklet ? '-tetrad' : ''}.pdf`;
  if (extname(output).toLowerCase() !== '.pdf') throw new Error('Путь --output должен оканчиваться на .pdf.');

  if (!Object.hasOwn(SHEETS, values.sheet)) throw new Error(`Неизвестный формат: ${values.sheet}`);
  const sheet = values.sheet as SheetKey;
  const size = numberOption(values.size, 'size', n => n > 0);
  const cellsPerLine = numberOption(values['cells-per-line'], 'cells-per-line', n => n > 0);
  const seed = numberOption(values.seed, 'seed', Number.isSafeInteger);
  const signature = numberOption(values.signature, 'signature', n => Number.isSafeInteger(n) && n >= 0);
  const binding = values.binding ?? 'left';
  if (binding !== 'left' && binding !== 'right') throw new Error('Укажите --binding left или right.');
  if (!values.booklet && (signature !== undefined || values.binding !== undefined || values['flip-backs'])) {
    throw new Error('--signature, --binding и --flip-backs требуют --booklet.');
  }

  const [text, fontBytes] = await Promise.all([readFile(input, 'utf8'), readFile(values.font)]);
  if (!text.trim()) throw new Error(`Входной файл пуст: ${input}`);

  const render = createPdfRenderer(fontBytes);
  const { bytes, pageCount } = await render({
    text,
    title: basename(input, extension),
    sheet,
    seed,
    hand: {
      ...(size !== undefined && { size }),
      ...(values['no-blots'] && { blots: 0 }),
      ...(values['no-fixes'] && { fixes: 0 }),
    },
    notebook: {
      ...(cellsPerLine !== undefined && { cellsPerLine }),
      ...(values['page-numbers'] && { pageNumbers: true }),
    },
    booklet: values.booklet ? {
      sheetsPerSignature: signature ?? 4,
      binding,
      flipBacks: values['flip-backs'],
    } : undefined,
  });

  await writeFile(output, bytes);
  console.log(`${output} — ${pageCount} стр.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
