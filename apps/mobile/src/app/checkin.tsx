import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { BackHandler, View } from "react-native";
import { useLanguage } from "@/components/LanguageProvider";
import { CheckinForm, ConsumptionCard } from "@/components/Fuel";
import { RequireAuth } from "@/components/RequireAuth";
import { RobotGuide } from "@/components/Robot";
import { Button, Card, Screen, ScrollTabs, Skeleton, Txt } from "@/components/ui";
import { t as tr, type TKey } from "@/i18n";
import { vehicleTitle } from "@/lib/format";
import { useCheckins } from "@/lib/fuelLog";
import { enableReminder, readReminder, reminderWhen, useReminder, type ReminderResult } from "@/lib/reminders";
import { radius, space } from "@/lib/theme";
import type { FuelLog } from "@/lib/types";
import { useVehicles } from "@/lib/vehicles";
import { usePhoneWidgetSync } from "@/widget/native";

const reminderText = (r: ReminderResult) =>
  r === "on" ? tr("fuel.reminder.on", { when: reminderWhen(readReminder()) }) : r === "denied" ? tr("fuel.reminder.denied") : tr("fuel.reminder.unavailable");

/** After a check-in: the weekly reminder, on (when) or offered. */
function ReminderOffer({ message }: { message: string | null }) {
  const reminder = useReminder();
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? message;
  if (reminder.enabled) {
    return (
      <Txt variant="caption" tone="muted" style={{ textAlign: "center" }}>
        {shown ?? tr("fuel.reminder.on", { when: reminderWhen(reminder) })}
      </Txt>
    );
  }
  return (
    <Card tone="gold" style={{ gap: space.sm }}>
      <Txt variant="heading">{tr("fuel.reminder.askTitle")}</Txt>
      <Txt variant="caption" tone="muted">
        {shown ?? tr("fuel.reminder.askText")}
      </Txt>
      <Button
        label={tr("fuel.reminder.enable")}
        icon="notifications"
        variant="secondary"
        size="md"
        loading={busy}
        onPress={() => {
          setBusy(true);
          void enableReminder()
            .then((r) => setText(reminderText(r)))
            .finally(() => setBusy(false));
        }}
      />
    </Card>
  );
}

function CheckinFlow() {
  // From a box of the home-screen widget: the keyboard opens on that box, and "Terminer" goes back to the home screen.
  const { vehicleId: param, focus: focusParam, from } = useLocalSearchParams<{ vehicleId?: string; focus?: string; from?: string }>();
  const focus = focusParam === "km" || focusParam === "fuel" ? focusParam : undefined;
  const fromWidget = from === "widget";
  const cars = useVehicles();
  const checkins = useCheckins();
  const { lang } = useLanguage();
  // The widget shows the check-in just saved, even when the owner goes straight back to the home screen.
  usePhoneWidgetSync(cars.data, checkins.data?.items, lang);
  const [selected, setSelected] = useState<string | undefined>(param);
  const [saved, setSaved] = useState<{ vehicleId: string; log: FuelLog; first: boolean } | null>(null);
  const [reminderMsg, setReminderMsg] = useState<string | null>(null);

  const list = cars.data ?? [];
  const due = (checkins.data?.items ?? []).filter((i) => i.due).map((i) => i.vehicleId);
  const current = selected ?? due[0] ?? list[0]?.id;
  const next = due.find((id) => id !== saved?.vehicleId && list.some((c) => c.id === id));

  async function onSaved(vehicleId: string, log: FuelLog, first: boolean) {
    setSaved({ vehicleId, log, first });
    // The first time: the weekly reminder is switched on (the phone asks the owner).
    if (!readReminder().asked) setReminderMsg(reminderText(await enableReminder()));
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: tr("fuel.checkin.title") }} />
      {cars.isLoading ? (
        <Skeleton height={300} style={{ borderRadius: radius.xl }} />
      ) : list.length === 0 ? (
        <RobotGuide mood="wave" title={tr("screens.garage.emptyTitle")}>
          {tr("screens.garage.emptyText")}
        </RobotGuide>
      ) : saved ? (
        <View style={{ gap: space.lg }}>
          <RobotGuide mood="celebrate" title={tr("fuel.checkin.savedTitle")}>
            {saved.first || !saved.log.verdict ? tr("fuel.checkin.savedFirst") : tr(`fuel.robi.${saved.log.verdict}` as TKey)}
          </RobotGuide>
          {!saved.first ? <ConsumptionCard log={saved.log} compact /> : null}
          <ReminderOffer message={reminderMsg} />
          {next ? (
            <Button
              label={tr("fuel.checkin.next")}
              icon="car-sport"
              onPress={() => {
                setSelected(next);
                setSaved(null);
              }}
            />
          ) : null}
          <Button
            label={tr("fuel.checkin.finish")}
            variant={next ? "ghost" : "primary"}
            icon="checkmark-done"
            onPress={() => (fromWidget ? BackHandler.exitApp() : router.canGoBack() ? router.back() : router.replace("/garage"))}
          />
        </View>
      ) : (
        <View style={{ gap: space.lg }}>
          <RobotGuide mood="wave" compact>
            {tr("fuel.checkin.robi")}
          </RobotGuide>
          {list.length > 1 ? (
            <ScrollTabs<string>
              value={current!}
              onChange={setSelected}
              options={list.map((c) => ({ value: c.id, label: vehicleTitle(c), icon: due.includes(c.id) ? "alert-circle" : "checkmark-circle" }))}
            />
          ) : null}
          {current ? (
            <CheckinForm
              key={current}
              vehicleId={current}
              focus={current === param ? focus : undefined}
              onSaved={(log, first) => void onSaved(current, log, first)}
            />
          ) : null}
        </View>
      )}
    </Screen>
  );
}

export default function CheckinScreen() {
  return (
    <RequireAuth>
      <CheckinFlow />
    </RequireAuth>
  );
}
