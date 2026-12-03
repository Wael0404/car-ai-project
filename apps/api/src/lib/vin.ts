/**
 * VIN (Vehicle Identification Number) helpers, ISO 3779.
 *
 * A VIN has 17 characters, digits and capital letters except I, O and Q.
 * The 9th character is a check digit only for vehicles built for North
 * America (WMI starting with 1-5); European and most other VINs do not use it,
 * so it is enforced only there.
 */

import { randomBytes } from "node:crypto";

const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{17}$/;

/**
 * A car added without its carte grise has no VIN: it gets a key in its place,
 * "Q" + 16 characters. A real VIN never contains the letter Q, so a key and a
 * VIN can never be the same.
 */
export function newManualKey(): string {
  const alphabet = "ABCDEFGHJKLMNPRSTUVWXYZ0123456789";
  return "Q" + [...randomBytes(16)].map((b) => alphabet[b % alphabet.length]).join("");
}

/** True for the key of a car added without its carte grise. */
export const isManualKey = (vin: string) => vin.length === 17 && vin.startsWith("Q");

const TRANSLITERATION: Record<string, number> = {
  A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8,
  J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9,
  S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9,
};
const WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];

export function normalizeVin(raw: string): string {
  return raw.replace(/[\s-]/g, "").toUpperCase();
}

export function computeCheckDigit(vin: string): string {
  let sum = 0;
  for (let i = 0; i < 17; i++) {
    const ch = vin[i]!;
    const value = /\d/.test(ch) ? Number(ch) : TRANSLITERATION[ch];
    if (value === undefined) throw new Error(`Invalid VIN character: ${ch}`);
    sum += value * WEIGHTS[i]!;
  }
  const remainder = sum % 11;
  return remainder === 10 ? "X" : String(remainder);
}

export function isNorthAmericanVin(vin: string): boolean {
  return /^[1-5]/.test(vin);
}

export type VinValidation = { valid: true; vin: string } | { valid: false; reason: string };

export function validateVin(raw: string): VinValidation {
  const vin = normalizeVin(raw);
  if (vin.length !== 17) return { valid: false, reason: "Le VIN doit contenir 17 caractères." };
  if (!VIN_PATTERN.test(vin)) {
    return { valid: false, reason: "Le VIN contient des caractères interdits (I, O, Q ou symboles)." };
  }
  if (isNorthAmericanVin(vin) && computeCheckDigit(vin) !== vin[8]) {
    return { valid: false, reason: "Le chiffre de contrôle du VIN est incorrect." };
  }
  return { valid: true, vin };
}
