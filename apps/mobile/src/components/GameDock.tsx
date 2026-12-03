import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router, type Href } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Gradient, Shine } from "@/components/game";
import { IconTile, type IconName, type TileTone } from "@/components/ui";
import { t as tr } from "@/i18n";
import { gameFont, radius, space, useTheme } from "@/lib/theme";

/** Height of the dock bar (without the round button that sticks out above it). */
export const DOCK_HEIGHT = 78;

const tap = () => void Haptics.selectionAsync().catch(() => {});

function DockItem({ icon, tone, label, onPress, badge = 0, badgeA11y }: { icon: IconName; tone: TileTone; label: string; onPress: () => void; badge?: number; badgeA11y?: string }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={badge > 0 && badgeA11y ? `${label}. ${badgeA11y}` : label}
      hitSlop={4}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => ({ flex: 1, alignItems: "center", gap: 2, transform: [{ scale: pressed ? 0.9 : 1 }] })}
    >
      <View>
        <IconTile icon={icon} tone={tone} size={40} />
        {badge > 0 ? (
          <View
            style={{
              position: "absolute",
              top: -6,
              end: -8,
              minWidth: 20,
              height: 20,
              paddingHorizontal: 4,
              borderRadius: 10,
              backgroundColor: t.danger,
              borderWidth: 2,
              borderColor: t.card,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ color: "#FFFFFF", fontFamily: gameFont.extrabold, fontSize: 11, lineHeight: 15 }}>{badge}</Text>
          </View>
        ) : null}
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontFamily: gameFont.bold, fontSize: 12, lineHeight: 17, color: t.text }}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Game lobby bar at the bottom of the home screen: market, this week's
 * check-in (with a badge when due), a big round "+" to add a car, tokens,
 * settings.
 */
export function GameDock({ dueCount }: { dueCount: number }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const addLabel = tr("screens.garage.addCar");
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: space.md, right: space.md, bottom: Math.max(insets.bottom, space.sm) + 4 }}>
      <View
        style={{
          height: DOCK_HEIGHT,
          borderRadius: radius.xl,
          borderWidth: 2,
          borderBottomWidth: 5,
          borderColor: t.border,
          borderBottomColor: t.edge,
          backgroundColor: t.card,
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: space.xs,
          shadowColor: "#1B2440",
          shadowOpacity: 0.18,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 6 },
          elevation: 8,
        }}
      >
        <DockItem icon="storefront" tone="gold" label={tr("screens.garage.dock.market")} onPress={() => router.push("/market" as Href)} />
        <DockItem
          icon="speedometer"
          tone="primary"
          label={tr("screens.garage.dock.checkin")}
          badge={dueCount}
          badgeA11y={tr("screens.garage.dock.dueA11y", { n: dueCount })}
          onPress={() => router.push("/checkin" as Href)}
        />
        {/* Room for the round button, with its label under it. */}
        <View style={{ width: 76, alignSelf: "stretch", justifyContent: "flex-end", alignItems: "center", paddingBottom: 6 }}>
          <Text style={{ fontFamily: gameFont.bold, fontSize: 12, lineHeight: 17, color: t.primary }}>{tr("screens.garage.dock.add")}</Text>
        </View>
        <DockItem icon="diamond" tone="gold" label={tr("screens.garage.dock.tokens")} onPress={() => router.push("/credits")} />
        <DockItem icon="settings" tone="neutral" label={tr("screens.garage.dock.settings")} onPress={() => router.push("/settings")} />
      </View>

      {/* The big round "+", sticking out above the bar like a game's main button. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={addLabel}
        onPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
          router.push("/add-vehicle");
        }}
        style={{ position: "absolute", top: -30, alignSelf: "center" }}
      >
        {({ pressed }) => (
          <View
            style={{
              borderRadius: 40,
              backgroundColor: t.primaryEdge,
              paddingBottom: pressed ? 1 : 6,
              marginTop: pressed ? 5 : 0,
              shadowColor: t.primary,
              shadowOpacity: 0.45,
              shadowRadius: 12,
              shadowOffset: { width: 0, height: 4 },
              elevation: 10,
            }}
          >
            <View style={{ width: 70, height: 70, borderRadius: 35, borderWidth: 4, borderColor: t.card, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
              <Gradient from={t.primaryTop} to={t.primaryBottom} />
              <View pointerEvents="none" style={{ position: "absolute", top: 6, left: 16, right: 16, height: 8, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.3)" }} />
              <Shine every={5000} />
              <Ionicons name="add" size={38} color={t.primaryText} />
            </View>
          </View>
        )}
      </Pressable>
    </View>
  );
}
