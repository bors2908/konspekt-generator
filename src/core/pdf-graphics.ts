import type { PDFDocument, PDFImage, PDFPage } from 'pdf-lib';
import { PT_PER_MM } from './measure.ts';
import type { PageDraw } from './types.ts';

/** Вшивает каждое изображение один раз на PDF, включая PDF со спуском полос. */
export async function preparePdfGraphics(doc: PDFDocument, pages: PageDraw[]) {
  const images = new Map<Uint8Array, PDFImage>();
  for (const page of pages) {
    for (const { png } of page.graphics ?? []) {
      if (!images.has(png)) images.set(png, await doc.embedPng(png));
    }
  }
  return (pdf: PDFPage, page: PageDraw, dx: number, sheetH: number) => {
    for (const graphic of page.graphics ?? []) {
      pdf.drawImage(images.get(graphic.png)!, {
        x: dx * PT_PER_MM + graphic.x * PT_PER_MM,
        y: sheetH * PT_PER_MM - (graphic.top + graphic.height) * PT_PER_MM,
        width: graphic.width * PT_PER_MM,
        height: graphic.height * PT_PER_MM,
      });
    }
  };
}
