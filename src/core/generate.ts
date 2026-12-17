import { makeStrokes } from './handwriting.ts';
import { layoutText } from './layout.ts';
import { loadMetrics } from './measure.ts';
import { renderBookletPdf, renderPdf, type BookletPdfInput, type PdfInput } from './pdf.ts';
import { defaultHand, defaultNotebook, type SheetKey } from './presets.ts';
import type { Hand, Notebook } from './types.ts';

export interface GeneratePdfInput {
  text: string;
  title?: string;
  sheet?: SheetKey;
  notebook?: Partial<Notebook>;
  hand?: Partial<Hand>;
  seed?: number;
  booklet?: Omit<BookletPdfInput, keyof PdfInput>;
}

export interface GeneratedPdf {
  bytes: Uint8Array;
  /** Число страниц конспекта до раскладки по печатным листам. */
  pageCount: number;
}

export function createPdfRenderer(fontBytes: Uint8Array) {
  const metrics = loadMetrics(fontBytes);

  return async function generatePdf(input: GeneratePdfInput): Promise<GeneratedPdf> {
    const { text, title, seed = 20260830, booklet } = input;
    const notebook = { ...defaultNotebook(input.sheet), ...input.notebook };
    const hand = { ...defaultHand(), ...input.hand };

    const layout = layoutText({
      text, notebook, seed, fixes: hand.fixes,
      measure: metrics.measurerFor(hand.size),
      spaceWidth: metrics.spaceWidth(hand.size) * 1.45,
    });
    const pages = makeStrokes(layout, notebook, hand, seed);
    const pdf = { pages, notebook, hand, fontBytes, title };
    const bytes = booklet
      ? await renderBookletPdf({ ...pdf, ...booklet })
      : await renderPdf(pdf);

    return { bytes, pageCount: pages.length };
  };
}
