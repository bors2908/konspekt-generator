import { makeStrokes } from './handwriting.ts';
import { layoutText, type LayoutInput } from './layout.ts';
import { loadMetrics } from './measure.ts';
import { defaultHand, defaultNotebook, type SheetKey } from './presets.ts';
import type { Hand, Notebook } from './types.ts';

export interface DocumentInput {
  text: string;
  sheet?: SheetKey;
  notebook?: Partial<Notebook>;
  hand?: Partial<Hand>;
  seed?: number;
}

/** Подготавливает параметры разметки один раз для каждого документа. */
export function createDocumentLayout(fontBytes: Uint8Array) {
  const metrics = loadMetrics(fontBytes);
  return (input: DocumentInput) => {
    const { text, seed = 20260830 } = input;
    const notebook = { ...defaultNotebook(input.sheet), ...input.notebook };
    const hand = { ...defaultHand(), ...input.hand };
    const layout: LayoutInput = {
      text, notebook, seed, fixes: hand.fixes,
      measure: metrics.measurerFor(hand.size),
      spaceWidth: metrics.spaceWidth(hand.size) * 1.45,
    };
    return { layout, hand };
  };
}

export function drawTextPages(layout: LayoutInput, hand: Hand) {
  return makeStrokes(layoutText(layout), layout.notebook, hand, layout.seed);
}
