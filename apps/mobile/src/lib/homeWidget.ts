import * as SecureStore from "expo-secure-store";
import { useEffect, useState } from "react";

/**
 * The "Point de la semaine" widget on the home screen (garage): whether the
 * owner added it, and the car it shows. Robi offers it when the app opens.
 */
export interface HomeWidget {
  /** null: never asked; "later": asked again after a few days; "removed": not offered again. */
  state: "added" | "later" | "removed" | null;
  laterAt?: number;
  carId?: string;
}

const KEY = "carai.homeWidget.v1";
const ASK_AGAIN_MS = 3 * 86_400_000;
const listeners = new Set<() => void>();

export function readHomeWidget(): HomeWidget {
  try {
    const raw = SecureStore.getItem(KEY);
    if (raw) return { state: null, ...(JSON.parse(raw) as Partial<HomeWidget>) };
  } catch {
    // Unreadable: as new.
  }
  return { state: null };
}

function save(w: HomeWidget) {
  try {
    SecureStore.setItem(KEY, JSON.stringify(w));
  } catch {
    // Not kept: offered again next time.
  }
  listeners.forEach((l) => l());
}

export const setHomeWidget = (state: "added" | "later" | "removed") =>
  save({ ...readHomeWidget(), state, laterAt: state === "later" ? Date.now() : undefined });

export const setHomeWidgetCar = (carId: string) => save({ ...readHomeWidget(), carId });

/** Robi offers the widget: never asked yet, or "later" a few days ago. */
export const shouldOfferHomeWidget = (w: HomeWidget) => w.state === null || (w.state === "later" && Date.now() - (w.laterAt ?? 0) > ASK_AGAIN_MS);

export function useHomeWidget(): HomeWidget {
  const [w, setW] = useState(readHomeWidget);
  useEffect(() => {
    const update = () => setW(readHomeWidget());
    listeners.add(update);
    return () => {
      listeners.delete(update);
    };
  }, []);
  return w;
}
