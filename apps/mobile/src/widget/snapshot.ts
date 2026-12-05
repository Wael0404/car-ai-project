import * as SecureStore from "expo-secure-store";
import type { ConsumptionVerdict, NextOil } from "@/lib/types";
import type { PendingCheckin, WidgetEntry } from "./entry";

/**
 * What the phone's home-screen widget shows, saved by the app each time
 * its data changes: the widget is drawn while the app is closed (no
 * network, no session there), from this copy.
 */

export const WIDGET_NAME = "Checkin";
/** "Ma voiture": the mileage, the date and time, the oil gauge and shortcuts. */
export const CAR_WIDGET_NAME = "Car";
const KEY = "carai.phoneWidget.v1";
const ENTRY_KEY = "carai.phoneWidget.entry.v1";
const PENDING_KEY = "carai.phoneWidget.pending.v1";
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
  /** "Essence", "Diesel"... (null: unknown). */
  fuel?: string | null;
  /** Electric: only the mileage is typed. */
  electric?: boolean;
  /** The next oil change. */
  oil?: NextOil | null;
  /** Price per liter to suggest (the last one typed, else the pump price); null: unknown. */
  priceTnd?: number | null;
  /** Check-ins typed on the widget, waiting for the app (added when drawn). */
  pending?: number;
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

/* --------------------- Typing on the widget (see ./entry) --------------------- */

// The entry being typed, kept in memory between key presses (the widget's
// code stays loaded) and on the phone in case it is not.
let entryMemo: WidgetEntry | null | undefined;

export async function loadEntry(): Promise<WidgetEntry | null> {
  if (entryMemo !== undefined) return entryMemo;
  try {
    const raw = await SecureStore.getItemAsync(ENTRY_KEY);
    entryMemo = raw ? (JSON.parse(raw) as WidgetEntry) : null;
  } catch {
    entryMemo = null;
  }
  return entryMemo;
}

export async function saveEntry(e: WidgetEntry | null): Promise<void> {
  entryMemo = e;
  try {
    if (e) await SecureStore.setItemAsync(ENTRY_KEY, JSON.stringify(e));
    else await SecureStore.deleteItemAsync(ENTRY_KEY);
  } catch {
    // Kept in memory only.
  }
}

/** Check-ins typed on the widget and not sent yet, oldest first. */
export async function loadPending(): Promise<PendingCheckin[]> {
  try {
    const raw = await SecureStore.getItemAsync(PENDING_KEY);
    return raw ? (JSON.parse(raw) as PendingCheckin[]) : [];
  } catch {
    return [];
  }
}

async function savePending(list: PendingCheckin[]): Promise<void> {
  if (list.length === 0) await SecureStore.deleteItemAsync(PENDING_KEY);
  else await SecureStore.setItemAsync(PENDING_KEY, JSON.stringify(list));
}

/** Keeps a check-in typed on the widget. False if it could not be stored. */
export async function addPending(p: PendingCheckin): Promise<boolean> {
  try {
    await savePending([...(await loadPending()), p]);
    return true;
  } catch {
    return false;
  }
}

/** Forgets check-ins the app sent (or the server refused), read again just before. */
export async function removePending(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  try {
    await savePending((await loadPending()).filter((p) => !ids.includes(p.id)));
  } catch {
    // Sent again next time: the server recognizes it (same reading, same date).
  }
}
