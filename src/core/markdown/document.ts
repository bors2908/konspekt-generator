import { createDocumentLayout, drawTextPages, type DocumentInput } from '../document.ts';
import type { MarkdownOptions, MarkdownRendering } from './index.ts';

export interface MarkdownDocumentInput extends DocumentInput, MarkdownOptions {}

export function createMarkdownDocumentLayout(fontBytes: Uint8Array, rendering: MarkdownRendering = {}) {
  const prepare = createDocumentLayout(fontBytes);
  return async (input: MarkdownDocumentInput) => {
    const { layout, hand } = prepare(input);
    const { notebook } = layout;
    if (!usesMarkdown(input)) return { pages: drawTextPages(layout, hand), notebook, hand };

    const handwriting = input.handwrittenImages || input.handwrittenLatex
      ? (await import('./handwritten-font.ts')).graphicHandwriting(fontBytes, layout.seed)
      : undefined;
    const { renderMarkdown } = await import('./index.ts');
    const pages = await renderMarkdown(layout, hand, input, { ...rendering, handwriting });
    return { pages, notebook, hand };
  };
}

function usesMarkdown(input: MarkdownOptions): boolean {
  return Boolean(input.images || input.latex || input.handwrittenImages || input.handwrittenLatex
    || input.sourcePath?.toLowerCase().endsWith('.md')
    || input.paragraphGap !== undefined || input.blockGapBefore !== undefined || input.blockGapAfter !== undefined);
}
