import * as SecureStore from "expo-secure-store";
import type { WidgetTaskHandlerProps } from "react-native-android-widget";
import { setCurrentLang } from "@/i18n";
import { withPending } from "./pending";
import { loadPending, loadSnapshot, nextCar, saveSnapshot } from "./snapshot";
import { loadWidgetStyle } from "./styles";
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

/**
 * Runs when Android asks for the widget (added, periodic update, resized)
 * or when its "next car" button is tapped, even with the app closed. Its
 * other buttons open the app (deep links).
 */
async function handle(props: WidgetTaskHandlerProps) {
  if (props.widgetAction === "WIDGET_DELETED") return;
  const click = props.widgetAction === "WIDGET_CLICK" ? props.clickAction : undefined;
  await applySavedLanguage();

  let snap = await loadSnapshot();
  if (click === "NEXT_CAR" && snap) {
    snap = nextCar(snap);
    await saveSnapshot(snap);
  }
  const pending = await loadPending();
  // The weather is asked again (at most every 30 min) when Android redraws the widget, not on a tap.
  const weather = click ? await loadWeather() : await refreshWeather();
  const style = await loadWidgetStyle();
  props.renderWidget(widgetViews({ snap: withPending(snap, pending), weather, style }, props.widgetInfo.height, props.widgetInfo.width));
}

// One action at a time: two quick taps on "next car" must not both start from the same car.
let queue: Promise<void> = Promise.resolve();

export function widgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  const run = queue.then(() => handle(props));
  queue = run.catch(() => {});
  return run;
}
