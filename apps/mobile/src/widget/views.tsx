import { CheckinHomeWidget } from "./CheckinHomeWidget";
import { entryAlive, withPending, type WidgetEntry } from "./entry";
import { loadEntry, loadPending, loadSnapshot, type WidgetSnapshot } from "./snapshot";

/** What the phone widget shows: the cars (with check-ins waiting on the phone) and the typing in progress. */
export interface WidgetState {
  snap: WidgetSnapshot | null;
  entry: WidgetEntry | null;
}

export async function loadWidgetState(): Promise<WidgetState> {
  const [snap, pending, entry] = await Promise.all([loadSnapshot(), loadPending(), loadEntry()]);
  return { snap: withPending(snap, pending), entry: entryAlive(entry) ? entry : null };
}

/** The widget in the phone's light and dark themes. */
export function widgetViews(s: WidgetState, height: number, width: number) {
  return {
    light: <CheckinHomeWidget snap={s.snap} entry={s.entry} theme="light" height={height} width={width} />,
    dark: <CheckinHomeWidget snap={s.snap} entry={s.entry} theme="dark" height={height} width={width} />,
  };
}
