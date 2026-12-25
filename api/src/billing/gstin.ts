const SHAPE = /^(0[1-9]|[12]\d|3[0-8]|97)[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** The last character of a GSTIN, worked out from the first 14. */
export function gstinCheckCharacter(first14: string) {
  let sum = 0;
  for (const [index, character] of [...first14].entries()) {
    const product = DIGITS.indexOf(character) * (index % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return DIGITS[(36 - (sum % 36)) % 36]!;
}

/** Catches typing mistakes. It cannot tell whether the number belongs to the restaurant. */
export const isGstin = (text: string) =>
  SHAPE.test(text) && gstinCheckCharacter(text.slice(0, 14)) === text[14];
