import * as SecureStore from "expo-secure-store";
import type { WidgetTaskHandlerProps } from "react-native-android-widget";
import { setCurrentLang } from "@/i18n";
import { CheckinHomeWidget } from "./CheckinHomeWidget";
import { loadSnapshot, nextCar, saveSnapshot } from "./snapshot";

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
 * or when its "next car" button is tapped, even with the app closed.
 */
export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  if (props.widgetAction === "WIDGET_DELETED") return;
  await applySavedLanguage();
  let snap = await loadSnapshot();
  if (props.widgetAction === "WIDGET_CLICK" && props.clickAction === "NEXT_CAR" && snap) {
    snap = nextCar(snap);
    await saveSnapshot(snap);
  }
  props.renderWidget({ light: <CheckinHomeWidget snap={snap} theme="light" />, dark: <CheckinHomeWidget snap={snap} theme="dark" /> });
}
