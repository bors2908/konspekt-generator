import { DOMParser, XMLSerializer } from '@xmldom/xmldom';

const parser = new DOMParser();
const serializer = new XMLSerializer();

export function readSvg(source: string) {
  return parser.parseFromString(source, 'image/svg+xml');
}

export function writeSvg(document: ReturnType<typeof readSvg>) {
  return serializer.serializeToString(document);
}
