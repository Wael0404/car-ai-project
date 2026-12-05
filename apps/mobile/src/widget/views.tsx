import { CarHomeWidget } from "./CarHomeWidget";
import { withPending } from "./pending";
import { loadPending, loadSnapshot, type WidgetSnapshot } from "./snapshot";
import { loadWeather, type Weather } from "./weather";

/** What the phone widget shows: the cars (with check-ins waiting on the phone) and the weather. */
export interface WidgetState {
  snap: WidgetSnapshot | null;
  weather?: Weather | null;
}

export async function loadWidgetState(): Promise<WidgetState> {
  const [snap, pending, weather] = await Promise.all([loadSnapshot(), loadPending(), loadWeather()]);
  return { snap: withPending(snap, pending), weather };
}

/** "Ma voiture", always bright (see CarHomeWidget), in the phone's light and dark themes. */
export function widgetViews(s: WidgetState, height: number, width: number) {
  const car = <CarHomeWidget snap={s.snap} weather={s.weather ?? null} height={height} width={width} now={Date.now()} />;
  return { light: car, dark: car };
}
