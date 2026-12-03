import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fuelName, useCheckinDraft, type FuelMode } from "@/components/Fuel";
import { Robot, RobotGuide } from "@/components/Robot";
import { Button, Card, Field, IconTile, Pill, Skeleton, Txt } from "@/components/ui";
import { t as tr, type TKey } from "@/i18n";
import { km, tnd, vehicleTitle } from "@/lib/format";
import { l100, liters, useCheckins, useFuelLog } from "@/lib/fuelLog";
import { setHomeWidget, setHomeWidgetCar, useHomeWidget } from "@/lib/homeWidget";
import { enableReminder, readReminder, reminderWhen } from "@/lib/reminders";
import { edge, gameFont, radius, space, useTheme } from "@/lib/theme";
import type { FuelLog, Vehicle } from "@/lib/types";
import { phoneWidgetsAvailable, pinPhoneWidget } from "@/widget/native";

const VERDICT_TONE = { economical: "primary", normal: "success", slightly_high: "warning", high: "danger", check_entries: "neutral" } as const;

/** A small game chip to pick an option (car, DT / liters...). */
function Chip({ label, active, onPress, color, a11y }: { label: string; active: boolean; onPress: () => void; color?: string; a11y?: string }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      accessibilityLabel={a11y ?? label}
      onPress={() => {
        void Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        minHeight: 40,
        paddingHorizontal: space.md,
        borderRadius: radius.pill,
        borderWidth: 2,
        borderBottomWidth: pressed ? 2 : edge.small + 1,
        marginTop: pressed ? edge.small - 1 : 0,
        backgroundColor: active ? t.primary : t.card,
        borderColor: active ? t.primaryEdge : t.border,
      })}
    >
      {color ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: color, borderWidth: 1.5, borderColor: active ? t.primaryText : t.border }} /> : null}
      <Text numberOfLines={1} style={{ fontFamily: gameFont.bold, fontSize: 14, lineHeight: 21, color: active ? t.primaryText : t.text, maxWidth: 160 }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Body of the widget for one car: the quick form, or "done this week", or the result just saved. */
function WidgetBody({ vehicleId }: { vehicleId: string }) {
  const t = useTheme();
  const { data: log, error, refetch, isFetching } = useFuelLog(vehicleId);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState<{ log: FuelLog; first: boolean; reminder: string | null } | null>(null);
  const d = useCheckinDraft(vehicleId, log, (fresh, first) => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setEditing(false);
    setSaved({ log: fresh, first, reminder: null });
    // The first check-in switches the weekly reminder on (the phone asks).
    if (!readReminder().asked) {
      void enableReminder().then((r) =>
        setSaved((s) => s && { ...s, reminder: r === "on" ? tr("fuel.reminder.on", { when: reminderWhen(readReminder()) }) : r === "denied" ? tr("fuel.reminder.denied") : null }),
      );
    }
  });

  if (!log && error) {
    // Bad connection: say so, with a way to try again (never an endless placeholder).
    return (
      <View style={{ gap: space.sm }}>
        <Txt variant="caption" tone="muted">
          {error.message}
        </Txt>
        <Button label={tr("common.retry")} size="md" variant="ghost" icon="refresh" loading={isFetching} onPress={() => void refetch()} />
      </View>
    );
  }
  if (!log) return <Skeleton height={120} style={{ borderRadius: radius.lg }} />;

  if (saved) {
    const v = saved.log.verdict;
    return (
      <View style={{ gap: space.md }}>
        <RobotGuide mood="celebrate" title={tr("fuel.checkin.savedTitle")} compact>
          {saved.first || !v ? tr("fuel.checkin.savedFirst") : tr(`fuel.robi.${v}` as TKey)}
        </RobotGuide>
        {saved.log.consumption.avgL100 !== null && v ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, flexWrap: "wrap" }}>
            <Txt style={{ fontFamily: gameFont.extrabold, fontSize: 22, lineHeight: 30 }}>{l100(saved.log.consumption.avgL100)}</Txt>
            <Pill label={tr(`fuel.verdict.${v}` as TKey)} tone={VERDICT_TONE[v]} />
          </View>
        ) : null}
        {saved.reminder ? (
          <Txt variant="caption" tone="muted">
            {saved.reminder}
          </Txt>
        ) : null}
        <Button label={tr("fuel.home.ok")} size="md" variant="secondary" onPress={() => setSaved(null)} />
      </View>
    );
  }

  const done = !log.due && log.entries.length > 0 && !editing;
  if (done) {
    const c = log.consumption;
    return (
      <View style={{ gap: space.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
          <IconTile icon="checkmark-done" tone="success" size={42} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt variant="bodyStrong">{tr("fuel.home.done")}</Txt>
            <Txt variant="caption" tone="muted">
              {km(log.entries[0]!.odometerKm)}
            </Txt>
          </View>
          {c.avgL100 !== null && log.verdict ? <Pill label={l100(c.avgL100)} tone={VERDICT_TONE[log.verdict]} icon="speedometer" /> : null}
        </View>
        <Button label={tr("fuel.home.addFill")} icon="add-circle-outline" size="md" variant="ghost" onPress={() => setEditing(true)} />
      </View>
    );
  }

  const fuel = fuelName(log.fuel) || tr("fuel.home.fuelDefault");
  const modes: { value: FuelMode; label: string }[] = [
    { value: "dt", label: tr("fuel.home.modeDt") },
    { value: "l", label: tr("fuel.home.modeL") },
    { value: "none", label: tr("fuel.checkin.none") },
  ];
  const hint = [
    d.floor > 0 ? tr("fuel.checkin.kmHelper", { km: km(d.floor) }) : null,
    !log.electric && d.mode === "dt" && log.priceTnd ? tr("fuel.checkin.price", { price: tnd(log.priceTnd) }) : null,
    d.litersPreview !== null ? tr("fuel.checkin.equals", { liters: liters(d.litersPreview) }) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <View style={{ gap: space.md }}>
      <View style={{ flexDirection: "row", gap: space.md, alignItems: "flex-start" }}>
        <View style={{ flex: 1 }}>
          <Field
            label={tr("fuel.home.km")}
            icon="speedometer-outline"
            keyboardType="number-pad"
            value={d.kmText}
            onChangeText={d.setKmText}
            placeholder={d.floor > 0 ? String(d.floor) : "125400"}
            maxLength={9}
            error={d.error?.field === "km" ? d.error.text : null}
          />
        </View>
        {!log.electric && d.mode !== "none" ? (
          <View style={{ flex: 1 }}>
            <Field
              label={d.mode === "dt" ? tr("fuel.home.fuelDt", { fuel }) : tr("fuel.home.fuelL", { fuel })}
              icon={d.mode === "dt" ? "cash-outline" : "water-outline"}
              keyboardType="decimal-pad"
              value={d.amount}
              onChangeText={d.setAmount}
              placeholder={d.mode === "dt" ? "50" : "20"}
              maxLength={7}
              error={d.error?.field === "fuel" || d.error?.field === "price" ? d.error.text : null}
            />
          </View>
        ) : null}
      </View>
      {!log.electric ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }} accessibilityRole="radiogroup">
          {modes.map((m) => (
            <Chip key={m.value} label={m.label} active={d.mode === m.value} onPress={() => d.setMode(m.value)} />
          ))}
        </View>
      ) : null}
      {d.error?.field === "form" ? (
        <Txt variant="caption" tone="danger">
          {d.error.text}
        </Txt>
      ) : hint ? (
        <Txt variant="caption" tone="muted">
          {hint}
        </Txt>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <View style={{ flex: 1 }}>
          <Button label={tr("fuel.checkin.save")} icon="checkmark-circle" onPress={d.submit} loading={d.saving} />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr("fuel.home.more")}
          hitSlop={8}
          onPress={() => router.push({ pathname: "/checkin", params: { vehicleId } } as never)}
          style={{ paddingVertical: space.sm }}
        >
          <Ionicons name="options-outline" size={24} color={t.primary} />
        </Pressable>
      </View>
    </View>
  );
}

/**
 * "Point de la semaine" widget, at the top of the home screen: pick the
 * car, type the mileage and the fuel, saved; then "done this week" with the
 * consumption until next week.
 */
export function CheckinWidget({ cars }: { cars: Vehicle[] }) {
  const t = useTheme();
  const w = useHomeWidget();
  const checkins = useCheckins();
  const due = (checkins.data?.items ?? []).filter((i) => i.due).map((i) => i.vehicleId);
  const [picked, setPicked] = useState<string | null>(null);
  const saved = w.carId && cars.some((c) => c.id === w.carId) ? w.carId : null;
  // A car deleted since it was picked is forgotten.
  const pickedOk = picked && cars.some((c) => c.id === picked) ? picked : null;
  const carId = pickedOk ?? saved ?? due.find((id) => cars.some((c) => c.id === id)) ?? cars[0]?.id;
  if (!carId) return null;
  const isDue = due.includes(carId);

  return (
    <Card tone="primary" style={{ gap: space.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <IconTile icon="speedometer" tone="card" size={44} />
        <View style={{ flex: 1 }}>
          <Txt variant="heading">{tr("fuel.home.title")}</Txt>
          <Txt variant="caption" tone={isDue ? "warning" : "success"} style={{ fontFamily: gameFont.semibold }}>
            {isDue ? tr("fuel.home.todo") : tr("fuel.home.done")}
          </Txt>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr("fuel.home.remove")}
          hitSlop={10}
          onPress={() =>
            Alert.alert(tr("fuel.home.removeTitle"), tr("fuel.home.removeText"), [
              { text: tr("common.cancel"), style: "cancel" },
              { text: tr("fuel.home.remove"), style: "destructive", onPress: () => setHomeWidget("removed") },
            ])
          }
        >
          <Ionicons name="close" size={22} color={t.muted} />
        </Pressable>
      </View>

      {cars.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingVertical: 2 }} accessibilityRole="radiogroup">
          {cars.map((c) => (
            <Chip
              key={c.id}
              label={vehicleTitle(c)}
              color={c.color}
              active={c.id === carId}
              a11y={tr("fuel.home.a11yCar", { name: vehicleTitle(c) })}
              onPress={() => {
                setPicked(c.id);
                setHomeWidgetCar(c.id);
              }}
            />
          ))}
        </ScrollView>
      ) : null}

      <WidgetBody key={carId} vehicleId={carId} />
    </Card>
  );
}

/** Mock-up of the widget inside Robi's offer: what the owner will get. */
function WidgetPreview() {
  const t = useTheme();
  const box = (icon: "speedometer-outline" | "cash-outline", text: string) => (
    <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: space.sm, borderRadius: radius.md, borderWidth: 2, borderBottomWidth: 3, borderColor: t.inputBorder, backgroundColor: t.card }}>
      <Ionicons name={icon} size={16} color={t.muted} />
      <Txt variant="caption">{text}</Txt>
    </View>
  );
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ gap: space.sm, padding: space.md, borderRadius: radius.lg, borderWidth: 2, borderBottomWidth: 4, borderColor: t.primarySoftEdge, backgroundColor: t.primarySoft }}>
      <View style={{ flexDirection: "row", gap: space.sm }}>
        <View style={{ paddingHorizontal: space.md, minHeight: 30, justifyContent: "center", borderRadius: radius.pill, backgroundColor: t.primary }}>
          <Txt style={{ color: t.primaryText, fontFamily: gameFont.bold, fontSize: 13, lineHeight: 19 }}>{tr("fuel.home.previewCar")}</Txt>
        </View>
        <View style={{ paddingHorizontal: space.md, minHeight: 30, justifyContent: "center", borderRadius: radius.pill, borderWidth: 2, borderColor: t.border, backgroundColor: t.card }}>
          <Txt style={{ fontFamily: gameFont.bold, fontSize: 13, lineHeight: 19 }}>{tr("fuel.home.previewCar2")}</Txt>
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: space.sm }}>
        {box("speedometer-outline", "125 400 km")}
        {box("cash-outline", tr("unit.tnd", { n: "50" }))}
      </View>
      <View style={{ height: 34, borderRadius: radius.md, backgroundColor: t.primary, borderBottomWidth: 3, borderBottomColor: t.primaryEdge, alignItems: "center", justifyContent: "center" }}>
        <Txt style={{ color: t.primaryText, fontFamily: gameFont.bold, fontSize: 14, lineHeight: 20 }}>{tr("fuel.checkin.save")}</Txt>
      </View>
    </View>
  );
}

/** Robi, when the app opens: "J'ajoute le widget du point de la semaine ?" */
export function WidgetOffer({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const later = () => {
    setHomeWidget("later");
    onClose();
  };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={later} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: t.overlay }}>
        <View
          style={{
            backgroundColor: t.card,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            borderWidth: 2,
            borderBottomWidth: 0,
            borderColor: t.border,
            padding: space.lg,
            paddingBottom: Math.max(insets.bottom, space.lg),
            gap: space.lg,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
            <Robot size={72} mood="wave" />
            <View style={{ flex: 1, gap: 4 }}>
              <Txt variant="title" accessibilityRole="header">
                {tr("fuel.home.offerTitle")}
              </Txt>
            </View>
          </View>
          <Txt tone="muted">{phoneWidgetsAvailable ? `${tr("fuel.home.offerText")} ${tr("fuel.phone.pinHint")}` : tr("fuel.home.offerText")}</Txt>
          <WidgetPreview />
          <Button
            label={tr("fuel.home.add")}
            icon="add-circle"
            onPress={() => {
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
              setHomeWidget("added");
              onClose();
              // Installed app: Android shows its own dialog to place the widget on the home screen.
              if (phoneWidgetsAvailable) void pinPhoneWidget();
            }}
          />
          <Button label={tr("fuel.home.later")} variant="ghost" onPress={later} />
        </View>
      </View>
    </Modal>
  );
}
