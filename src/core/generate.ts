import { createMarkdownDocumentLayout, type MarkdownDocumentInput } from './markdown/document.ts';
import { renderBookletPdf, renderPdf, type BookletPdfInput, type PdfInput } from './pdf.ts';

export interface GeneratePdfInput extends MarkdownDocumentInput {
  title?: string;
  booklet?: Omit<BookletPdfInput, keyof PdfInput>;
}

export interface GeneratedPdf {
  bytes: Uint8Array;
  /** Число страниц конспекта до раскладки по печатным листам. */
  pageCount: number;
}

export function createPdfRenderer(fontBytes: Uint8Array) {
  const prepare = createMarkdownDocumentLayout(fontBytes);
  return async function generatePdf(input: GeneratePdfInput): Promise<GeneratedPdf> {
    const { pages, notebook, hand } = await prepare(input);
    const pdf = { pages, notebook, hand, fontBytes, title: input.title };
    const bytes = input.booklet ? await renderBookletPdf({ ...pdf, ...input.booklet }) : await renderPdf(pdf);
    return { bytes, pageCount: pages.length };
  };
}
