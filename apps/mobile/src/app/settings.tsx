import { Ionicons } from "@expo/vector-icons";
import { Alert, Pressable, View } from "react-native";
import { RequireAuth } from "@/components/RequireAuth";
import { RobotGuide } from "@/components/Robot";
import { Button, Card, Screen, SectionTitle, Txt, type IconName } from "@/components/ui";
import { useLanguage } from "@/components/LanguageProvider";
import { t as tr, type Lang, type TKey } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { radius, space, useTheme, useThemePreference, type ThemePreference } from "@/lib/theme";

// Text keys, translated while rendering.
const OPTIONS: Array<{ value: ThemePreference; label: TKey; hint: TKey; icon: IconName }> = [
  { value: "light", label: "screens.settings.theme.light", hint: "screens.settings.theme.lightHint", icon: "sunny-outline" },
  { value: "dark", label: "screens.settings.theme.dark", hint: "screens.settings.theme.darkHint", icon: "moon-outline" },
  { value: "system", label: "screens.settings.theme.system", hint: "screens.settings.theme.systemHint", icon: "phone-portrait-outline" },
];

/** Français / العربية: texts, fonts and direction switch at once. */
function LanguageChoice() {
  const t = useTheme();
  const { lang, setLang } = useLanguage();
  const options: Array<{ value: Lang; label: string; hint: string }> = [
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
              <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: active ? t.primarySoft : t.surface2, alignItems: "center", justifyContent: "center" }}>
                <Ionicons name="language-outline" size={20} color={active ? t.primary : t.muted} />
              </View>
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
              <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: active ? t.primarySoft : t.surface2, alignItems: "center", justifyContent: "center" }}>
                <Ionicons name={o.icon} size={20} color={active ? t.primary : t.muted} />
              </View>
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
