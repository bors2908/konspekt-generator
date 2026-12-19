import type { Element } from '@xmldom/xmldom';
import { SVGPathData, type SVGCommand } from 'svg-pathdata';
import { noise, snoise } from '../rng.ts';
import { readSvg, writeSvg } from './svg-xml.ts';

const P = SVGPathData;
const TAU = 2 * Math.PI;

interface Point { x: number; y: number }
interface Line { start: Point; end: Point }
interface Anchors { points: Point[]; lines: Line[] }
interface Shape { element: Element; commands: SVGCommand[]; stroke: number; sharedCoordinates: boolean }
const origin = { x: 0, y: 0 };
const emptyAnchors: Anchors = { points: [], lines: [] };

const number = (value: number) => Number(value.toFixed(4));
const length = ({ start, end }: Line) => Math.hypot(end.x - start.x, end.y - start.y);

export function stylizeGeometry(svg: string, seed: number): string {
  const doc = readSvg(svg);
  const shapes: Shape[] = Array.from(doc.getElementsByTagName('path')).flatMap(element => {
    const data = element.getAttribute('d');
    if (!data || element.getAttribute('visibility') === 'hidden') return [];
    const stroke = element.getAttribute('stroke');
    let sharedCoordinates = true;
    for (let node: Element | null = element; node; node = node.parentElement) {
      if (node.hasAttribute('transform') || node.localName === 'defs' || node.localName === 'svg' && node !== doc.documentElement) {
        sharedCoordinates = false;
        break;
      }
    }
    return [{ element, commands: P.parse(data), stroke: stroke && stroke !== 'none'
      ? Number(element.getAttribute('stroke-width') || 1) : 0, sharedCoordinates }];
  });
  const anchors: Anchors = { points: [], lines: [] };
  shapes.forEach(({ commands, stroke, sharedCoordinates }) => {
    if (!sharedCoordinates) return;
    let previous = origin;
    for (const command of commands) {
      if (!('x' in command) || !('y' in command)) continue;
      // Учитываем геометрию, а не все вершины букв после их перевода в кривые.
      if (stroke || commands.length <= 4) anchors.points.push(command);
      if (stroke && command.type === P.LINE_TO) {
        const line = { start: previous, end: command };
        const size = length(line);
        if (size >= 22) anchors.lines.push(line);
        if (size < 22) anchors.points.push({ x: (previous.x + command.x) / 2, y: (previous.y + command.y) / 2 });
      }
      previous = command;
    }
  });

  shapes.forEach(({ element, commands, stroke, sharedCoordinates }, index) => {
    if (stroke > 0) {
      const width = stroke * (1.02 + snoise(seed, index, 2) * 0.13);
      element.setAttribute('stroke-width', String(number(width)));
      const opacity = Number(element.getAttribute('stroke-opacity') ?? 1);
      element.setAttribute('stroke-opacity', String(number(opacity * (0.9 + noise(seed, index, 3) * 0.1))));
      if (!element.hasAttribute('stroke-linecap')) element.setAttribute('stroke-linecap', 'round');
      element.setAttribute('d', drawStroke(commands, stroke, seed, index, sharedCoordinates ? anchors : emptyAnchors));
      return;
    }
    // resvg записывает окружности и эллипсы замкнутой цепочкой кубических кривых.
    if (commands.length !== 10 || commands[0]?.type !== P.MOVE_TO || commands[9]?.type !== P.CLOSE_PATH
      || !commands.slice(1, -1).every(command => command.type === P.CURVE_TO)) return;
    const box = new P(commands).getBounds();
    if (box.maxX - box.minX > 13 || box.maxY - box.minY > 13) return;
    const cx = (box.minX + box.maxX) / 2;
    const cy = (box.minY + box.maxY) / 2;
    const old = element.getAttribute('transform');
    const sx = number(1 + snoise(seed, index, 4) * 0.19);
    const sy = number(1 + snoise(seed, index, 5) * 0.17);
    element.setAttribute('transform', `${old ? `${old} ` : ''}translate(${cx} ${cy}) scale(${sx} ${sy}) translate(${-cx} ${-cy})`);
    const opacity = Number(element.getAttribute('fill-opacity') ?? 1);
    element.setAttribute('fill-opacity', String(number(opacity * (0.83 + noise(seed, index, 6) * 0.17))));
  });
  return writeSvg(doc);
}

function drawStroke(commands: SVGCommand[], width: number, seed: number, index: number, anchors: Anchors): string {
  let previous = origin;
  let start = origin;
  const result = commands.flatMap((command, part): SVGCommand[] => {
    const from = previous;
    if ('x' in command && 'y' in command) previous = command;
    switch (command.type) {
      case P.MOVE_TO:
        start = command;
        return [command];
      case P.CLOSE_PATH:
        previous = start;
        return from.x === start.x && from.y === start.y ? [command]
          : [...drawLine({ start: from, end: start }, width, seed, index, part, anchors), command];
      case P.LINE_TO:
        return drawLine({ start: from, end: command }, width, seed, index, part, anchors);
      case P.QUAD_TO:
      case P.CURVE_TO: {
        const dx = command.x - from.x;
        const dy = command.y - from.y;
        const amount = Math.min(1.6, Math.hypot(dx, dy) * 0.037, width * 0.52);
        const x1 = number(command.x1 + snoise(seed, index, part, 1) * amount);
        const y1 = number(command.y1 + snoise(seed, index, part, 2) * amount);
        if (command.type === P.QUAD_TO) return [{ ...command, x1, y1 }];
        return [{ ...command, x1, y1,
          x2: number(command.x2 + snoise(seed, index, part, 3) * amount),
          y2: number(command.y2 + snoise(seed, index, part, 4) * amount) }];
      }
      default:
        return [command];
    }
  });
  return P.encode(result);
}

function drawLine(line: Line, width: number, seed: number, index: number, part: number, anchors: Anchors): SVGCommand[] {
  const size = length(line);
  if (size < 2) return [{ type: P.LINE_TO, relative: false, x: line.end.x, y: line.end.y }];
  const dx = line.end.x - line.start.x;
  const dy = line.end.y - line.start.y;
  const fixed = [0, 1];
  if (size >= 22) {
    for (const point of anchors.points) {
      const x = point.x - line.start.x;
      const y = point.y - line.start.y;
      if (Math.abs(dx * y - dy * x) / size > 0.12) continue;
      const t = (dx * x + dy * y) / (size * size);
      if (0 < t && t < 1) fixed.push(t);
    }
    for (const other of anchors.lines) {
      const u = other.end.x - other.start.x;
      const v = other.end.y - other.start.y;
      const cross = dx * v - dy * u;
      if (Math.abs(cross) < 0.001) continue;
      const x = other.start.x - line.start.x;
      const y = other.start.y - line.start.y;
      const t = (x * v - y * u) / cross;
      const s = (x * dy - y * dx) / cross;
      if (0 < t && t < 1 && 0 <= s && s <= 1) fixed.push(t);
    }
  }
  const amplitude = Math.min(1.8, size * 0.071, 0.48 + width * 0.8);
  const phase = noise(seed, index, part, 5) * TAU;
  const drawAt = (t: number, offset: number) => ({
    x: number(line.start.x + dx * t - dy / size * offset),
    y: number(line.start.y + dy * t + dx / size * offset),
  });
  const result: SVGCommand[] = [];
  fixed.sort((a, b) => a - b);
  for (let i = 1; i < fixed.length; i++) {
    const a = fixed[i - 1]!;
    const b = fixed[i]!;
    const span = (b - a) * size;
    if (span < 0.001) continue;
    const pieces = Math.ceil(span / 18);
    const offsetAt = (t: number) => {
      const u = (t - a) / (b - a);
      return Math.sin(Math.PI * u) * Math.min(amplitude, span * 0.073)
        * (Math.sin(t * size / 8 + phase) * 0.63 + Math.sin(t * size / 23 + phase) * 0.37);
    };
    for (let j = 0; j < pieces; j++) {
      const p = a + (b - a) * j / pieces;
      const q = a + (b - a) * (j + 1) / pieces;
      const mid = (p + q) / 2;
      const control = drawAt(mid, 2 * offsetAt(mid) - (offsetAt(p) + offsetAt(q)) / 2);
      const end = q === 1 ? line.end : drawAt(q, offsetAt(q));
      result.push({ type: P.QUAD_TO, relative: false, x1: control.x, y1: control.y, x: end.x, y: end.y });
    }
  }
  return result;
}
