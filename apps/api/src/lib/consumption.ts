import type { Fuel } from "./fuel.js";

/**
 * Fuel consumption from the owner's weekly check-ins (odometer + fuel put in
 * since the previous check-in), and whether it is normal for the car.
 */

/**
 * Pump prices in Tunisia (TND per liter). They are set by the state
 * (unchanged since November 2022); the owner can type another price.
 * GPL is left out: not sure of its price, the owner types liters or a price.
 */
export const PUMP_PRICE_TND: Partial<Record<Fuel, number>> = {
  Essence: 2.525,
  Hybride: 2.525,
  Diesel: 2.205,
};

export interface FuelPoint {
  date: Date;
  odometerKm: number;
  /** Fuel put in since the previous check-in. */
  liters: number;
}

/** Number of check-in intervals averaged (about two months of weeks). */
const MAX_PERIODS = 8;
/** Below this distance the tank level weighs too much: no figure yet. */
export const MIN_KM = 100;

export interface Period {
  from: string;
  to: string;
  km: number;
  liters: number;
  /** L/100 km of this interval alone (noisy: the tank is rarely at the same level). */
  l100: number | null;
}

export interface Consumption {
  /** Average L/100 km over the last check-ins; null until there is enough data. */
  avgL100: number | null;
  km: number;
  liters: number;
  /** Days covered by the average. */
  days: number;
  periods: Period[];
  /** Why there is no average yet. */
  missing: "no_entries" | "need_second" | "too_few_km" | "no_fuel" | null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const day = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Average consumption = fuel put in after the first check-in of the window,
 * divided by the distance driven over the window. Over several weeks the
 * difference in tank level between the first and last check-in fades out.
 */
export function computeConsumption(points: FuelPoint[]): Consumption {
  const sorted = [...points].sort((a, b) => a.odometerKm - b.odometerKm || a.date.getTime() - b.date.getTime());
  const periods: Period[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1]!;
    const b = sorted[i]!;
    const km = b.odometerKm - a.odometerKm;
    periods.push({ from: day(a.date), to: day(b.date), km, liters: round1(b.liters), l100: km >= 30 && b.liters > 0 ? round1((b.liters / km) * 100) : null });
  }
  const empty = { avgL100: null, km: 0, liters: 0, days: 0, periods };
  if (sorted.length === 0) return { ...empty, missing: "no_entries" };
  if (sorted.length === 1) return { ...empty, missing: "need_second" };

  const window = sorted.slice(-(MAX_PERIODS + 1));
  const first = window[0]!;
  const last = window[window.length - 1]!;
  const km = last.odometerKm - first.odometerKm;
  const liters = window.slice(1).reduce((sum, p) => sum + p.liters, 0);
  const days = Math.max(0, Math.round((last.date.getTime() - first.date.getTime()) / 86_400_000));
  const base = { km, liters: round1(liters), days, periods };
  if (km < MIN_KM) return { ...base, avgL100: null, missing: "too_few_km" };
  if (liters <= 0) return { ...base, avgL100: null, missing: "no_fuel" };
  return { ...base, avgL100: round1((liters / km) * 100), missing: null };
}

/* --------------------------------- Norms --------------------------------- */

export interface Norm {
  /** Normal range in real driving (mixed city / road), L/100 km. */
  lowL100: number;
  highL100: number;
  /** Manufacturer figure, when the AI knows it. */
  officialL100: number | null;
  source: "ai" | "estimate";
}

export interface CarForNorm {
  displacementL: number | null;
  powerHp: number | null;
  bodyType: string | null;
  modelYear: number | null;
  transmission: string | null;
}

/**
 * Rough normal range when the AI figure is not there (yet): from the engine
 * size and power, body and age. Typical real-world values in mixed driving.
 */
export function estimateNorm(car: CarForNorm, fuel: Fuel | null): Norm | null {
  if (fuel === "Électrique") return null;
  const diesel = fuel === "Diesel";
  const d = car.displacementL && car.displacementL > 0.5 && car.displacementL < 8 ? car.displacementL : null;
  const hp = car.powerHp && car.powerHp > 30 && car.powerHp < 700 ? car.powerHp : null;
  const byDisp = d === null ? null : diesel ? 3.0 + 1.6 * d : 3.9 + 2.0 * d;
  const byPower = hp === null ? null : diesel ? 3.0 + 0.024 * hp : 3.6 + 0.033 * hp;
  const known = [byDisp, byPower].filter((x): x is number => x !== null);
  let typical = known.length ? known.reduce((a, b) => a + b, 0) / known.length : diesel ? 5.8 : 7.0;

  if (fuel === "Hybride") typical *= 0.72;
  if (fuel === "GPL") typical *= 1.22; // a liter of GPL holds less energy
  const body = car.bodyType ?? "";
  if (body === "pickup") typical *= 1.2;
  else if (body === "suv" || body === "van" || body === "minivan") typical *= 1.15;
  const year = car.modelYear;
  if (/auto|cvt|dsg|edc/i.test(car.transmission ?? "") && year !== null && year < 2012) typical *= 1.07;
  if (year !== null && year < 2005) typical *= 1.08;

  return { lowL100: round1(typical * 0.85), highL100: round1(typical * 1.15), officialL100: null, source: "estimate" };
}

/** Accepts an AI answer only when it makes sense (else the estimate is used). */
export function saneNorm(n: { lowL100: number; highL100: number; officialL100: number | null }): boolean {
  const ok = (x: number) => Number.isFinite(x) && x >= 2 && x <= 30;
  return ok(n.lowL100) && ok(n.highL100) && n.lowL100 < n.highL100 && n.highL100 / n.lowL100 < 2.5 && (n.officialL100 === null || ok(n.officialL100));
}

export type Verdict = "economical" | "normal" | "slightly_high" | "high" | "check_entries";

/**
 * Normal when inside the range; "a bit high" up to 15 % above it; "high"
 * beyond. Far below the range (or absurd values), the entries are probably
 * wrong (a forgotten fill-up, a typo in the mileage).
 */
export function judge(avgL100: number, norm: Norm): Verdict {
  if (avgL100 < norm.lowL100 * 0.6 || avgL100 > 40) return "check_entries";
  if (avgL100 < norm.lowL100) return "economical";
  if (avgL100 <= norm.highL100) return "normal";
  if (avgL100 <= norm.highL100 * 1.15) return "slightly_high";
  return "high";
}
