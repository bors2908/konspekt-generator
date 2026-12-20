import type { LayoutInput } from './layout.ts';
import { noise } from './rng.ts';
import type { PlacedWord } from './types.ts';

export function createWordPlacer({ measure, spaceWidth, seed, fixes = 0 }: LayoutInput) {
  // Сквозной номер слова сохраняет описки в начале документа при правке хвоста.
  let sequence = 0;
  return (text: string): PlacedWord => {
    const width = measure(text);
    const stub = falseStartOf(text, seed, sequence++, fixes);
    if (!stub) return { text, x: 0, width, falseStart: null };
    const stubWidth = measure(stub);
    return { text, x: stubWidth + spaceWidth * 0.4, width, falseStart: { text: stub, x: 0, width: stubWidth } };
  };
}

export function offsetWord(word: PlacedWord, x: number): PlacedWord {
  word.x += x;
  if (word.falseStart) word.falseStart.x += x;
  return word;
}

/** Описка начинается с букв самого слова. */
function falseStartOf(word: string, seed: number, seq: number, fixes: number): string | null {
  if (fixes <= 0) return null;
  const letters = [...word];
  if (letters.length < 4) return null;
  if (noise(seed, seq, 31) > fixes * 0.07) return null;
  const len = 2 + Math.floor(noise(seed, seq, 32) * 3);
  return letters.slice(0, Math.min(len, letters.length - 1)).join('');
}
