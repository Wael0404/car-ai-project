/**
 * Tunisian phone number -> "+216XXXXXXXX" (8 digits: mobile 2x/4x/5x/9x or
 * fixed 3x/7x), accepting spaces, dots, dashes and the +216 / 00216 prefix.
 * Null if it is not a valid number.
 */
export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/[\s.\-()/]/g, "");
  const m = digits.match(/^(?:\+216|00216|216)?([2-9]\d{7})$/);
  return m ? `+216${m[1]}` : null;
}
