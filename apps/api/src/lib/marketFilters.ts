import { GEARBOXES, type Gearbox } from "./equipment.js";

/**
 * What "Voitures à vendre" filters on is saved with each listing when it is
 * published (make, model, year, fuel, gearbox): the car's details come from
 * the VIN research and the carte grise, which a database query cannot read.
 */

/** "RENAULT" -> "Renault", "MERCEDES-BENZ" -> "Mercedes-Benz"; short acronyms (BMW, KIA, MG, DS) stay as they are. */
export function makeName(make: string): string {
  const m = make.trim().replace(/\s+/g, " ");
  if (m.length <= 3 || m !== m.toUpperCase()) return m;
  return m.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, sep: string, c: string) => sep + c.toUpperCase());
}

/**
 * Manual or automatic: what the owner said, else guessed from the research's
 * text ("Boîte automatique 6 rapports", "BVM5", "CVT", "EAT8"...). Robotised
 * gearboxes count as automatic: no clutch pedal for the buyer.
 */
export function gearboxKind(owner: string | null | undefined, research: string | null | undefined): Gearbox | null {
  if (owner && owner in GEARBOXES) return owner as Gearbox;
  const s = (research ?? "").toLowerCase();
  if (/auto|cvt|dsg|edc|bva|dct|tiptronic|s.tronic|steptronic|powershift|robot|\beat\d/.test(s)) return "automatic";
  if (/manu|bvm|m[ée]canique/.test(s)) return "manual";
  return null;
}

/**
 * Values counted in the market (makes, cities): spellings that differ only by
 * case are one, shown with their most common spelling; most frequent first.
 */
export function mergeFacets(rows: Array<{ value: string | null; count: number }>, max = 40): Array<{ value: string; count: number }> {
  const groups = new Map<string, { count: number; spellings: Map<string, number> }>();
  for (const r of rows) {
    const value = r.value?.trim();
    if (!value) continue;
    const key = value.toLowerCase();
    const g = groups.get(key) ?? { count: 0, spellings: new Map<string, number>() };
    g.count += r.count;
    g.spellings.set(value, (g.spellings.get(value) ?? 0) + r.count);
    groups.set(key, g);
  }
  return [...groups.values()]
    .map((g) => ({ value: [...g.spellings.entries()].sort((a, b) => b[1] - a[1])[0]![0], count: g.count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value, "fr"))
    .slice(0, max);
}
