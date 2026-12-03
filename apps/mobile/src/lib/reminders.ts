import * as SecureStore from "expo-secure-store";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { LogBox, Platform } from "react-native";
import { t, type TKey } from "@/i18n";

/**
 * The weekly reminder: a local notification ("Point de la semaine") that
 * opens the check-in (mileage + fuel). Local notifications work in Expo Go
 * and in the installed app; nothing goes through a server.
 *
 * The notifications module is loaded only once the owner uses the reminder.
 */

// Expo Go warns about remote push notifications, which the app does not use.
LogBox.ignoreLogs(["`expo-notifications` functionality is not fully supported in Expo Go", "[expo-notifications] Push notifications (remote notifications)"]);

export interface ReminderPrefs {
  enabled: boolean;
  /** 1 = Sunday ... 7 = Saturday (the notifications module's numbering). */
  weekday: number;
  hour: number;
  /** The owner already answered (on or off): never asked again by itself. */
  asked: boolean;
}

const KEY = "carai.reminder.v1";
const DEFAULT: ReminderPrefs = { enabled: false, weekday: 1, hour: 10, asked: false };
const NOTIFICATION_ID = "weekly-checkin";
const CHANNEL = "weekly-checkin";
export const CHECKIN_KIND = "weekly-checkin";

const listeners = new Set<() => void>();

export function readReminder(): ReminderPrefs {
  try {
    const raw = SecureStore.getItem(KEY);
    if (raw) return { ...DEFAULT, ...(JSON.parse(raw) as Partial<ReminderPrefs>) };
  } catch {
    // Unreadable: defaults.
  }
  return DEFAULT;
}

function saveReminder(p: ReminderPrefs) {
  try {
    SecureStore.setItem(KEY, JSON.stringify(p));
  } catch {
    // Not saved: asked again next time, no harm.
  }
  listeners.forEach((l) => l());
}

/** The saved choice, kept up to date on screen. */
export function useReminder(): ReminderPrefs {
  const [prefs, setPrefs] = useState(readReminder);
  useEffect(() => {
    const update = () => setPrefs(readReminder());
    listeners.add(update);
    return () => {
      listeners.delete(update);
    };
  }, []);
  return prefs;
}

type Notif = typeof import("expo-notifications");
let loading: Promise<Notif> | null = null;

function loadNotifications(): Promise<Notif> {
  loading ??= import("expo-notifications")
    .then((n) => {
      // Shown even when the app is open.
      n.setNotificationHandler({
        handleNotification: async () => ({ shouldPlaySound: false, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
      });
      return n;
    })
    .catch((err: unknown) => {
      loading = null;
      throw err;
    });
  return loading;
}

async function ensureChannel(n: Notif) {
  // Android 8+: notifications need a channel; Android 13 asks permission only once one exists.
  if (Platform.OS === "android") {
    await n.setNotificationChannelAsync(CHANNEL, { name: t("fuel.reminder.channel"), importance: n.AndroidImportance.DEFAULT });
  }
}

/** (Re)schedules the weekly notification, in the current language. */
async function schedule(n: Notif, p: ReminderPrefs) {
  await n.cancelScheduledNotificationAsync(NOTIFICATION_ID);
  await ensureChannel(n);
  await n.scheduleNotificationAsync({
    identifier: NOTIFICATION_ID,
    content: { title: t("fuel.reminder.title"), body: t("fuel.reminder.body"), data: { kind: CHECKIN_KIND } },
    trigger: { type: n.SchedulableTriggerInputTypes.WEEKLY, weekday: p.weekday, hour: p.hour, minute: 0, channelId: CHANNEL },
  });
}

export type ReminderResult = "on" | "denied" | "unavailable";

/** Turns the reminder on (asks the phone's permission if needed), optionally on another day or hour. */
export async function enableReminder(change: Partial<Pick<ReminderPrefs, "weekday" | "hour">> = {}): Promise<ReminderResult> {
  const prefs = { ...readReminder(), ...change, asked: true };
  try {
    const n = await loadNotifications();
    await ensureChannel(n);
    let perm = await n.getPermissionsAsync();
    if (!perm.granted && perm.canAskAgain) perm = await n.requestPermissionsAsync();
    if (!perm.granted) {
      saveReminder({ ...prefs, enabled: false });
      return "denied";
    }
    await schedule(n, prefs);
    saveReminder({ ...prefs, enabled: true });
    return "on";
  } catch {
    saveReminder({ ...prefs, enabled: false });
    return "unavailable";
  }
}

export async function disableReminder(): Promise<void> {
  saveReminder({ ...readReminder(), enabled: false, asked: true });
  try {
    const n = await loadNotifications();
    await n.cancelScheduledNotificationAsync(NOTIFICATION_ID);
  } catch {
    // Nothing scheduled.
  }
}

/** "dimanche à 10 h" / "الأحد على الساعة 10". */
export const reminderWhen = (p: ReminderPrefs) => t("fuel.reminder.when", { day: t(`fuel.day.${p.weekday}` as TKey), hour: p.hour });

/**
 * In the root layout: refreshes the scheduled text (language may have
 * changed) and opens the check-in when the owner taps the notification.
 * Does nothing until the reminder was used once.
 */
export function useReminderLinks() {
  useEffect(() => {
    const prefs = readReminder();
    if (!prefs.asked) return;
    let sub: { remove: () => void } | undefined;
    let cancelled = false;
    const open = (data: unknown) => {
      if ((data as { kind?: string } | undefined)?.kind !== CHECKIN_KIND) return;
      // Leaves time for the first screen to mount after a cold start.
      setTimeout(() => router.push("/checkin" as never), 600);
    };
    loadNotifications()
      .then(async (n) => {
        if (cancelled) return;
        sub = n.addNotificationResponseReceivedListener((r) => open(r.notification.request.content.data));
        if (prefs.enabled && (await n.getPermissionsAsync()).granted) await schedule(n, prefs);
        const last = await n.getLastNotificationResponseAsync();
        if (last && !cancelled) {
          await n.clearLastNotificationResponseAsync();
          open(last.notification.request.content.data);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, []);
}
