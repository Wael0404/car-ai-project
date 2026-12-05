import { requireOptionalNativeModule } from "expo";
import { useEffect, useRef } from "react";
import { AppState } from "react-native";

/** Restarting this soon after the app opens loses nothing: the owner has not started anything yet. */
const FRESH_MS = 15_000;
/** Back after this long away: what was on screen is no longer in progress. */
const AWAY_MS = 5 * 60_000;

type UpdatesLib = typeof import("expo-updates");
// Only in apps built with expo-updates (not the older development app):
// loading it elsewhere throws.
const Updates: UpdatesLib | null =
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  requireOptionalNativeModule("ExpoUpdates") ? (require("expo-updates") as UpdatesLib) : null;

/**
 * Changes sent as an update (eas update) show the first time the app is
 * opened, not only the time after: the phone downloads the update when the
 * app starts, and the app restarts on it at once if it arrives in the first
 * seconds. Later (slow network), it waits for a moment that loses nothing:
 * the next start, or coming back to the app after a while away.
 */
export const useAppUpdates: () => void = Updates ? makeUpdatesHook(Updates) : () => {};

function makeUpdatesHook(U: UpdatesLib) {
  return function useAppUpdatesHook() {
    const { isUpdatePending } = U.useUpdates();
    const freshUntil = useRef(0);
    const pending = useRef(false);
    useEffect(() => {
      freshUntil.current = Date.now() + FRESH_MS;
    }, []);

    // Downloaded by the check the phone makes when the app starts (or the one below).
    useEffect(() => {
      pending.current = isUpdatePending;
      if (!U.isEnabled || !isUpdatePending) return;
      if (Date.now() < freshUntil.current) U.reloadAsync().catch(() => {});
    }, [isUpdatePending]);

    // Back after a while away: restart on an update already there, or look for one.
    useEffect(() => {
      if (!U.isEnabled) return;
      let leftAt = 0;
      const sub = AppState.addEventListener("change", (s) => {
        if (s === "background") leftAt = Date.now();
        if (s !== "active" || !leftAt || Date.now() - leftAt < AWAY_MS) return;
        leftAt = 0;
        freshUntil.current = Date.now() + FRESH_MS;
        void (async () => {
          try {
            if (pending.current) await U.reloadAsync();
            else if ((await U.checkForUpdateAsync()).isAvailable) await U.fetchUpdateAsync();
          } catch {
            // No network: the next start looks again.
          }
        })();
      });
      return () => sub.remove();
    }, []);
  };
}
