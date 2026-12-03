import { useEffect } from "react";
import { NativeModules, Platform, TurboModuleRegistry } from "react-native";
import { vehicleTitle } from "@/lib/format";
import type { CheckinStatus, Vehicle } from "@/lib/types";
import { loadSnapshot, saveSnapshot, WIDGET_NAME, type WidgetSnapshot } from "./snapshot";

/**
 * The phone's home-screen widget, from inside the app. Its native part is
 * only in the installed app (development or store build): in Expo Go the
 * widget library cannot even be loaded, so it is required only when present.
 */
export const phoneWidgetsAvailable = Platform.OS === "android" && (TurboModuleRegistry.get("AndroidWidget") != null || NativeModules.AndroidWidget != null);

type WidgetLib = typeof import("react-native-android-widget");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const widgetLib = (): WidgetLib => require("react-native-android-widget") as WidgetLib;

/** Saves what the widget shows and redraws the widgets already on the home screen. */
async function pushSnapshot(next: WidgetSnapshot) {
  const previous = await loadSnapshot();
  // Keeps the car the owner chose on the widget, if it still exists.
  const carId = previous?.carId && next.cars.some((c) => c.id === previous.carId) ? previous.carId : next.carId;
  const snap = { ...next, carId };
  await saveSnapshot(snap);
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { CheckinHomeWidget } = require("./CheckinHomeWidget") as typeof import("./CheckinHomeWidget");
  await widgetLib().requestWidgetUpdate({
    widgetName: WIDGET_NAME,
    renderWidget: () => ({ light: <CheckinHomeWidget snap={snap} theme="light" />, dark: <CheckinHomeWidget snap={snap} theme="dark" /> }),
    widgetNotFound: () => {},
  });
}

/** Keeps the phone widget up to date with the cars and their check-ins (and the language). */
export function usePhoneWidgetSync(cars: Vehicle[] | undefined, checkins: CheckinStatus[] | undefined, lang: string) {
  useEffect(() => {
    if (!phoneWidgetsAvailable || !cars || !checkins) return;
    const byId = new Map(checkins.map((c) => [c.vehicleId, c]));
    void pushSnapshot({
      carId: null,
      cars: cars.map((v) => {
        const s = byId.get(v.id);
        return {
          id: v.id,
          name: vehicleTitle(v),
          color: v.color,
          mileageKm: s?.mileageKm ?? v.mileageKm,
          lastCheckinAt: s?.lastCheckinAt ?? null,
          avgL100: s?.avgL100 ?? null,
          verdict: s?.verdict ?? null,
        };
      }),
    }).catch(() => {});
  }, [cars, checkins, lang]);
}

/**
 * Asks the phone to put the widget on its home screen (Android 8+, launcher
 * permitting): the phone shows its own "add widget" dialog. False when not possible.
 */
export async function pinPhoneWidget(): Promise<boolean> {
  if (!phoneWidgetsAvailable) return false;
  try {
    return await widgetLib().requestPinWidget({ widgetName: WIDGET_NAME });
  } catch {
    return false;
  }
}
