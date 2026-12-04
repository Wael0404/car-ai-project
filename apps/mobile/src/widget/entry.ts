import type { WidgetCar, WidgetSnapshot } from "./snapshot";

/**
 * Typing the weekly check-in on the phone's home-screen widget. Android
 * widgets cannot hold text fields, so the widget shows its own keypad
 * under two boxes, the mileage and the fuel paid (the box touched is typed
 * in). The check-in is kept on the phone (pending) and the app sends it
 * the next time it opens.
 *
 * Pure functions only: the widget's task handler stores the results.
 */

export type EntryError = "km" | "kmLower" | "tooHigh" | "full";

export interface WidgetEntry {
  carId: string;
  /** The box the keypad types in. */
  step: "km" | "fuel";
  /** Digits typed. */
  km: string;
  /** Digits and at most one comma. */
  fuel: string;
  /** The fuel in dinars or in liters. */
  mode: "dt" | "l";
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
  /** When it was typed (ISO): the server dates the check-in then. */
  at: string;
}

/** An entry left alone this long is dropped: the widget shows the car again. */
export const ENTRY_TTL_MS = 15 * 60_000;
/** At most this many check-ins wait on the phone (the storage is small). */
export const MAX_PENDING = 8;
const MAX_KM_DIGITS = 7;
/** Same limits as the server. */
const MAX_AMOUNT_TND = 5000;
const MAX_LITERS = 400;

export const entryAlive = (e: WidgetEntry | null, now = Date.now()): e is WidgetEntry => !!e && now - e.updatedAt < ENTRY_TTL_MS;

export const startEntry = (carId: string, now = Date.now()): WidgetEntry => ({ carId, step: "km", km: "", fuel: "", mode: "dt", error: null, updatedAt: now });

/** A keypad key: "0"-"9", "," or "del". */
export function pressKey(e: WidgetEntry, key: string, now = Date.now()): WidgetEntry {
  const next = { ...e, error: null, updatedAt: now };
  if (e.step === "km") {
    if (key === "del") return { ...next, km: e.km.slice(0, -1) };
    if (!/^\d$/.test(key) || e.km.length >= MAX_KM_DIGITS) return next;
    return { ...next, km: e.km === "0" ? key : e.km + key };
  }
  if (key === "del") return { ...next, fuel: e.fuel.slice(0, -1) };
  if (key === ",") return e.fuel.includes(",") ? next : { ...next, fuel: (e.fuel || "0") + "," };
  if (!/^\d$/.test(key)) return next;
  const [whole, decimals] = e.fuel.split(",");
  if (decimals !== undefined ? decimals.length >= 2 : (whole ?? "").length >= 4) return next;
  return { ...next, fuel: e.fuel === "0" ? key : e.fuel + key };
}

export const setMode = (e: WidgetEntry, mode: "dt" | "l", now = Date.now()): WidgetEntry => ({ ...e, mode, error: null, updatedAt: now });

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

/** Touching one of the two boxes (mileage, fuel): the keypad types there. */
export const selectField = (e: WidgetEntry, field: "km" | "fuel", now = Date.now()): WidgetEntry => ({ ...e, step: field, error: null, updatedAt: now });

function kmError(e: WidgetEntry, car: WidgetCar, now: number): EntryError | null {
  if (!e.km) return "km";
  const km = Number(e.km);
  if (km < (car.mileageKm ?? 0)) return "kmLower";
  if (kmJump(car, km, now)) return "tooHigh";
  return null;
}

/**
 * The "next" / "save" key. Returns the entry to show (the same with an
 * error, or on the fuel box) or, when done, the check-in to keep.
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
  if (e.step === "km" && !car.electric) return { entry: { ...e, step: "fuel", error: null, updatedAt: now }, pending: null };
  const fuel = car.electric ? 0 : fuelValue(e.fuel);
  if (fuel > (e.mode === "dt" ? MAX_AMOUNT_TND : MAX_LITERS)) return fail("tooHigh", "fuel");
  if (pendingCount >= MAX_PENDING) return fail("full");
  const at = new Date(now).toISOString();
  return {
    entry: null,
    pending: {
      id: `${e.carId}@${at}`,
      vehicleId: e.carId,
      odometerKm: km,
      ...(fuel > 0 ? (e.mode === "dt" ? { amountTnd: fuel } : { liters: fuel }) : {}),
      at,
    },
  };
}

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
      return { ...c, mileageKm: km, lastCheckinAt: !c.lastCheckinAt || last > c.lastCheckinAt ? last : c.lastCheckinAt, pending: mine.length, oil };
    }),
  };
}
