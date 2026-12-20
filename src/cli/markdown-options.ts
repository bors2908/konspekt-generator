import type { MarkdownOptions } from '../core/markdown/index.ts';
import { numberOption } from './numbers.ts';

export const markdownFlags = {
  'paragraph-gap': { type: 'string' },
  'block-gap-before': { type: 'string' },
  'block-gap-after': { type: 'string' },
  images: { type: 'boolean' },
  latex: { type: 'boolean' },
  'handwritten-images': { type: 'boolean' },
  'handwritten-latex': { type: 'boolean' },
} as const;

type MarkdownFlags = {
  [Key in keyof typeof markdownFlags]?: (typeof markdownFlags)[Key]['type'] extends 'string' ? string : boolean;
};

export const markdownHelp = `      --paragraph-gap <мм>     Отступ между абзацами Markdown (по умолчанию полстроки)
      --block-gap-before <мм>  Отступ перед отдельной формулой или рисунком (по умолчанию полстроки)
      --block-gap-after <мм>   Отступ после отдельной формулы или рисунка (по умолчанию полстроки)
      --images                 Рисовать SVG и PNG из Markdown цветом чернил
      --latex                  Рисовать формулы $…$ и $$…$$ из Markdown
      --handwritten-images     Стилизовать SVG и включить --images
      --handwritten-latex      Стилизовать формулы и включить --latex`;

export function markdownOptions(values: MarkdownFlags, sourcePath: string, isMarkdown: boolean): MarkdownOptions {
  if (!isMarkdown && (values.images || values.latex || values['handwritten-images'] || values['handwritten-latex']
    || values['paragraph-gap'] !== undefined || values['block-gap-before'] !== undefined
    || values['block-gap-after'] !== undefined)) {
    throw new Error('Параметры изображений, формул и интервалов между блоками требуют файл .md.');
  }
  return {
    sourcePath,
    images: values.images,
    latex: values.latex,
    handwrittenImages: values['handwritten-images'],
    handwrittenLatex: values['handwritten-latex'],
    paragraphGap: numberOption(values['paragraph-gap'], 'paragraph-gap', n => n >= 0),
    blockGapBefore: numberOption(values['block-gap-before'], 'block-gap-before', n => n >= 0),
    blockGapAfter: numberOption(values['block-gap-after'], 'block-gap-after', n => n >= 0),
  };
}
