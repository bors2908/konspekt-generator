import fontkit from '@pdf-lib/fontkit';

interface Glyph {
  bbox: { minX: number; minY: number; maxX: number; maxY: number };
  path: { toSVG(): string };
}

interface OutlineFont {
  familyName: string;
  hasGlyphForCodePoint(code: number): boolean;
  glyphForCodePoint(code: number): Glyph;
}

export interface GraphicHandwriting {
  font: OutlineFont;
  fontBytes: Uint8Array;
  seed: number;
}

export function graphicHandwriting(fontBytes: Uint8Array, seed: number): GraphicHandwriting {
  const font = (fontkit as unknown as { create(bytes: Uint8Array): OutlineFont }).create(fontBytes);
  return { font, fontBytes, seed };
}

export function graphicSeed(seed: number, source: string): number {
  let value = seed;
  for (let i = 0; i < source.length; i++) value = Math.imul(value ^ source.charCodeAt(i), 16777619);
  return value;
}
