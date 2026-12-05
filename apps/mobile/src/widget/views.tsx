import { CheckinHomeWidget } from "./CheckinHomeWidget";
import { CarHomeWidget } from "./CarHomeWidget";
import { entryAlive, withPending, type WidgetEntry } from "./entry";
import { CAR_WIDGET_NAME, loadEntry, loadPending, loadSnapshot, type WidgetSnapshot } from "./snapshot";

/** What the phone widget shows: the cars (with check-ins waiting on the phone) and the typing in progress. */
export interface WidgetState {
  snap: WidgetSnapshot | null;
  entry: WidgetEntry | null;
}

export async function loadWidgetState(): Promise<WidgetState> {
  const [snap, pending, entry] = await Promise.all([loadSnapshot(), loadPending(), loadEntry()]);
  return { snap: withPending(snap, pending), entry: entryAlive(entry) ? entry : null };
}

/** A widget (the check-in, or the car) in the phone's light and dark themes. */
export function widgetViews(s: WidgetState, height: number, width: number, widgetName?: string) {
  if (widgetName === CAR_WIDGET_NAME) {
    return {
      light: <CarHomeWidget snap={s.snap} theme="light" height={height} width={width} />,
      dark: <CarHomeWidget snap={s.snap} theme="dark" height={height} width={width} />,
    };
  }
  return {
    light: <CheckinHomeWidget snap={s.snap} entry={s.entry} theme="light" height={height} width={width} />,
    dark: <CheckinHomeWidget snap={s.snap} entry={s.entry} theme="dark" height={height} width={width} />,
  };
}
