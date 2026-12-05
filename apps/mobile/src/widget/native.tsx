import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect } from "react";
import { Alert, AppState, NativeModules, Platform, TurboModuleRegistry } from "react-native";
import { useRobi } from "@/components/RobiToast";
import { t } from "@/i18n";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { vehicleTitle } from "@/lib/format";
import type { CheckinStatus, Vehicle } from "@/lib/types";
import { invalidateCar } from "@/lib/vehicles";
import type { PendingCheckin } from "./entry";
import { CLOCK_WIDGET_NAME, loadPending, loadSnapshot, removePending, saveSnapshot, WIDGET_NAME, type WidgetSnapshot } from "./snapshot";

/**
 * The phone's home-screen widget, from inside the app. Its native part is
 * only in the installed app (development or store build): in Expo Go the
 * widget library cannot even be loaded, so it is required only when present.
 */
export const phoneWidgetsAvailable = Platform.OS === "android" && (TurboModuleRegistry.get("AndroidWidget") != null || NativeModules.AndroidWidget != null);

type WidgetLib = typeof import("react-native-android-widget");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const widgetLib = (): WidgetLib => require("react-native-android-widget") as WidgetLib;

/** Redraws the widgets already on the home screen. */
async function refreshPhoneWidget() {
  // Drawing needs the widget library: loaded only here, in the installed app.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { loadWidgetState, widgetViews } = require("./views") as typeof import("./views");
  for (const widgetName of [WIDGET_NAME, CLOCK_WIDGET_NAME]) {
    await widgetLib().requestWidgetUpdate({
      widgetName,
      renderWidget: async (info) => widgetViews(await loadWidgetState(), info.height, info.width, widgetName),
      widgetNotFound: () => {},
    });
  }
}

/** Saves what the widget shows and redraws the widgets already on the home screen. */
async function pushSnapshot(next: WidgetSnapshot) {
  const previous = await loadSnapshot();
  // Keeps the car the owner chose on the widget, if it still exists.
  const carId = previous?.carId && next.cars.some((c) => c.id === previous.carId) ? previous.carId : next.carId;
  await saveSnapshot({ ...next, carId });
  await refreshPhoneWidget();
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
          fuel: s?.fuel ?? null,
          electric: s?.fuel === "Électrique",
          oil: s?.oil ?? null,
          ...(s && s.priceTnd !== undefined ? { priceTnd: s.priceTnd } : {}),
        };
      }),
    }).catch(() => {});
  }, [cars, checkins, lang]);
}

/* ------------------------ Check-ins typed on the widget ------------------------ */

let sending = false;

/** "150 230 km, 50 DT": what the owner typed, to show it back. */
function typed(p: PendingCheckin): string {
  const km = t("unit.km", { n: p.odometerKm.toLocaleString("fr-FR") });
  if (p.amountTnd) return `${km}, ${p.amountTnd.toLocaleString("fr-FR")} ${t("fuel.phone.dt")}`;
  if (p.liters) return `${km}, ${p.liters.toLocaleString("fr-FR")} ${t("fuel.phone.l")}`;
  return km;
}

/**
 * Sends the check-ins typed on the widget, oldest first. One the server
 * refuses (mileage lower than the last one...) is dropped and returned, to
 * tell the owner; a network failure leaves the rest for next time.
 */
async function sendPendingCheckins(): Promise<{ sent: PendingCheckin[]; refused: { p: PendingCheckin; reason: string }[] }> {
  const sent: PendingCheckin[] = [];
  const refused: { p: PendingCheckin; reason: string }[] = [];
  for (const p of await loadPending()) {
    try {
      await api.addCheckin(p.vehicleId, {
        odometerKm: p.odometerKm,
        ...(p.liters ? { liters: p.liters } : {}),
        ...(p.amountTnd ? { amountTnd: p.amountTnd } : {}),
        ...(p.priceTnd ? { priceTnd: p.priceTnd } : {}),
        recordedAt: p.at,
      });
      sent.push(p);
    } catch (err) {
      const final = err instanceof ApiError && err.status >= 400 && err.status < 500 && ![401, 408, 429].includes(err.status);
      if (!final) break;
      const reason = err.code === "KM_JUMP" ? t("fuel.err.kmJump") : err.code === "NEED_PRICE" ? t("fuel.err.price") : err.message;
      refused.push({ p, reason });
    }
  }
  await removePending([...sent, ...refused.map((r) => r.p)].map((p) => p.id));
  return { sent, refused };
}

/**
 * When the app opens (signed in): sends the check-ins typed on the phone
 * widget, then refreshes the screens and the widget.
 */
export function useWidgetCheckinSync() {
  const { status } = useAuth();
  const qc = useQueryClient();
  const robi = useRobi();

  useEffect(() => {
    if (!phoneWidgetsAvailable || status !== "signedIn") return;
    const run = async () => {
      if (sending) return;
      sending = true;
      try {
        const { sent, refused } = await sendPendingCheckins();
        if (sent.length === 0 && refused.length === 0) return;
        for (const id of new Set([...sent, ...refused.map((r) => r.p)].map((p) => p.vehicleId))) {
          void qc.invalidateQueries({ queryKey: ["fuel-log", id] });
          void invalidateCar(qc, id);
        }
        void qc.invalidateQueries({ queryKey: ["checkins"] });
        void qc.invalidateQueries({ queryKey: ["vehicles"], exact: true });
        await refreshPhoneWidget().catch(() => {});
        if (sent.length > 0) {
          robi.say(sent.length > 1 ? t("fuel.phone.syncedMany", { n: sent.length }) : t("fuel.phone.syncedOne"), { mood: "celebrate" });
        }
        const cars = (await loadSnapshot())?.cars ?? [];
        for (const { p, reason } of refused) {
          const car = cars.find((c) => c.id === p.vehicleId)?.name ?? "";
          Alert.alert(t("fuel.phone.refusedTitle"), t("fuel.phone.refusedText", { car, reason, typed: typed(p) }), [
            { text: t("common.ok"), style: "cancel" },
            { text: t("fuel.phone.fix"), onPress: () => router.push({ pathname: "/checkin", params: { vehicleId: p.vehicleId } } as never) },
          ]);
        }
      } catch {
        // Tried again the next time the app comes to the front.
      } finally {
        sending = false;
      }
    };
    void run();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void run();
    });
    return () => sub.remove();
  }, [status, qc, robi]);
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
