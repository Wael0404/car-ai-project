import * as SecureStore from "expo-secure-store";
import type { WidgetTaskHandlerProps } from "react-native-android-widget";
import { setCurrentLang } from "@/i18n";
import { backToKm, entryAlive, pressKey, selectField, setMode, shownEntry, startEntry, submitEntry, withPending, type WidgetEntry } from "./entry";
import { addPending, CAR_WIDGET_NAME, currentCar, loadEntry, loadPending, loadSnapshot, nextCar, saveEntry, saveSnapshot } from "./snapshot";
import { widgetViews } from "./views";
import { loadWeather, refreshWeather } from "./weather";

/** The owner's language (saved by the app), for the widget's texts. */
async function applySavedLanguage() {
  try {
    const lang = await SecureStore.getItemAsync("carai.lang.v1");
    setCurrentLang(lang === "ar" ? "ar" : "fr");
  } catch {
    setCurrentLang("fr");
  }
}

let langReadAt = 0;

/**
 * Runs when Android asks for the widget (added, periodic update, resized)
 * or when one of its buttons is tapped, even with the app closed: next
 * car, and typing the check-in on its keypad. The widget opens on the
 * form: the first key types in the empty check-in it shows.
 */
async function handle(props: WidgetTaskHandlerProps) {
  if (props.widgetAction === "WIDGET_DELETED") return;
  const click = props.widgetAction === "WIDGET_CLICK" ? props.clickAction : undefined;
  const data = props.clickActionData ?? {};
  // Key presses come fast: the language is read again only now and then.
  if (click !== "KEY" || Date.now() - langReadAt > 60_000) {
    await applySavedLanguage();
    langReadAt = Date.now();
  }

  let snap = await loadSnapshot();
  const pending = await loadPending();
  const stored = await loadEntry();
  let entry: WidgetEntry | null = entryAlive(stored) ? stored : null;
  // What the widget shows: the check-in typed, or the empty form.
  const shown = shownEntry(withPending(snap, pending), entry);

  switch (click) {
    case "NEXT_CAR":
      if (snap) {
        snap = nextCar(snap);
        await saveSnapshot(snap);
      }
      // The other car's form starts empty.
      entry = null;
      break;
    case "ENTRY_START": {
      const carId = typeof data.carId === "string" ? data.carId : currentCar(snap)?.id;
      if (carId) {
        // From a box of "Ma voiture": the keypad types in that box (the check-in already begun goes on).
        const begun = entry && entry.carId === carId ? entry : startEntry(carId);
        entry = data.field === "km" || data.field === "fuel" ? selectField(begun, data.field) : begun;
      }
      break;
    }
    case "KEY":
      if (shown) {
        const k = String(data.k ?? "");
        // Erasing an empty box goes back to the one before.
        if (k === "del" && shown.step === "fuel" && !shown.fuel) entry = backToKm(shown);
        else if (k === "del" && shown.step === "price" && !shown.price) entry = selectField(shown, "fuel");
        else entry = pressKey(shown, k);
      }
      break;
    case "ENTRY_MODE":
      if (shown) entry = setMode(shown, data.mode === "l" ? "l" : data.mode === "none" ? "none" : "dt");
      break;
    case "ENTRY_FIELD":
      if (shown) entry = selectField(shown, data.field === "fuel" ? "fuel" : data.field === "price" ? "price" : "km");
      break;
    case "ENTRY_CANCEL":
      entry = null;
      break;
    case "ENTRY_OK": {
      const car = shown ? withPending(snap, pending)?.cars.find((c) => c.id === shown.carId) : undefined;
      if (!shown || !car) {
        entry = null;
        break;
      }
      const result = submitEntry(shown, car, pending.length);
      if (!result.pending) {
        entry = result.entry;
      } else if (await addPending(result.pending)) {
        pending.push(result.pending);
        entry = null;
        // The widget stays on the car just typed.
        if (snap) {
          snap = { ...snap, carId: car.id };
          await saveSnapshot(snap);
        }
      } else {
        entry = { ...shown, error: "full" };
      }
      break;
    }
  }

  // "Ma voiture" shows the weather: asked again (at most every 30 min) when Android redraws it, not on a key press.
  const weather = props.widgetInfo.widgetName === CAR_WIDGET_NAME ? (click ? await loadWeather() : await refreshWeather()) : null;
  props.renderWidget(widgetViews({ snap: withPending(snap, pending), entry, weather }, props.widgetInfo.height, props.widgetInfo.width, props.widgetInfo.widgetName));
  if (entry !== stored) await saveEntry(entry);
}

// One action at a time: two quick key presses must not both start from
// the same number and lose a digit.
let queue: Promise<void> = Promise.resolve();

export function widgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  const run = queue.then(() => handle(props));
  queue = run.catch(() => {});
  return run;
}
