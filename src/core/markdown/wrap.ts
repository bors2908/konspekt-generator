import type { LayoutInput } from '../layout.ts';
import type { PlacedWord } from '../types.ts';
import { createWordPlacer, offsetWord } from '../word-placement.ts';

interface InlineBox {
  width: number;
}

interface WrappedLine<Box extends InlineBox> {
  words: PlacedWord[];
  boxes: { box: Box; x: number }[];
}

/** Внутри группы нет пробела: например, между формулой и запятой сразу после неё. */
export function createParagraphWrapper<Box extends InlineBox>(
  input: LayoutInput,
): (groups: (string | Box)[][]) => WrappedLine<Box>[] {
  const { notebook: nb, spaceWidth } = input;
  const placeWord = createWordPlacer(input);
  const usable = nb.pageW - nb.field - nb.edge;

  return groups => {
    const lines: WrappedLine<Box>[] = [];
    let line: WrappedLine<Box> = { words: [], boxes: [] };
    let x = nb.indent ? nb.indentWidth : 0;
    let hasContent = false;

    for (const group of groups) {
      let groupWidth = 0;
      const words: PlacedWord[] = [];
      const boxes: WrappedLine<Box>['boxes'] = [];
      for (const item of group) {
        if (typeof item !== 'string') {
          boxes.push({ box: item, x: groupWidth });
          groupWidth += item.width;
          continue;
        }
        const word = placeWord(item);
        offsetWord(word, groupWidth);
        words.push(word);
        groupWidth = word.x + word.width;
      }

      if (hasContent && x + spaceWidth + groupWidth > usable) {
        lines.push(line);
        line = { words: [], boxes: [] };
        x = 0;
      } else if (hasContent) {
        x += spaceWidth;
      }
      for (const word of words) line.words.push(offsetWord(word, x));
      for (const box of boxes) line.boxes.push({ ...box, x: box.x + x });
      x += groupWidth;
      hasContent = true;
    }
    if (hasContent) lines.push(line);
    return lines;
  };
}
