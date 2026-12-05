import type { WidgetSnapshot } from "./snapshot";

/**
 * Check-ins typed on the keypad of the old "Point de la semaine" widget,
 * kept on the phone until the app sends them (see useWidgetCheckinSync).
 * The widget is now "Ma voiture", which opens the app to type: no new
 * ones are added, the ones left are still sent.
 */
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
