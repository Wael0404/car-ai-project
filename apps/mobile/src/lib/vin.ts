import { t as tr } from "@/i18n";

/** Quick client-side check; the API does the full validation (check digit...). */
export function normalizeVin(raw: string): string {
  return raw.replace(/[\s-]/g, "").toUpperCase();
}

export function vinError(raw: string): string | null {
  const vin = normalizeVin(raw);
  if (vin.length === 0) return null;
  if (/[IOQ]/.test(vin)) return tr("ui.vin.noIOQ");
  if (!/^[A-Z0-9]*$/.test(vin)) return tr("ui.vin.lettersDigitsOnly");
  if (vin.length !== 17) return tr("ui.vin.length", { n: vin.length });
  return null;
}
