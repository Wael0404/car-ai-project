import { Ionicons } from "@expo/vector-icons";
import { Link, router, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { Animated, Easing, FlatList, Image, Pressable, RefreshControl, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CheckinWidget, WidgetOffer } from "@/components/CheckinWidget";
import { GameBackground, Gradient } from "@/components/game";
import { DOCK_HEIGHT, GameDock } from "@/components/GameDock";
import { WeeklyCheckinCard } from "@/components/Fuel";
import { RequireAuth } from "@/components/RequireAuth";
import { useRobi, useRobiBottomInset } from "@/components/RobiToast";
import { Robot, RobotGuide } from "@/components/Robot";
import { TokenBadge, tokens, useRobiMood } from "@/components/Tokens";
import { Appear, Card, IconTile, Pill, Skeleton, sunk, Txt } from "@/components/ui";
import { t as tr, dirIcon, type TKey } from "@/i18n";
import { useReduceMotion } from "@/lib/motion";
import { km, vehicleTitle } from "@/lib/format";
import { gameFont, radius, space, useTheme } from "@/lib/theme";
import type { Vehicle } from "@/lib/types";
import { useCheckins } from "@/lib/fuelLog";
import { shouldOfferHomeWidget, useHomeWidget } from "@/lib/homeWidget";
import { usePhoneWidgetSync } from "@/widget/native";
import { useLanguage } from "@/components/LanguageProvider";
import { useVehicles } from "@/lib/vehicles";

/** A real picture of the car when we have one, else its colour. */
function thumbnail(v: Vehicle): string | null {
  const m = v.model3d;
  if (m?.kind === "photos") return m.photos[0]?.url ?? null;
  if (m?.kind === "sketchfab") return m.thumbnailUrl;
  return null;
}

function VehicleCard({ v }: { v: Vehicle }) {
  const t = useTheme();
  const thumb = thumbnail(v);
  const p = v.profile;
  const subtitle = [p?.modelYear, p?.engine.description ?? p?.engine.fuelType].filter(Boolean).join(" · ");

  return (
    <Link href={{ pathname: "/vehicle/[id]", params: { id: v.id } }} asChild>
      <Pressable accessibilityRole="button" accessibilityLabel={tr("screens.garage.openCar", { name: vehicleTitle(v) })}>
        {({ pressed }) => (
          <Card padded={false} style={[{ overflow: "hidden" }, sunk(pressed)]}>
            <View style={{ height: 160, backgroundColor: t.surface2, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
              {thumb ? null : <Gradient from={t.primarySoft} to={t.card} />}
              {thumb ? (
                <Image source={{ uri: thumb }} style={{ width: "100%", height: "100%" }} resizeMode="cover" accessibilityIgnoresInvertColors />
              ) : (
                // No picture: the car on a spotlight, in its own color.
                <View style={{ alignItems: "center", justifyContent: "center" }}>
                  <View style={{ position: "absolute", width: 120, height: 120, borderRadius: 60, backgroundColor: t.card, opacity: 0.8 }} />
                  <Ionicons name="car-sport" size={72} color={v.color} style={{ textShadowColor: "rgba(0,0,0,0.25)", textShadowRadius: 3, textShadowOffset: { width: 0, height: 2 } }} />
                </View>
              )}
              {thumb ? <Gradient from="rgba(10,18,30,0)" to="rgba(10,18,30,0.35)" style={{ top: "55%" }} /> : null}
              {v.status === "PENDING" ? <ScanSweep /> : null}
              {/* Game-card stats on the picture: mileage. */}
              {v.mileageKm !== null && v.status === "READY" ? (
                <View style={{ position: "absolute", top: space.sm, start: space.sm, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: "rgba(10,18,30,0.72)" }}>
                  <Ionicons name="speedometer" size={14} color="#FFFFFF" />
                  <Txt style={{ color: "#FFFFFF", fontFamily: gameFont.bold, fontSize: 14, lineHeight: 22, fontVariant: ["tabular-nums"] }}>{km(v.mileageKm)}</Txt>
                </View>
              ) : null}
            </View>
            <View style={{ padding: space.lg, paddingTop: space.md, gap: 4, borderTopWidth: 2, borderTopColor: t.border }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm }}>
                <Txt variant="heading" numberOfLines={1} style={{ flex: 1 }}>
                  {vehicleTitle(v)}
                </Txt>
                <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: t.primary, borderBottomWidth: 3, borderBottomColor: t.primaryEdge, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
                  <Gradient from={t.primaryTop} to={t.primaryBottom} />
                  <Ionicons name={dirIcon("chevron-forward")} size={20} color={t.primaryText} />
                </View>
              </View>
              {v.status === "PENDING" ? (
                <Pill label={tr("screens.garage.analysing")} tone="primary" icon="sparkles" />
              ) : v.status === "FAILED" ? (
                <Pill label={tr("screens.garage.toComplete")} tone="danger" icon="alert-circle" />
              ) : (
                <Txt variant="caption" tone="muted" numberOfLines={1}>
                  {subtitle || tr("screens.garage.ready")}
                </Txt>
              )}
            </View>
          </Card>
        )}
      </Pressable>
    </Link>
  );
}

/** A beam of light sweeping across the card while Robi analyses the car. */
function ScanSweep() {
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const [x] = useState(() => new Animated.Value(0));
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (reduceMotion || width === 0) return;
    const a = Animated.loop(
      Animated.sequence([
        Animated.timing(x, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.delay(300),
        Animated.timing(x, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    a.start();
    return () => a.stop();
  }, [x, width, reduceMotion]);
  if (reduceMotion) return null;
  return (
    <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Animated.View
        style={{
          position: "absolute",
          top: -20,
          bottom: -20,
          width: 70,
          backgroundColor: t.primary,
          opacity: 0.22,
          transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [-90, width + 20] }) }, { rotate: "14deg" }],
        }}
      />
      <Animated.View
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          width: 2,
          backgroundColor: t.primary,
          opacity: 0.7,
          transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [-20, width + 60] }) }],
        }}
      />
    </View>
  );
}

const TIPS: TKey[] = ["screens.garage.tips.0", "screens.garage.tips.1", "screens.garage.tips.2", "screens.garage.tips.3"];

/** "Bonjour" / "Bonsoir" by the time of day. */
const greeting = () => {
  const h = new Date().getHours();
  return h >= 18 || h < 5 ? tr("screens.garage.goodEvening") : tr("screens.garage.goodMorning");
};

/** "Voitures à vendre": the cars the app's users put on sale. */
function MarketEntry() {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${tr("market.entryTitle")}. ${tr("market.entryText")}`}
      onPress={() => router.push("/market" as Href)}
    >
      {({ pressed }) => (
        <Card tone="gold" style={[{ flexDirection: "row", alignItems: "center", gap: space.md }, sunk(pressed)]}>
          <IconTile icon="storefront" tone="card" size={50} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt variant="heading">{tr("market.entryTitle")}</Txt>
            <Txt variant="caption" tone="muted">
              {tr("market.entryText")}
            </Txt>
          </View>
          <Ionicons name={dirIcon("chevron-forward")} size={22} color={t.warning} />
        </Card>
      )}
    </Pressable>
  );
}

/** Partner garages: RobiCar discounts near the owner. */
function PartnersEntry() {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${tr("partners.entryTitle")}. ${tr("partners.entryText")}`} onPress={() => router.push("/partners" as Href)}>
      {({ pressed }) => (
        <Card tone="primary" style={[{ flexDirection: "row", alignItems: "center", gap: space.md }, sunk(pressed)]}>
          <IconTile icon="ribbon" tone="card" size={50} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt variant="heading">{tr("partners.entryTitle")}</Txt>
            <Txt variant="caption" tone="muted">
              {tr("partners.entryText")}
            </Txt>
          </View>
          <Ionicons name={dirIcon("chevron-forward")} size={22} color={t.primary} />
        </Card>
      )}
    </Pressable>
  );
}

function GarageList() {
  const t = useTheme();
  const robi = useRobi();
  // Robi's messages stay above the dock and its round button.
  useRobiBottomInset(DOCK_HEIGHT + space.xl);
  const [tip, setTip] = useState(0);
  // Robi sleeps without tokens, is tired when short, jumps with joy when some arrive.
  const { mood: robiMood, energy, balance, cost } = useRobiMood(undefined, "wave");
  const { data, isLoading, isRefetching, refetch, error } = useVehicles();
  const checkins = useCheckins();
  const dueIds = (checkins.data?.items ?? []).filter((i) => i.due).map((i) => i.vehicleId);
  const widget = useHomeWidget();
  // The phone's home-screen widget (installed app) follows the same data.
  const { lang } = useLanguage();
  usePhoneWidgetSync(data, checkins.data?.items, lang);
  // When the app opens, Robi offers the "Point de la semaine" widget (once, or again a few days after "Plus tard").
  const [offer, setOffer] = useState(false);
  const [offered, setOffered] = useState(false);
  const canOffer = !offered && (data?.length ?? 0) > 0 && shouldOfferHomeWidget(widget);
  useEffect(() => {
    if (!canOffer) return;
    const timer = setTimeout(() => {
      setOffered(true);
      setOffer(true);
    }, 900);
    return () => clearTimeout(timer);
  }, [canOffer]);
  const cars = data ?? [];
  const pending = cars.find((c) => c.status === "PENDING");
  const noMileage = cars.find((c) => c.status === "READY" && c.mileageKm === null);

  const guide = error ? (
    <RobotGuide mood="alert" title={tr("common.connectionTitle")} action={{ label: tr("common.retry"), onPress: () => void refetch() }}>
      {tr("screens.garage.loadError")}
    </RobotGuide>
  ) : cars.length === 0 ? (
    <RobotGuide mood="wave" title={tr("screens.garage.emptyTitle")}>
      {tr("screens.garage.emptyText")}
    </RobotGuide>
  ) : pending ? (
    <RobotGuide mood="thinking" title={tr("screens.garage.pendingTitle")} compact>
      {tr("screens.garage.pendingText", { name: vehicleTitle(pending) })}
    </RobotGuide>
  ) : noMileage ? (
    <RobotGuide mood="happy" compact>
      {tr("screens.garage.noMileage", { name: vehicleTitle(noMileage) })}
    </RobotGuide>
  ) : (
    <RobotGuide mood="happy" compact>
      {tr("screens.garage.allGood")}
    </RobotGuide>
  );

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: t.bg }}>
      <GameBackground />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space.lg, paddingTop: space.sm, gap: space.md }}>
        <Robot
          size={48}
          mood={robiMood}
          onPress={() => {
            // Asleep or tired: Robi says how to recharge it; otherwise a tip.
            if (energy === "sleeping") {
              robi.say(tr("credits.robi.sleeping.text"), { title: tr("credits.robi.sleeping.title"), mood: "sleeping" });
            } else if (energy === "tired") {
              robi.say(tr("credits.robi.tired.text", { cost: tokens(cost), balance: tokens(balance ?? 0) }), { title: tr("credits.robi.tired.title"), mood: "tired" });
            } else {
              robi.say(tr(TIPS[tip % TIPS.length]!), { title: tr("screens.garage.tipTitle") });
              setTip(tip + 1);
            }
          }}
        />
        <View style={{ flex: 1 }}>
          <Txt variant="caption" tone="muted">
            {greeting()}
          </Txt>
          <Txt variant="title" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            {tr("screens.garage.title")}
          </Txt>
        </View>
        <TokenBadge />
      </View>

      {isLoading ? (
        <View style={{ padding: space.lg, gap: space.lg }}>
          <Skeleton height={80} />
          <Skeleton height={210} style={{ borderRadius: radius.lg }} />
        </View>
      ) : (
        <FlatList
          data={cars}
          keyExtractor={(v) => v.id}
          contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: DOCK_HEIGHT + 90 }}
          // The widget has text fields: a tap on "Enregistrer" works with the keyboard open.
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => {
                void refetch();
                void checkins.refetch();
              }}
              tintColor={t.primary}
            />
          }
          ListHeaderComponent={
            <View style={{ gap: space.lg }}>
              {guide}
              {cars.length === 0 ? null : widget.state === "added" ? <CheckinWidget cars={cars} /> : <WeeklyCheckinCard dueIds={dueIds} />}
            </View>
          }
          ListFooterComponent={
            <View style={{ gap: space.lg }}>
              <MarketEntry />
              <PartnersEntry />
            </View>
          }
          renderItem={({ item, index }) => (
            <Appear index={index + 1}>
              <VehicleCard v={item} />
            </Appear>
          )}
        />
      )}

      <WidgetOffer visible={offer} onClose={() => setOffer(false)} />

      <GameDock dueCount={cars.length > 0 ? dueIds.length : 0} />
    </SafeAreaView>
  );
}

export default function Garage() {
  return (
    <RequireAuth>
      <GarageList />
    </RequireAuth>
  );
}
