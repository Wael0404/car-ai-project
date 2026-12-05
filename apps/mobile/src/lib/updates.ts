import * as Updates from "expo-updates";
import { useEffect, useRef } from "react";
import { AppState } from "react-native";

/** Restarting this soon after the app opens loses nothing: the owner has not started anything yet. */
const FRESH_MS = 15_000;
/** Back after this long away: what was on screen is no longer in progress. */
const AWAY_MS = 5 * 60_000;

/**
 * Changes sent as an update (eas update) show the first time the app is
 * opened, not only the time after: the phone downloads the update when the
 * app starts, and the app restarts on it at once if it arrives in the first
 * seconds. Later (slow network), it waits for a moment that loses nothing:
 * the next start, or coming back to the app after a while away.
 */
export function useAppUpdates() {
  const { isUpdatePending } = Updates.useUpdates();
  const freshUntil = useRef(0);
  const pending = useRef(false);
  useEffect(() => {
    freshUntil.current = Date.now() + FRESH_MS;
  }, []);

  // Downloaded by the check the phone makes when the app starts (or the one below).
  useEffect(() => {
    pending.current = isUpdatePending;
    if (!Updates.isEnabled || !isUpdatePending) return;
    if (Date.now() < freshUntil.current) Updates.reloadAsync().catch(() => {});
  }, [isUpdatePending]);

  // Back after a while away: restart on an update already there, or look for one.
  useEffect(() => {
    if (!Updates.isEnabled) return;
    let leftAt = 0;
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "background") leftAt = Date.now();
      if (s !== "active" || !leftAt || Date.now() - leftAt < AWAY_MS) return;
      leftAt = 0;
      freshUntil.current = Date.now() + FRESH_MS;
      void (async () => {
        try {
          if (pending.current) await Updates.reloadAsync();
          else if ((await Updates.checkForUpdateAsync()).isAvailable) await Updates.fetchUpdateAsync();
        } catch {
          // No network: the next start looks again.
        }
      })();
    });
    return () => sub.remove();
  }, []);
}
