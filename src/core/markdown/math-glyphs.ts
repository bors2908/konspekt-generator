export const integralSigns = '∫∬∮∯';
export const proportionalSigns = '∑∏⊕⊻∮∯';

const operators = `∑∏⊕⊻${integralSigns}∈`;

// Unicode хранит математические начертания в отдельных диапазонах.
// Сохраняем жирность, а каллиграфику и другие специальные алфавиты оставляем MathJax.
const boldRanges = [
  [0x1d400, 0x1d433], // латиница
  [0x1d468, 0x1d49b], // жирный курсив латиницы
  [0x1d6a8, 0x1d6e1], // греческий алфавит
  [0x1d71c, 0x1d755], // жирный курсив греческого алфавита
  [0x1d7ce, 0x1d7d7], // цифры
] as const;

export function mathGlyph(code: string | null) {
  if (!code || !/^[0-9a-f]{1,6}$/i.test(code)) return;
  const value = Number.parseInt(code, 16);
  if (value > 0x10ffff) return;
  const char = String.fromCodePoint(value);
  const operator = operators.includes(char);
  // NFKC раскладывает двойные интегралы и превращает ℤ в обычную Z.
  const character = operator || char === 'ℤ' ? char : char.normalize('NFKC');
  const bold = boldRanges.some(([first, last]) => value >= first && value <= last);
  const italic = (value >= 0x1d434 && value <= 0x1d467) || value === 0x210e
    || (value >= 0x1d6e2 && value <= 0x1d71b);
  if (char !== character && !italic && !bold) return;
  if (!operator && !/^[\p{L}\p{Nd}+−=<>.,:;!?·]$/u.test(character)) return;
  return { character, codePoint: character.codePointAt(0)!, bold };
}
