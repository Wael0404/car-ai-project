import { CarHomeWidget } from "./CarHomeWidget";
import { CheckinHomeWidget } from "./CheckinHomeWidget";
import { entryAlive, withPending, type WidgetEntry } from "./entry";
import { CAR_WIDGET_NAME, loadEntry, loadPending, loadSnapshot, type WidgetSnapshot } from "./snapshot";
import { loadWeather, type Weather } from "./weather";

/** What the phone widgets show: the cars (with check-ins waiting on the phone), the typing in progress, the weather. */
export interface WidgetState {
  snap: WidgetSnapshot | null;
  entry: WidgetEntry | null;
  weather?: Weather | null;
}

export async function loadWidgetState(): Promise<WidgetState> {
  const [snap, pending, entry, weather] = await Promise.all([loadSnapshot(), loadPending(), loadEntry(), loadWeather()]);
  return { snap: withPending(snap, pending), entry: entryAlive(entry) ? entry : null, weather };
}

/** A widget (the check-in, or "Ma voiture") in the phone's light and dark themes. */
export function widgetViews(s: WidgetState, height: number, width: number, widgetName?: string) {
  if (widgetName === CAR_WIDGET_NAME) {
    // Always bright (see CarHomeWidget).
    const car = <CarHomeWidget snap={s.snap} entry={s.entry} weather={s.weather ?? null} height={height} width={width} now={Date.now()} />;
    return { light: car, dark: car };
  }
  return {
    light: <CheckinHomeWidget snap={s.snap} entry={s.entry} theme="light" height={height} width={width} />,
    dark: <CheckinHomeWidget snap={s.snap} entry={s.entry} theme="dark" height={height} width={width} />,
  };
}
