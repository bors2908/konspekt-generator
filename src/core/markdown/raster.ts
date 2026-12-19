import { Resvg } from '@resvg/resvg-js';
import { PNG } from 'pngjs';

export interface Raster {
  png: Uint8Array;
  width: number;
  height: number;
}

export function inkPng(bytes: Buffer, ink: string, whiteIsPaper = false): Raster {
  const png = PNG.sync.read(bytes);
  const hex = ink.replace(/^#/, '');
  const color = parseInt(hex.length === 3 ? [...hex].map(c => c.repeat(2)).join('') : hex, 16);
  for (let i = 0; i < png.data.length; i += 4) {
    if (whiteIsPaper) {
      const luminance = (0.2126 * png.data[i]! + 0.7152 * png.data[i + 1]!
        + 0.0722 * png.data[i + 2]!) / 255;
      png.data[i + 3] = Math.round(png.data[i + 3]! * (1 - luminance));
    }
    png.data[i] = (color >> 16) & 255;
    png.data[i + 1] = (color >> 8) & 255;
    png.data[i + 2] = color & 255;
  }
  return { png: PNG.sync.write(png), width: png.width, height: png.height };
}

/** SVG сохраняет прозрачность, включая сглаженные края после растрирования. */
export function inkSvg(svg: string | Buffer, ink: string, widthMm: number, heightMm: number, whiteIsPaper = false): Raster {
  const renderer = new Resvg(svg, { logLevel: 'off' });
  const scale = Math.min(widthMm / renderer.width, heightMm / renderer.height);
  const dpi = 400;
  const width = Math.max(1, Math.ceil(renderer.width * scale * dpi / 25.4));
  const rendered = new Resvg(svg, { fitTo: { mode: 'width', value: width }, logLevel: 'off' }).render();
  return {
    png: inkPng(rendered.asPng(), ink, whiteIsPaper).png,
    width: renderer.width,
    height: renderer.height,
  };
}
