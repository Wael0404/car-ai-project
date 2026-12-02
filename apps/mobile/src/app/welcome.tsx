import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { FlatList, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLanguage } from "@/components/LanguageProvider";
import { Robot, type RobotMood } from "@/components/Robot";
import { Button, Txt, type IconName } from "@/components/ui";
import { t as tr, dirIcon, getLang, type TKey } from "@/i18n";
import { markWelcomeSeen } from "@/lib/onboarding";
import { radius, space, useTheme } from "@/lib/theme";

// Text keys, translated while rendering (the language can change on this screen).
const SLIDES: Array<{ mood: RobotMood; title: TKey; text: TKey; points: Array<{ icon: IconName; text: TKey }> }> = [
  {
    mood: "wave",
    title: "screens.welcome.slide1.title",
    text: "screens.welcome.slide1.text",
    points: [
      { icon: "car-sport-outline", text: "screens.welcome.slide1.point1" },
      { icon: "sparkles-outline", text: "screens.welcome.slide1.point2" },
    ],
  },
  {
    mood: "thinking",
    title: "screens.welcome.slide2.title",
    text: "screens.welcome.slide2.text",
    points: [
      { icon: "document-text-outline", text: "screens.welcome.slide2.point1" },
      { icon: "images-outline", text: "screens.welcome.slide2.point2" },
    ],
  },
  {
    mood: "happy",
    title: "screens.welcome.slide3.title",
    text: "screens.welcome.slide3.text",
    points: [
      { icon: "construct-outline", text: "screens.welcome.slide3.point1" },
      { icon: "location-outline", text: "screens.welcome.slide3.point2" },
    ],
  },
];

export default function Welcome() {
  const t = useTheme();
  const { setLang } = useLanguage();
  const { width } = useWindowDimensions();
  const list = useRef<FlatList<(typeof SLIDES)[number]>>(null);
  const [index, setIndex] = useState(0);
  const last = index === SLIDES.length - 1;

  async function finish() {
    await markWelcomeSeen();
    router.replace("/login");
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space.lg }}>
        <Pressable
          onPress={() => setLang(getLang() === "ar" ? "fr" : "ar")}
          accessibilityRole="button"
          accessibilityLabel={tr("lang.title")}
          hitSlop={8}
          style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: space.sm }}
        >
          <Ionicons name="language-outline" size={18} color={t.primary} />
          <Txt tone="primary" variant="bodyStrong">
            {tr("lang.switchTo")}
          </Txt>
        </Pressable>
        {!last && (
          <Pressable onPress={finish} accessibilityRole="button" hitSlop={12} style={{ padding: space.sm }}>
            <Txt tone="muted" variant="bodyStrong">
              {tr("screens.welcome.skip")}
            </Txt>
          </Pressable>
        )}
      </View>

      <FlatList
        ref={list}
        data={SLIDES}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(s) => s.title}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item }) => (
          // Vertical scroll inside each slide: nothing is cut with large text sizes.
          <ScrollView
            style={{ width }}
            contentContainerStyle={{ flexGrow: 1, paddingHorizontal: space.xl, paddingVertical: space.lg, justifyContent: "center", gap: space.xl }}
            showsVerticalScrollIndicator={false}
          >
            <View style={{ alignItems: "center" }}>
              <View style={{ padding: space.xl, borderRadius: 999, backgroundColor: t.primarySoft }}>
                <Robot size={150} mood={item.mood} />
              </View>
            </View>
            <View style={{ gap: space.sm }}>
              <Txt variant="display" style={{ textAlign: "center" }}>
                {tr(item.title)}
              </Txt>
              <Txt tone="muted" style={{ textAlign: "center" }}>
                {tr(item.text)}
              </Txt>
            </View>
            <View style={{ gap: space.md }}>
              {item.points.map((p) => (
                <View key={p.text} style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
                  <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: t.card, alignItems: "center", justifyContent: "center" }}>
                    <Ionicons name={p.icon} size={20} color={t.primary} />
                  </View>
                  <Txt style={{ flex: 1 }}>{tr(p.text)}</Txt>
                </View>
              ))}
            </View>
          </ScrollView>
        )}
      />

      <View style={{ padding: space.xl, gap: space.lg }}>
        <View style={{ flexDirection: "row", justifyContent: "center", gap: 8 }} accessibilityLabel={tr("screens.welcome.stepLabel", { step: index + 1, total: SLIDES.length })}>
          {SLIDES.map((s, i) => (
            <View
              key={s.title}
              style={{ height: 8, width: i === index ? 24 : 8, borderRadius: 4, backgroundColor: i === index ? t.primary : t.border }}
            />
          ))}
        </View>
        <Button
          label={last ? tr("screens.welcome.start") : tr("screens.welcome.next")}
          icon={last ? "rocket-outline" : dirIcon("arrow-forward")}
          onPress={() => {
            if (last) return void finish();
            // Programmatic scrolls do not fire onMomentumScrollEnd on Android.
            list.current?.scrollToIndex({ index: index + 1 });
            setIndex(index + 1);
          }}
        />
      </View>
    </SafeAreaView>
  );
}
