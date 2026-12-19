import { createMarkdownDocumentLayout, type MarkdownDocumentInput } from '../markdown/document.ts';
import type { SvgImageTransform } from '../markdown/images.ts';

export interface GeneratePlotterInput extends MarkdownDocumentInput {
  title?: string;
  /** Ширина штриха в SVG в мм. Физическую толщину определяет перо. */
  penWidth?: number;
}

export const defaultPenWidth = 0.25;

const transformImageSvg: SvgImageTransform = async (source, handwriting) => {
  const { preparePlotterDiagram } = await import('./diagram.ts');
  return preparePlotterDiagram(source, handwriting);
};

/** Возвращает один SVG с траекториями пера на каждую страницу. */
export function createPlotterRenderer(fontBytes: Uint8Array) {
  const prepare = createMarkdownDocumentLayout(fontBytes, { transformImageSvg });

  return async function generatePlotter(input: GeneratePlotterInput): Promise<string[]> {
    const penWidth = input.penWidth ?? defaultPenWidth;
    if (!Number.isFinite(penWidth) || penWidth <= 0) {
      throw new RangeError('Толщина пера должна быть положительным числом.');
    }

    const markdown = input.sourcePath?.toLowerCase().endsWith('.md');
    const { pages, notebook, hand } = await prepare({
      ...input,
      handwrittenImages: input.handwrittenImages ?? (markdown && !input.images),
      handwrittenLatex: input.handwrittenLatex ?? (markdown && !input.latex),
      notebook: { ...input.notebook, drawGrid: false, drawRule: false },
      hand: { ...input.hand, ink: '#000000', pressure: 0, blots: 0, fixes: 0 },
    });
    const { renderPlotterSvg } = await import('./svg.ts');
    return renderPlotterSvg(pages, notebook, fontBytes, hand.size, penWidth);
  };
}
