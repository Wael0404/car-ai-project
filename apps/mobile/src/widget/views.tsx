import { CarHomeWidget } from "./CarHomeWidget";
import { withPending } from "./pending";
import { loadPending, loadSnapshot, type WidgetSnapshot } from "./snapshot";
import { loadWidgetStyle, WIDGET_LOOKS, type WidgetStyleId } from "./styles";
import { loadWeather, type Weather } from "./weather";

/** What the phone widget shows: the cars (with check-ins waiting on the phone), the weather, the chosen look. */
export interface WidgetState {
  snap: WidgetSnapshot | null;
  weather?: Weather | null;
  style?: WidgetStyleId;
}

export async function loadWidgetState(): Promise<WidgetState> {
  const [snap, pending, weather, style] = await Promise.all([loadSnapshot(), loadPending(), loadWeather(), loadWidgetStyle()]);
  return { snap: withPending(snap, pending), weather, style };
}

/** "Ma voiture" in the look the owner chose (the same whether the phone is in light or dark mode). */
export function widgetViews(s: WidgetState, height: number, width: number) {
  const look = WIDGET_LOOKS[s.style ?? "light"];
  const car = <CarHomeWidget snap={s.snap} weather={s.weather ?? null} look={look} height={height} width={width} now={Date.now()} />;
  return { light: car, dark: car };
}
