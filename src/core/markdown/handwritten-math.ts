import { SVGPathData } from 'svg-pathdata';
import { snoise } from '../rng.ts';
import { graphicSeed, type GraphicHandwriting } from './handwritten-font.ts';
import { mathGlyph, integralSigns, proportionalSigns } from './math-glyphs.ts';
import { readSvg, writeSvg } from './svg-xml.ts';

// Контуры MathJax задаются в координатах с осью Y вверх. При подстановке
// сохраняем размеры глифа в исходной формуле и меняем только его начертание.
export function handwrittenMath(svg: string, tex: string, style: GraphicHandwriting): string {
  const doc = readSvg(svg);
  const seed = graphicSeed(style.seed, tex);
  Array.from(doc.getElementsByTagName('path')).forEach((path, index) => {
    const code = path.getAttribute('data-c');
    const data = path.getAttribute('d');
    const variant = mathGlyph(code);
    if (!data || !variant || !style.font.hasGlyphForCodePoint(variant.codePoint)) return;
    const { character: base, bold } = variant;
    const bounds = new SVGPathData(data).getBounds();
    const glyph = style.font.glyphForCodePoint(variant.codePoint);
    const box = glyph.bbox;
    const width = bounds.maxX - bounds.minX;
    const height = bounds.maxY - bounds.minY;
    const glyphWidth = box.maxX - box.minX;
    const glyphHeight = box.maxY - box.minY;
    if (!(width > 0 && height > 0 && glyphWidth > 0 && glyphHeight > 0)) return;
    const outline = glyph.path.toSVG();
    if (!outline) return;

    const integral = integralSigns.includes(base);
    // У интегралов наклон освобождает место для нижнего индекса справа.
    const skew = snoise(seed, index, 1) * 0.065 + (integral ? 0.23 : 0);
    // Верхний штрих пи в Pecita почти горизонтальный. Наклоняем его,
    // сохраняя исходные габариты знака и отступы соседних глифов.
    const tilt = base === 'π' || base === 'Π' ? 0.15 + snoise(seed, index, 6) * 0.05 : 0;
    const pathData = new SVGPathData(outline);
    if (tilt) pathData.rotate(tilt);
    const shape = pathData.skewX(skew).getBounds();
    const verticalBounds = tilt ? shape : box;
    const stroke = bold ? Math.max(glyphWidth, glyphHeight) * 0.065 : 0;
    const inkWidth = shape.maxX - shape.minX + stroke / Math.cos(skew);
    const inkHeight = verticalBounds.maxY - verticalBounds.minY + stroke;
    let sx = width / inkWidth * (0.97 + snoise(seed, index, 2) * 0.025);
    let sy = height / inkHeight * (0.98 + snoise(seed, index, 3) * 0.02);
    // Сохраняем форму кольца, а у суммы и произведения избегаем
    // растягивания штрихов на ширину печатных засечек MathJax.
    if (proportionalSigns.includes(base)) {
      const scale = Math.min(sx, sy) * 0.94;
      sx = scale;
      sy = scale;
    } else if (integral) {
      sx = Math.min(sx, sy * 1.15) * 0.94;
      sy *= 0.94;
    }
    const dx = (bounds.minX + bounds.maxX - (shape.minX + shape.maxX) * sx) / 2;
    const dy = (bounds.minY + bounds.maxY - (verticalBounds.minY + verticalBounds.maxY) * sy) / 2;
    path.setAttribute('d', outline);
    const transform = path.getAttribute('transform');
    const rotate = tilt ? ` rotate(${tilt * 180 / Math.PI})` : '';
    path.setAttribute('transform', `${transform ? `${transform} ` : ''}translate(${dx} ${dy}) scale(${sx} ${sy}) skewX(${skew * 180 / Math.PI})${rotate}`);
    // Для жирных глифов прозрачность относится ко всему знаку, чтобы
    // на границе заливки и обводки не появлялась вторая тёмная линия.
    const opacity = bold ? 'opacity' : 'fill-opacity';
    if (!path.hasAttribute(opacity)) {
      path.setAttribute(opacity, String(0.94 + snoise(seed, index, 4) * 0.055));
    }
    if (bold) {
      path.setAttribute('stroke-width', String(stroke));
      path.setAttribute('stroke-linejoin', 'round');
    }
  });

  Array.from(doc.getElementsByTagName('rect')).forEach((rect, index) => {
    const parent = rect.parentElement;
    if (!parent) return;
    const role = parent.getAttribute('data-mml-node');
    if (role !== 'mfrac' && role !== 'msqrt' && role !== 'mroot') return;
    const x = Number(rect.getAttribute('x'));
    const y = Number(rect.getAttribute('y'));
    const w = Number(rect.getAttribute('width'));
    const h = Number(rect.getAttribute('height'));
    if (!(w > 0 && h > 0)) return;
    const rule = doc.createElementNS(rect.namespaceURI, 'path');
    for (const attr of Array.from(rect.attributes)) {
      if (!['x', 'y', 'width', 'height'].includes(attr.name)) rule.setAttribute(attr.name, attr.value);
    }
    const left = x + w / 3;
    const right = x + 2 * w / 3;
    const bottom = y + h;
    const bend = snoise(seed, index, 5) * h * 0.45;
    rule.setAttribute('d', `M${x} ${y} C${left} ${y + bend} ${right} ${y - bend} ${x + w} ${y} V${bottom} C${right} ${bottom - bend * 0.45} ${left} ${bottom + bend * 0.45} ${x} ${bottom} Z`);
    parent.replaceChild(rule, rect);
  });
  return writeSvg(doc);
}
