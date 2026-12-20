import { basename, extname } from 'node:path';
import { parseArgs } from 'node:util';
import type { GeneratePdfInput } from '../core/generate.ts';
import { SHEETS, type SheetKey } from '../core/presets.ts';
import { markdownFlags, markdownHelp, markdownOptions } from './markdown-options.ts';
import { numberOption } from './numbers.ts';
import { plotterFlags, plotterHelp, plotterOptions } from './plotter-output.ts';

export const help = `Использование: konspekt [параметры] <файл.md|файл.txt>

  -f, --font <путь>          Шрифт .ttf или .otf (обязательно)
  -o, --output <путь>        Файл PDF или папка для страниц плоттера
${plotterHelp}
      --sheet <формат>       a5 (по умолчанию), a4 или school
      --size <мм>            Размер почерка
      --cells-per-line <ч>   Высота строки в клетках
      --page-numbers         Нумеровать страницы конспекта
      --no-grid              Отключить клетку
      --no-rule              Отключить красную линию
      --no-blots             Убрать кляксы
      --no-fixes             Убрать описки
${markdownHelp}
      --seed <число>         Целое число для воспроизводимого почерка
      --booklet              Разложить страницы под сшивку
      --signature <листы>    Листов в тетрадке (по умолчанию 4, 0 — одна тетрадь)
      --binding <сторона>    left (по умолчанию) или right
      --flip-backs           Развернуть обороты на 180°
  -h, --help                 Показать справку

В режиме --plotter рисунки и формулы Markdown стилизуются по умолчанию.`;

export function parseCommandLine(args: string[]) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      font: { type: 'string', short: 'f' },
      output: { type: 'string', short: 'o' },
      ...plotterFlags,
      sheet: { type: 'string', default: 'a5' },
      size: { type: 'string' },
      'cells-per-line': { type: 'string' },
      'page-numbers': { type: 'boolean' },
      'no-grid': { type: 'boolean' },
      'no-rule': { type: 'boolean' },
      ...markdownFlags,
      'no-blots': { type: 'boolean' },
      'no-fixes': { type: 'boolean' },
      seed: { type: 'string' },
      booklet: { type: 'boolean' },
      signature: { type: 'string' },
      binding: { type: 'string' },
      'flip-backs': { type: 'boolean' },
    },
  });

  if (values.help) return undefined;

  const [input] = positionals;
  if (!input || positionals.length !== 1 || !values.font) {
    throw new Error('Укажите один входной файл и путь к шрифту через --font. См. --help.');
  }
  const extension = extname(input);
  if (!['.md', '.txt'].includes(extension.toLowerCase())) {
    throw new Error(`Ожидается файл .md или .txt: ${input}`);
  }
  const plotter = plotterOptions(values);
  const output = values.output ?? input.slice(0, -extension.length) + outputSuffix(plotter !== undefined, values.booklet);
  if (!plotter && extname(output).toLowerCase() !== '.pdf') {
    throw new Error('Путь --output должен оканчиваться на .pdf.');
  }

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

  const options: Omit<GeneratePdfInput, 'text'> = {
    ...markdownOptions(values, input, extension.toLowerCase() === '.md'),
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
      ...(values['no-grid'] && { drawGrid: false }),
      ...(values['no-rule'] && { drawRule: false }),
    },
    booklet: values.booklet ? {
      sheetsPerSignature: signature ?? 4,
      binding,
      flipBacks: values['flip-backs'],
    } : undefined,
  };
  return { input, output, font: values.font, options, plotter };
}

function outputSuffix(plotter: boolean, booklet?: boolean) {
  if (plotter) return '-plotter';
  return booklet ? '-tetrad.pdf' : '.pdf';
}
