import { currentCar, type WidgetCar, type WidgetSnapshot } from "./snapshot";

/**
 * Typing the weekly check-in on the phone's home-screen widget, like the
 * app's "Point de la semaine" form: the mileage, the fuel put in (in
 * dinars, in liters, or none) and the price per liter. Android widgets
 * cannot hold text fields, so the widget shows its own keypad: it types in
 * the box touched. The widget opens on the form (see shownEntry). The
 * check-in is kept on the phone (pending) and the app sends it the next
 * time it opens.
 *
 * Pure functions only: the widget's task handler stores the results.
 */

export type EntryError = "km" | "kmLower" | "tooHigh" | "fuel" | "price" | "full";

export type EntryField = "km" | "fuel" | "price";
export type EntryMode = "dt" | "l" | "none";

export interface WidgetEntry {
  carId: string;
  /** The box the keypad types in. */
  step: EntryField;
  /** Digits typed. */
  km: string;
  /** Digits and at most one comma. */
  fuel: string;
  /** The fuel in dinars or in liters, or no fuel put in. */
  mode: EntryMode;
  /** Price per liter typed ("Modifier"); empty or missing: the known price. */
  price?: string;
  error: EntryError | null;
  /** Last key press: an entry left alone is dropped after a while. */
  updatedAt: number;
}

/** A check-in typed on the widget, not sent yet. */
export interface PendingCheckin {
  id: string;
  vehicleId: string;
  odometerKm: number;
  liters?: number;
  amountTnd?: number;
  priceTnd?: number;
  /** When it was typed (ISO): the server dates the check-in then. */
  at: string;
}

/** An entry left alone this long is dropped: the widget shows an empty form again. */
export const ENTRY_TTL_MS = 12 * 3_600_000;
/** At most this many check-ins wait on the phone (the storage is small). */
export const MAX_PENDING = 8;
const MAX_KM_DIGITS = 7;
/** Same limits as the server. */
const MAX_AMOUNT_TND = 5000;
const MAX_LITERS = 400;
const PRICE_MIN = 0.3;
const PRICE_MAX = 10;

export const entryAlive = (e: WidgetEntry | null, now = Date.now()): e is WidgetEntry => !!e && now - e.updatedAt < ENTRY_TTL_MS;

export const startEntry = (carId: string, now = Date.now()): WidgetEntry => ({ carId, step: "km", km: "", fuel: "", mode: "dt", error: null, updatedAt: now });

/**
 * The check-in the widget shows: the one being typed, else an empty one
 * for the car shown, so the widget opens on the form like the app. None
 * when that car's last check-in still waits on the phone: the widget then
 * shows it saved ("Saisir le point" types another one).
 *
 * `snap` is the one drawn, with the check-ins waiting (see withPending).
 */
export function shownEntry(snap: WidgetSnapshot | null, entry: WidgetEntry | null, now = Date.now()): WidgetEntry | null {
  if (entry) return entry;
  const car = currentCar(snap);
  return car && !car.pending ? startEntry(car.id, now) : null;
}

/** A decimal typed with the keypad: at most `whole` digits before the comma and `decimals` after. */
function typeDecimal(text: string, key: string, whole: number, decimals: number): string {
  if (key === "del") return text.slice(0, -1);
  if (key === ",") return text.includes(",") ? text : (text || "0") + ",";
  if (!/^\d$/.test(key)) return text;
  const [w, d] = text.split(",");
  if (d !== undefined ? d.length >= decimals : (w ?? "").length >= whole) return text;
  return text === "0" ? key : text + key;
}

/** A keypad key: "0"-"9", "," or "del". */
export function pressKey(e: WidgetEntry, key: string, now = Date.now()): WidgetEntry {
  const next = { ...e, error: null, updatedAt: now };
  if (e.step === "price") return { ...next, price: typeDecimal(e.price ?? "", key, 2, 3) };
  if (e.step === "fuel") return { ...next, fuel: typeDecimal(e.fuel, key, 4, 2) };
  if (key === "del") return { ...next, km: e.km.slice(0, -1) };
  if (!/^\d$/.test(key) || e.km.length >= MAX_KM_DIGITS) return next;
  return { ...next, km: e.km === "0" ? key : e.km + key };
}

/** En dinars, en litres, pas de plein. */
export function setMode(e: WidgetEntry, mode: EntryMode, now = Date.now()): WidgetEntry {
  // No box left for the keypad: back to the mileage.
  const step = mode === "none" || (mode === "l" && e.step === "price") ? "km" : e.step;
  return { ...e, mode, step, error: null, updatedAt: now };
}

/** Back from the fuel to the mileage. */
export const backToKm = (e: WidgetEntry, now = Date.now()): WidgetEntry => ({ ...e, step: "km", error: null, updatedAt: now });

export const fuelValue = (fuel: string): number => (fuel ? Number(fuel.replace(",", ".")) || 0 : 0);

/** Same rule as the server: at most 1500 km a day (3000 km at least) since the last check-in. */
function kmJump(car: WidgetCar, km: number, now: number): boolean {
  const floor = car.mileageKm ?? 0;
  if (!car.lastCheckinAt || floor === 0) return false;
  const days = Math.max(1, (now - Date.parse(car.lastCheckinAt)) / 86_400_000);
  return km - floor > Math.max(3000, days * 1500);
}

/** Touching a box (mileage, fuel, price per liter): the keypad types there. */
export function selectField(e: WidgetEntry, field: EntryField, now = Date.now()): WidgetEntry {
  // Touching the fuel box after "Pas de plein": the owner did put fuel in.
  const mode = field !== "km" && e.mode === "none" ? "dt" : field === "price" ? "dt" : e.mode;
  return { ...e, step: field, mode, price: field === "price" ? (e.price ?? "") : e.price, error: null, updatedAt: now };
}

/** The price per liter used: the one typed, else the known one (null: unknown, undefined: left to the server). */
export function priceOf(e: WidgetEntry, car: WidgetCar): number | null | undefined {
  const typed = fuelValue(e.price ?? "");
  return typed > 0 ? typed : car.priceTnd;
}

/** The liters a sum in dinars makes, at the price used (null when not known). */
export function litersOf(e: WidgetEntry, car: WidgetCar): number | null {
  const value = fuelValue(e.fuel);
  const price = priceOf(e, car);
  return e.mode === "dt" && value > 0 && price ? value / price : null;
}

/** The fuel box is needed: a fuel car, in dinars or liters. */
export const needsFuel = (e: WidgetEntry, car: WidgetCar) => !car.electric && e.mode !== "none";

function kmError(e: WidgetEntry, car: WidgetCar, now: number): EntryError | null {
  if (!e.km) return "km";
  const km = Number(e.km);
  if (km < (car.mileageKm ?? 0)) return "kmLower";
  if (kmJump(car, km, now)) return "tooHigh";
  return null;
}

/**
 * The "next" / "save" button. Returns the entry to show (the same with an
 * error, or on the next box) or, when done, the check-in to keep.
 */
export function submitEntry(
  e: WidgetEntry,
  car: WidgetCar,
  pendingCount: number,
  now = Date.now(),
): { entry: WidgetEntry; pending: null } | { entry: null; pending: PendingCheckin } {
  const fail = (error: EntryError, step = e.step) => ({ entry: { ...e, step, error, updatedAt: now }, pending: null });
  const km = Number(e.km);
  // The mileage is checked first, even when the fuel box was typed first.
  const badKm = kmError(e, car, now);
  if (badKm) return fail(badKm, "km");
  const fuel = needsFuel(e, car) ? fuelValue(e.fuel) : 0;
  if (needsFuel(e, car)) {
    // From the mileage, "next" goes to the fuel box.
    if (fuel <= 0 && e.step === "km") return { entry: { ...e, step: "fuel", error: null, updatedAt: now }, pending: null };
    if (fuel <= 0) return fail("fuel", "fuel");
    if (fuel > (e.mode === "dt" ? MAX_AMOUNT_TND : MAX_LITERS)) return fail("tooHigh", "fuel");
  }
  const typedPrice = e.mode === "dt" && fuel > 0 && e.price ? fuelValue(e.price) : 0;
  if (e.mode === "dt" && fuel > 0) {
    if (e.price && (typedPrice < PRICE_MIN || typedPrice > PRICE_MAX)) return fail("price", "price");
    // The server knows no price for this car: it must be typed.
    if (!e.price && car.priceTnd === null) return fail("price", "price");
  }
  if (pendingCount >= MAX_PENDING) return fail("full");
  const at = new Date(now).toISOString();
  return {
    entry: null,
    pending: {
      id: `${e.carId}@${at}`,
      vehicleId: e.carId,
      odometerKm: km,
      ...(fuel > 0 ? (e.mode === "dt" ? { amountTnd: fuel, ...(typedPrice > 0 ? { priceTnd: typedPrice } : {}) } : { liters: fuel }) : {}),
      at,
    },
  };
}

/** What the "save" button does now: go to the fuel box, or save. */
export const nextIsFuel = (e: WidgetEntry, car: WidgetCar) => e.step === "km" && needsFuel(e, car) && fuelValue(e.fuel) <= 0;

/**
 * The cars as the widget shows them: with the check-ins still on the
 * phone (their mileage counts, the week's check-in is done).
 */
export function withPending(snap: WidgetSnapshot | null, pending: PendingCheckin[]): WidgetSnapshot | null {
  if (!snap || pending.length === 0) return snap;
  return {
    ...snap,
    cars: snap.cars.map((c) => {
      const mine = pending.filter((p) => p.vehicleId === c.id);
      if (mine.length === 0) return c;
      const km = Math.max(c.mileageKm ?? 0, ...mine.map((p) => p.odometerKm));
      const last = mine.map((p) => p.at).sort().at(-1)!;
      // The kilometers typed bring the oil change closer.
      const driven = km - (c.mileageKm ?? km);
      const oil =
        c.oil && c.oil.kmLeft !== null && driven > 0
          ? { ...c.oil, kmLeft: c.oil.kmLeft - driven, status: c.oil.kmLeft - driven <= 0 ? ("overdue" as const) : c.oil.status }
          : c.oil;
      // The price typed is the one to suggest next time.
      const typedPrice = mine.map((p) => p.priceTnd).filter((p): p is number => !!p).at(-1);
      return {
        ...c,
        mileageKm: km,
        lastCheckinAt: !c.lastCheckinAt || last > c.lastCheckinAt ? last : c.lastCheckinAt,
        pending: mine.length,
        oil,
        ...(typedPrice ? { priceTnd: typedPrice } : {}),
      };
    }),
  };
}
