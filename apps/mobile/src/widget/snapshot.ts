import * as SecureStore from "expo-secure-store";
import type { ConsumptionVerdict } from "@/lib/types";

/**
 * What the phone's home-screen widget shows, saved by the app each time
 * its data changes: the widget is drawn while the app is closed (no
 * network, no session there), from this copy.
 */

export const WIDGET_NAME = "Checkin";
const KEY = "carai.phoneWidget.v1";
/** Same rule as the server: the check-in is due again after 6 days. */
const DUE_AFTER_MS = 6 * 86_400_000;

export interface WidgetCar {
  id: string;
  name: string;
  color: string;
  mileageKm: number | null;
  lastCheckinAt: string | null;
  avgL100: number | null;
  verdict: ConsumptionVerdict | null;
}

export interface WidgetSnapshot {
  /** Car shown (switched with the widget's button). */
  carId: string | null;
  cars: WidgetCar[];
}

export const isDue = (c: WidgetCar, now = Date.now()) => !c.lastCheckinAt || now - Date.parse(c.lastCheckinAt) > DUE_AFTER_MS;

export async function loadSnapshot(): Promise<WidgetSnapshot | null> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    return raw ? (JSON.parse(raw) as WidgetSnapshot) : null;
  } catch {
    return null;
  }
}

export async function saveSnapshot(s: WidgetSnapshot): Promise<void> {
  try {
    await SecureStore.setItemAsync(KEY, JSON.stringify(s));
  } catch {
    // Not kept: the widget shows the previous copy.
  }
}

/** The car to show: the chosen one, else the first one due, else the first. */
export function currentCar(s: WidgetSnapshot | null): WidgetCar | null {
  if (!s || s.cars.length === 0) return null;
  return s.cars.find((c) => c.id === s.carId) ?? s.cars.find((c) => isDue(c)) ?? s.cars[0]!;
}

/** The widget's "next car" button. */
export function nextCar(s: WidgetSnapshot): WidgetSnapshot {
  const current = currentCar(s);
  if (!current || s.cars.length < 2) return s;
  const i = s.cars.findIndex((c) => c.id === current.id);
  return { ...s, carId: s.cars[(i + 1) % s.cars.length]!.id };
}
