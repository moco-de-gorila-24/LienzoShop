/** "M" → "Talla M", but "15 oz" stays as is: a mug's size is its capacity. Same rule as src/lib/format.ts. */
export function sizeLabel(size: string): string {
  return /^\d/.test(size) ? size : `Talla ${size}`;
}
