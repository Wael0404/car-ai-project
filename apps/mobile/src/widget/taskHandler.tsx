import * as SecureStore from "expo-secure-store";
import type { WidgetTaskHandlerProps } from "react-native-android-widget";
import { setCurrentLang } from "@/i18n";
import { backToKm, entryAlive, pressKey, selectField, setMode, startEntry, submitEntry, withPending, type WidgetEntry } from "./entry";
import { addPending, currentCar, loadEntry, loadPending, loadSnapshot, nextCar, saveEntry, saveSnapshot } from "./snapshot";
import { widgetViews } from "./views";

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
 * car, and typing the check-in on its keypad.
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

  switch (click) {
    case "NEXT_CAR":
      if (snap) {
        snap = nextCar(snap);
        await saveSnapshot(snap);
      }
      break;
    case "ENTRY_START": {
      const carId = typeof data.carId === "string" ? data.carId : currentCar(snap)?.id;
      if (carId) entry = startEntry(carId);
      break;
    }
    case "KEY":
      if (entry) {
        const k = String(data.k ?? "");
        // Erasing an empty box goes back to the one before.
        if (k === "del" && entry.step === "fuel" && !entry.fuel) entry = backToKm(entry);
        else if (k === "del" && entry.step === "price" && !entry.price) entry = selectField(entry, "fuel");
        else entry = pressKey(entry, k);
      }
      break;
    case "ENTRY_MODE":
      if (entry) entry = setMode(entry, data.mode === "l" ? "l" : data.mode === "none" ? "none" : "dt");
      break;
    case "ENTRY_FIELD":
      if (entry) entry = selectField(entry, data.field === "fuel" ? "fuel" : data.field === "price" ? "price" : "km");
      break;
    case "ENTRY_CANCEL":
      entry = null;
      break;
    case "ENTRY_OK": {
      const car = entry ? withPending(snap, pending)?.cars.find((c) => c.id === entry!.carId) : undefined;
      if (!entry || !car) {
        entry = null;
        break;
      }
      const result = submitEntry(entry, car, pending.length);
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
        entry = { ...entry, error: "full" };
      }
      break;
    }
  }

  props.renderWidget(widgetViews({ snap: withPending(snap, pending), entry }, props.widgetInfo.height, props.widgetInfo.width));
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
