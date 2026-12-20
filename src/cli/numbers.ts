export function numberOption(value: string | undefined, name: string, valid: (n: number) => boolean) {
  if (value === undefined) return undefined;
  const number = Number(value);
  if (!value.trim() || !Number.isFinite(number) || !valid(number)) {
    throw new Error(`Некорректное значение --${name}: ${value}`);
  }
  return number;
}
