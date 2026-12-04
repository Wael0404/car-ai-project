import type { EntryMode } from "./entry";

/**
 * Sizes (dp) of the check-in form drawn in the phone widget, fitted to the
 * widget's height: a widget cannot scroll, so what does not fit is left
 * out, least useful first (the hints, then the fuel question). Null when
 * even the bare form does not fit: the widget then shows its compact keypad.
 */
export interface FormLayout {
  boxH: number;
  segH: number;
  keyH: number;
  saveH: number;
  /** "🛢️ Vidange : 12 janvier · dans 3 550 km" under the car's name. */
  oil: boolean;
  /** "Dernier relevé : 150 000 km" under the mileage. */
  kmHelper: boolean;
  /** "Carburant mis depuis le dernier point" above the three choices. */
  fuelQ: boolean;
  /** "Plusieurs pleins ? Additionnez-les." under the fuel. */
  amountHelper: boolean;
  /** "Prix du litre : 2,525 DT · Modifier". */
  priceLine: boolean;
}

export const FORM_CHROME = 28; // padding 12 and border 2, top and bottom
export const FORM_GAP = 6;
export const FORM_HEADER = 24;
export const FORM_LABEL = 20;
export const FORM_HELPER = 18;
export const FORM_FUEL_Q = 22;
export const FORM_HINT = 36;
export const FORM_PRICE_LINE = 20;
export const FORM_OIL = 18;
const KEY_MIN = 30;
const KEY_MAX = 46;

export function formLayout(
  height: number,
  f: { electric: boolean; mode: EntryMode; priceBox: boolean; priceLine: boolean; oil: boolean },
): FormLayout | null {
  const inner = height - FORM_CHROME;
  const amountBox = !f.electric && f.mode !== "none";
  const L: FormLayout = { boxH: 38, segH: 30, keyH: KEY_MIN, saveH: 40, oil: false, kmHelper: false, fuelQ: false, amountHelper: false, priceLine: false };

  const total = () => {
    let h = FORM_HEADER + (L.oil ? FORM_GAP + FORM_OIL : 0);
    h += FORM_GAP + FORM_LABEL + 2 + L.boxH + (L.kmHelper ? 2 + FORM_HELPER : 0);
    if (f.electric) h += FORM_GAP + FORM_HINT;
    else {
      h += FORM_GAP + (L.fuelQ ? FORM_FUEL_Q + 4 : 0) + L.segH;
      h += FORM_GAP + (amountBox ? FORM_LABEL + 2 + L.boxH + (L.amountHelper ? 2 + FORM_HELPER : 0) : FORM_HINT);
      if (f.priceBox) h += FORM_GAP + FORM_LABEL + 2 + L.boxH;
      else if (L.priceLine) h += FORM_GAP + FORM_PRICE_LINE;
    }
    h += FORM_GAP + 2 * L.keyH + 4;
    h += FORM_GAP + L.saveH;
    return h;
  };

  if (height <= 0 || total() > inner) return null;
  const tryAdd = (k: "oil" | "kmHelper" | "fuelQ" | "amountHelper" | "priceLine") => {
    L[k] = true;
    if (total() > inner) L[k] = false;
  };
  // The next oil change first: the one thing the form does not show otherwise.
  if (f.oil) tryAdd("oil");
  tryAdd("kmHelper");
  if (!f.electric) tryAdd("fuelQ");
  if (amountBox) tryAdd("amountHelper");
  if (f.priceLine && !f.priceBox) tryAdd("priceLine");
  // Roomier boxes and buttons, then bigger keys with what is left.
  Object.assign(L, { boxH: 44, segH: 34, saveH: 44 });
  if (total() > inner) Object.assign(L, { boxH: 38, segH: 30, saveH: 40 });
  L.keyH = Math.min(KEY_MAX, KEY_MIN + Math.floor((inner - total()) / 2));
  return L;
}
