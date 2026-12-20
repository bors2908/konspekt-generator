import { liteAdaptor } from '@mathjax/src/js/adaptors/liteAdaptor.js';
import { RegisterHTMLHandler } from '@mathjax/src/js/handlers/html.js';
import { TeX } from '@mathjax/src/js/input/tex.js';
import type TexError from '@mathjax/src/js/input/tex/TexError.js';
import '@mathjax/src/js/input/tex/ams/AmsConfiguration.js';
import { mathjax } from '@mathjax/src/js/mathjax.js';
import { SVG } from '@mathjax/src/js/output/svg.js';
import '@mathjax/src/js/util/asyncLoad/esm.js';
import type { GraphicHandwriting } from './handwritten-font.ts';
import { inkSvg } from './raster.ts';

const adaptor = liteAdaptor();
const handler = RegisterHTMLHandler(adaptor);
const output = new SVG({ fontCache: 'none', linebreaks: { inline: false } });

export async function renderLatex(
  tex: string, display: boolean, ink: string, size: number, maxWidth: number,
  maxAscent: number, maxDepth: number, handwriting?: GraphicHandwriting,
) {
  const input = new TeX({
    packages: ['base', 'ams'],
    formatError: (_jax: unknown, error: TexError) => { throw error; },
  });
  const doc = handler.create('', { InputJax: input, OutputJax: output });
  // В SVG с номерами уравнений MathJax использует CSS-ширину и вложенные SVG.
  // Выбираем ex так, чтобы их координаты совпали с единицами исходного viewBox.
  const ex = output.font.params.x_height * 1000;
  const node = await mathjax.handleRetriesFor(() => doc.convert(tex, { display, ex }));
  const [svg] = adaptor.tags(node, 'svg');
  if (!svg) throw new Error('MathJax не вернул SVG');
  const viewBox: string | undefined = adaptor.getAttribute(svg, 'viewBox');
  const bounds: string = viewBox ?? adaptor.getAttribute(svg, 'data-mjx-viewBox') ?? '';
  const [, top = 0, width = 0, height = 0] = bounds.split(/\s+/).map(Number);
  if (!(width > 0 && height > 0)) throw new Error('у формулы нет видимой области');
  if (!viewBox) adaptor.setAttribute(svg, 'viewBox', `0 0 ${width} ${height}`);
  adaptor.setAttribute(svg, 'width', width);
  adaptor.setAttribute(svg, 'height', height);
  const ascent = Math.max(0, -top);
  const depth = Math.max(0, height + top);
  const maxHeight = display ? maxAscent : maxAscent + maxDepth;
  const scale = Math.min(size / 1000, maxWidth / width, maxAscent / ascent, maxDepth / depth, maxHeight / height);
  const svgText = adaptor.serializeXML(svg);
  const styled = handwriting ? (await import('./handwritten-math.ts')).handwrittenMath(svgText, tex, handwriting) : svgText;
  const picture = inkSvg(styled, ink, width * scale, height * scale);
  return { png: picture.png, width: width * scale, height: height * scale, ascent: -top * scale };
}
