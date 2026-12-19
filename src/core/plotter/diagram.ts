import type { Element } from '@xmldom/xmldom';
import { SVGPathData as Path } from 'svg-pathdata';
import type { GraphicHandwriting } from '../markdown/handwritten-font.ts';
import { handwrittenSvg, normalizeSvg } from '../markdown/handwritten-svg.ts';
import { readSvg, writeSvg } from '../markdown/svg-xml.ts';

export async function preparePlotterDiagram(source: Buffer, handwriting?: GraphicHandwriting): Promise<string> {
  const svg = handwriting ? await handwrittenSvg(source, handwriting) : await normalizeSvg(source.toString('utf8'));
  const document = readSvg(svg);
  // resvg expands markers and circles into paths. Trace their shape so thinning
  // does not collapse filled dots to a single pixel.
  for (const path of Array.from(document.getElementsByTagName('path'))) {
    const data = path.getAttribute('d');
    if (!data || isClippingPath(path)) continue;

    const parsed = new Path(data).toAbs().normalizeHVZ(false);
    const stroke = path.getAttribute('stroke');
    if (stroke && stroke !== 'none') preserveRoundDots(path, parsed);
    else preserveFilledMark(path, parsed);
  }
  return writeSvg(document);
}

function isClippingPath(path: Element): boolean {
  for (let ancestor = path.parentElement; ancestor; ancestor = ancestor.parentElement) {
    if (ancestor.localName === 'clipPath' || ancestor.localName === 'mask') return true;
  }
  return false;
}

function preserveRoundDots(path: Element, parsed: Path) {
  const { commands } = parsed;
  if (path.getAttribute('stroke-linecap') !== 'round' || commands.length % 2 !== 0) return;
  const width = Number(path.getAttribute('stroke-width') ?? 1);
  if (!(width > 0)) return;

  const dots: string[] = [];
  for (let i = 0; i < commands.length; i += 2) {
    const move = commands[i];
    const line = commands[i + 1];
    if (move?.type !== Path.MOVE_TO || line?.type !== Path.LINE_TO || move.x !== line.x || move.y !== line.y) return;
    dots.push(spiral(move.x, move.y, width * 0.42));
  }
  path.setAttribute('d', dots.join(' '));
  path.setAttribute('stroke-width', String(width * 0.13));
}

function preserveFilledMark(path: Element, parsed: Path) {
  const fill = path.getAttribute('fill');
  if (!fill?.startsWith('#')) return;
  const { commands } = parsed;
  // Filled triangles are commonly arrowheads or marker shapes in charts.
  const triangle = commands.length === 4 && commands[1]?.type === Path.LINE_TO
    && commands[2]?.type === Path.LINE_TO && commands[3]?.type === Path.CLOSE_PATH;
  const circle = commands.length === 10 && commands[9]?.type === Path.CLOSE_PATH
    && commands.slice(1, -1).every(command => command.type === Path.CURVE_TO);
  if (!triangle && !circle) return;

  const { minX, minY, maxX, maxY } = parsed.getBounds();
  const width = maxX - minX;
  const height = maxY - minY;
  const radius = Math.min(width, height) / 2;
  if (!(radius > 0) || Math.max(width, height) > 16) return;

  if (circle) path.setAttribute('d', spiral(minX + width / 2, minY + height / 2, radius * 0.85));
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', fill);
  path.setAttribute('stroke-width', String(circle ? radius * 0.26 : Math.min(radius * 0.34, 1)));
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
}

function spiral(x: number, y: number, radius: number): string {
  const samples = 32;
  const points = Array.from({ length: samples }, (_, i) => {
    const t = (i + 1) / samples;
    const angle = 2 * Math.PI * 1.65 * t;
    return `${(x + radius * t * Math.cos(angle)).toFixed(4)} ${(y + radius * t * Math.sin(angle)).toFixed(4)}`;
  });
  return `M${x} ${y} L${points.join(' ')}`;
}
