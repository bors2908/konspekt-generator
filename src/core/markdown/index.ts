import type { Nodes } from 'mdast';
import remarkMath from 'remark-math';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { linesPerPage, type LayoutInput } from '../layout.ts';
import type { Hand } from '../types.ts';
import type { GraphicHandwriting } from './handwritten-font.ts';
import type { SvgImageTransform } from './images.ts';
import { layoutMarkdown, type Graphic, type GraphicSpan, type MarkdownSpacing } from './layout.ts';

export interface MarkdownOptions extends MarkdownSpacing {
  /** Рисовать SVG и PNG из Markdown цветом чернил. По умолчанию false. */
  images?: boolean;
  /** Рисовать строчные и отдельные LaTeX-формулы. По умолчанию false. */
  latex?: boolean;
  /** Рукописная стилизация SVG. Также включает обработку изображений Markdown. */
  handwrittenImages?: boolean;
  /** Рукописная стилизация LaTeX. Также включает обработку формул Markdown. */
  handwrittenLatex?: boolean;
  /** Путь к исходному Markdown. От него разрешаются ссылки на изображения. */
  sourcePath?: string;
}

export interface MarkdownRendering {
  handwriting?: GraphicHandwriting;
  transformImageSvg?: SvgImageTransform;
}

const parser = unified().use(remarkParse).use(remarkMath);

function* walk(node: Nodes): Generator<Nodes> {
  yield node;
  if ('children' in node) {
    for (const child of node.children) yield* walk(child);
  }
}

export async function renderMarkdown(
  input: LayoutInput, hand: Hand, options: MarkdownOptions, rendering: MarkdownRendering = {},
) {
  const { handwriting, transformImageSvg } = rendering;
  const nodes = [...walk(parser.parse(input.text))];
  const definitions = new Map<string, string>();
  for (const node of nodes) {
    if (node.type === 'definition' && !definitions.has(node.identifier)) {
      definitions.set(node.identifier, node.url);
    }
  }

  const { notebook: nb } = input;
  const pitch = nb.cell * nb.cellsPerLine;
  const rows = linesPerPage(nb);
  const width = nb.pageW - nb.field - nb.edge;
  const maxHeight = rows * pitch;
  const inlineAscent = (Math.floor((rows - 1) / 2) + 0.72) * pitch;
  const inlineDepth = maxHeight - inlineAscent;
  const spans: GraphicSpan[] = [];
  const cache = new Map<string, Graphic>();

  for (const node of nodes) {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start === undefined || end === undefined) continue;
    const url = node.type === 'image' ? node.url
      : node.type === 'imageReference' ? definitions.get(node.identifier) : undefined;

    try {
      if ((options.images || options.handwrittenImages) && url !== undefined) {
        const { resolveImage, renderImage } = await import('./images.ts');
        const path = resolveImage(options.sourcePath, url);
        const key = `image:${path}`;
        let graphic = cache.get(key);
        if (!graphic) {
          const image = await renderImage(path, hand.ink, width, maxHeight,
            options.handwrittenImages ? handwriting : undefined, transformImageSvg);
          const scale = Math.min(width / image.width, maxHeight / image.height);
          graphic = { png: image.png, width: image.width * scale, height: image.height * scale, ascent: 0 };
          cache.set(key, graphic);
        }
        spans.push({ start, end, graphic, block: true });
      } else if ((options.latex || options.handwrittenLatex) && (node.type === 'math' || node.type === 'inlineMath')) {
        const { renderLatex } = await import('./latex.ts');
        const block = node.type === 'math' || input.text.startsWith('$$', start);
        const key = `${block ? 'display' : 'inline'}:${node.value}`;
        let graphic = cache.get(key);
        if (!graphic) {
          graphic = await renderLatex(
            node.value, block, hand.ink, hand.size,
            block ? width : width - (nb.indent ? nb.indentWidth : 0),
            block ? maxHeight : inlineAscent, block ? maxHeight : inlineDepth,
            options.handwrittenLatex ? handwriting : undefined,
          );
          cache.set(key, graphic);
        }
        spans.push({ start, end, graphic, block });
      }
    } catch (error) {
      const message = error && typeof error === 'object' && 'message' in error
        ? String(error.message) : String(error);
      const source = options.sourcePath ?? 'Markdown';
      throw new Error(`${source}:${node.position?.start.line}: ${url === undefined ? 'LaTeX' : url}: ${message}`, { cause: error });
    }
  }
  return layoutMarkdown(input, hand, spans, options);
}
