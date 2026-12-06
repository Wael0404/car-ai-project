import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { RequireAuth } from "@/components/RequireAuth";
import { RobotGuide } from "@/components/Robot";
import { Button, Card, Screen, SectionTitle, Txt, type IconName, IconTile, Segmented } from "@/components/ui";
import { useLanguage } from "@/components/LanguageProvider";
import { t as tr, type Lang, type TKey } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { setHomeWidget, useHomeWidget } from "@/lib/homeWidget";
import { phoneWidgetsAvailable, pinPhoneWidget } from "@/widget/native";
import { useIsAdmin } from "@/lib/partners";
import { router, type Href } from "expo-router";
import { disableReminder, enableReminder, reminderWhen, useReminder } from "@/lib/reminders";
import { space, useTheme, useThemePreference, type ThemePreference } from "@/lib/theme";

// Text keys, translated while rendering.
const OPTIONS: { value: ThemePreference; label: TKey; hint: TKey; icon: IconName }[] = [
  { value: "light", label: "screens.settings.theme.light", hint: "screens.settings.theme.lightHint", icon: "sunny-outline" },
  { value: "dark", label: "screens.settings.theme.dark", hint: "screens.settings.theme.darkHint", icon: "moon-outline" },
  { value: "system", label: "screens.settings.theme.system", hint: "screens.settings.theme.systemHint", icon: "phone-portrait-outline" },
];

// The looks of the phone widget: needs the widget library, only in the installed app (not in Expo Go).
const WidgetStylePicker = phoneWidgetsAvailable
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require("@/widget/StylePicker") as typeof import("@/widget/StylePicker")).WidgetStylePicker
  : null;

/** The "Point de la semaine" widget at the top of the home screen. */
function HomeWidgetChoice() {
  const w = useHomeWidget();
  const [pinNote, setPinNote] = useState<string | null>(null);
  const added = w.state === "added";
  return (
    <>
      <SectionTitle>{tr("fuel.home.settings")}</SectionTitle>
      <Card style={{ gap: space.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
          <IconTile icon="speedometer" tone={added ? "primary" : "neutral"} size={42} />
          <View style={{ flex: 1 }}>
            <Txt variant="bodyStrong">{tr("fuel.home.title")}</Txt>
            <Txt variant="caption" tone="muted">
              {added ? tr("fuel.home.settingsOn") : tr("fuel.home.settingsOff")}
            </Txt>
          </View>
        </View>
        <Button
          label={added ? tr("fuel.home.remove") : tr("fuel.home.add")}
          icon={added ? "remove-circle-outline" : "add-circle"}
          variant={added ? "ghost" : "secondary"}
          size="md"
          onPress={() => setHomeWidget(added ? "removed" : "added")}
        />
        {phoneWidgetsAvailable ? (
          <>
            {WidgetStylePicker ? <WidgetStylePicker /> : null}
            <Txt variant="caption" tone="muted">
              {tr("fuel.phone.pinHint")}
            </Txt>
            <Button
              label={tr("fuel.phone.pin")}
              icon="phone-portrait-outline"
              variant="secondary"
              size="md"
              onPress={() => void pinPhoneWidget().then((ok) => setPinNote(ok ? tr("fuel.phone.pinned") : tr("fuel.phone.pinFailed")))}
            />
            {pinNote ? (
              <Txt variant="caption" tone="muted">
                {pinNote}
              </Txt>
            ) : null}
          </>
        ) : null}
      </Card>
    </>
  );
}

/** A row that opens a screen: icon, title, hint, chevron. */
function LinkRow({ icon, title, hint, href }: { icon: IconName; title: string; hint: string; href: string }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${hint}`} onPress={() => router.push(href as Href)} style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
      <IconTile icon={icon} tone="primary" size={42} />
      <View style={{ flex: 1 }}>
        <Txt variant="bodyStrong">{title}</Txt>
        <Txt variant="caption" tone="muted">
          {hint}
        </Txt>
      </View>
      <Ionicons name="chevron-forward" size={20} color={t.muted} />
    </Pressable>
  );
}

/** Partner garages (everyone), and the app owner's pages (profitability, garages to approve). */
function PartnersAndAdmin() {
  const admin = useIsAdmin();
  return (
    <>
      <SectionTitle>{tr("partners.title")}</SectionTitle>
      <Card style={{ gap: space.lg }}>
        <LinkRow icon="ribbon" title={tr("partners.entryTitle")} hint={tr("partners.entryText")} href="/partners" />
        <LinkRow icon="storefront" title={tr("partners.join")} hint={tr("partners.joinText")} href="/partners/apply" />
      </Card>
      {admin ? (
        <>
          <SectionTitle>{tr("admin.section")}</SectionTitle>
          <Card style={{ gap: space.lg }}>
            <LinkRow icon="stats-chart" title={tr("admin.stats")} hint={tr("admin.statsHint")} href="/admin" />
            <LinkRow icon="shield-checkmark" title={tr("admin.partners")} hint={tr("admin.partnersHint")} href="/admin/partners" />
          </Card>
        </>
      ) : null}
    </>
  );
}

/** "Point de la semaine" reminder: on or off, which day, morning or evening. */
function ReminderChoice() {
  const t = useTheme();
  const r = useReminder();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const apply = (change?: { weekday?: number; hour?: number }) => {
    setBusy(true);
    setNote(null);
    void enableReminder(change)
      .then((res) => {
        if (res === "denied") setNote(tr("fuel.reminder.denied"));
        else if (res === "unavailable") setNote(tr("fuel.reminder.unavailable"));
      })
      .finally(() => setBusy(false));
  };
  return (
    <>
      <SectionTitle>{tr("fuel.reminder.settings")}</SectionTitle>
      <Card style={{ gap: space.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
          <IconTile icon={r.enabled ? "notifications" : "notifications-off-outline"} tone={r.enabled ? "gold" : "neutral"} size={42} />
          <View style={{ flex: 1 }}>
            <Txt variant="bodyStrong">{tr("fuel.reminder.settings")}</Txt>
            <Txt variant="caption" tone="muted">
              {r.enabled ? tr("fuel.reminder.settingsOn", { when: reminderWhen(r) }) : tr("fuel.reminder.settingsOff")}
            </Txt>
          </View>
        </View>
        {r.enabled ? (
          <>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
              {[2, 3, 4, 5, 6, 7, 1].map((d) => {
                const active = r.weekday === d;
                return (
                  <Pressable
                    key={d}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={tr(`fuel.day.${d}` as TKey)}
                    disabled={busy}
                    onPress={() => !active && apply({ weekday: d })}
                    style={{
                      minWidth: 44,
                      minHeight: 40,
                      paddingHorizontal: space.sm,
                      borderRadius: 12,
                      borderWidth: 2,
                      borderBottomWidth: 3,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: active ? t.primary : t.card,
                      borderColor: active ? t.primaryEdge : t.border,
                    }}
                  >
                    <Txt style={{ color: active ? t.primaryText : t.text, fontSize: 13 }} variant="bodyStrong">
                      {tr(`fuel.dayShort.${d}` as TKey)}
                    </Txt>
                  </Pressable>
                );
              })}
            </View>
            <Segmented<string>
              value={String(r.hour)}
              onChange={(h) => apply({ hour: Number(h) })}
              options={[
                { value: "10", label: tr("fuel.reminder.morning"), icon: "sunny-outline" },
                { value: "19", label: tr("fuel.reminder.evening"), icon: "moon-outline" },
              ]}
            />
            <Button label={tr("fuel.reminder.disable")} variant="ghost" size="md" icon="notifications-off-outline" onPress={() => void disableReminder()} />
          </>
        ) : (
          <Button label={tr("fuel.reminder.enable")} variant="secondary" size="md" icon="notifications" loading={busy} onPress={() => apply()} />
        )}
        {note ? (
          <Txt variant="caption" tone="warning">
            {note}
          </Txt>
        ) : null}
      </Card>
    </>
  );
}

/** Français / العربية: texts, fonts and direction switch at once. */
function LanguageChoice() {
  const t = useTheme();
  const { lang, setLang } = useLanguage();
  const options: { value: Lang; label: string; hint: string }[] = [
    { value: "fr", label: tr("lang.fr"), hint: tr("lang.frHint") },
    { value: "ar", label: tr("lang.ar"), hint: tr("lang.arHint") },
  ];
  return (
    <>
      <SectionTitle>{tr("lang.title")}</SectionTitle>
      <Card padded={false} style={{ overflow: "hidden" }}>
        {options.map((o, i) => {
          const active = lang === o.value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${o.label}. ${o.hint}`}
              onPress={() => !active && setLang(o.value)}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: space.md,
                padding: space.lg,
                minHeight: 64,
                borderTopWidth: i === 0 ? 0 : 0.5,
                borderTopColor: t.border,
                backgroundColor: pressed ? t.surface2 : "transparent",
              })}
            >
              <IconTile icon="language-outline" tone={active ? "primary" : "neutral"} size={42} />
              <View style={{ flex: 1 }}>
                <Txt variant="bodyStrong">{o.label}</Txt>
                <Txt variant="caption" tone="muted">
                  {o.hint}
                </Txt>
              </View>
              <Ionicons name={active ? "radio-button-on" : "radio-button-off"} size={22} color={active ? t.primary : t.muted} />
            </Pressable>
          );
        })}
      </Card>
    </>
  );
}

function SettingsScreen() {
  const t = useTheme();
  const { preference, setPreference } = useThemePreference();
  const { signOut } = useAuth();

  function confirmSignOut() {
    Alert.alert(tr("screens.settings.signOutTitle"), tr("screens.settings.signOutText"), [
      { text: tr("common.cancel"), style: "cancel" },
      { text: tr("screens.settings.signOut"), style: "destructive", onPress: () => void signOut() },
    ]);
  }

  return (
    <Screen>
      <RobotGuide mood="happy" compact>
        {tr("screens.settings.intro")}
      </RobotGuide>

      <LanguageChoice />

      <SectionTitle>{tr("screens.settings.appearance")}</SectionTitle>
      <Card padded={false} style={{ overflow: "hidden" }}>
        {OPTIONS.map((o, i) => {
          const active = preference === o.value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${tr(o.label)}. ${tr(o.hint)}`}
              onPress={() => setPreference(o.value)}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: space.md,
                padding: space.lg,
                minHeight: 64,
                borderTopWidth: i === 0 ? 0 : 0.5,
                borderTopColor: t.border,
                backgroundColor: pressed ? t.surface2 : "transparent",
              })}
            >
              <IconTile icon={o.icon} tone={active ? "primary" : "neutral"} size={42} />
              <View style={{ flex: 1 }}>
                <Txt variant="bodyStrong">{tr(o.label)}</Txt>
                <Txt variant="caption" tone="muted">
                  {tr(o.hint)}
                </Txt>
              </View>
              <Ionicons name={active ? "radio-button-on" : "radio-button-off"} size={22} color={active ? t.primary : t.muted} />
            </Pressable>
          );
        })}
      </Card>

      <HomeWidgetChoice />
      <ReminderChoice />
      <PartnersAndAdmin />

      <SectionTitle>{tr("screens.settings.account")}</SectionTitle>
      <Button label={tr("screens.settings.signOut")} icon="log-out-outline" variant="danger" onPress={confirmSignOut} />
    </Screen>
  );
}

export default function Settings() {
  return (
    <RequireAuth>
      <SettingsScreen />
    </RequireAuth>
  );
}
