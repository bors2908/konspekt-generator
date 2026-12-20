import type { Graphic, GraphicSpan } from './layout.ts';

type Group = (string | Graphic)[];
type Block = { groups: Group[] } | { graphic: Graphic };

export function splitBlocks(text: string, spans: GraphicSpan[]): Block[] {
  const blocks: Block[] = [];
  let groups: Group[] = [];
  let group: Group = [];

  const finishGroup = () => {
    if (group.length) groups.push(group);
    group = [];
  };
  const finishParagraph = () => {
    finishGroup();
    if (groups.length) blocks.push({ groups });
    groups = [];
  };
  const addText = (slice: string) => {
    for (const token of slice.split(/(\s+)/)) {
      if (!token) continue;
      if (/\n\s*\n/.test(token)) finishParagraph();
      else if (/^\s/.test(token)) finishGroup();
      else group.push(token);
    }
  };

  let offset = 0;
  for (const span of spans) {
    addText(text.slice(offset, span.start));
    if (span.block) {
      finishParagraph();
      blocks.push({ graphic: span.graphic });
    } else {
      group.push(span.graphic);
    }
    offset = span.end;
  }
  addText(text.slice(offset));
  finishParagraph();
  return blocks;
}
