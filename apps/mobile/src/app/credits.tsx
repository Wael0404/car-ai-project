import { Ionicons } from "@expo/vector-icons";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Defs, RadialGradient, Stop } from "react-native-svg";
import { Gem } from "@/components/Gem";
import { RequireAuth } from "@/components/RequireAuth";
import { Robot, RobotGuide } from "@/components/Robot";
import { EarnTokenButton, tokens, useRobiMood } from "@/components/Tokens";
import { Card, SectionTitle, Skeleton, Txt, type IconName } from "@/components/ui";
import { t as tr, tp, type TKey } from "@/i18n";
import { useCredits, type RobiEnergy } from "@/lib/credits";
import { dateLongFr } from "@/lib/format";
import { gameFont, radius, space, type, useTheme } from "@/lib/theme";
import type { Credits as CreditsData, CreditReason } from "@/lib/types";
import { Backdrop, GameBackground } from "@/components/game";

/** The game panel: always dark, like a game screen, in both themes. */
const PANEL = "#0B1F2A";
const PANEL_EDGE = "#1C3A4D";
const ON_PANEL = "#C9D6DF";
const ON_PANEL_MUTED = "#9FB3C2";
const CELL_OFF = "#1A3344";
const GLOW: Record<RobiEnergy, string> = { ready: "#7CF5E8", tired: "#FFB547", sleeping: "#5D7A8C" };

/** Robi's energy bar: one cell per token (10 shown), lit in the color of its state. */
function EnergyCells({ balance, energy }: { balance: number; energy: RobiEnergy }) {
  const CELLS = 10;
  const lit = Math.min(balance, CELLS);
  return (
    <View style={{ alignSelf: "stretch", gap: 6, marginTop: space.sm }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={[type.label, { color: ON_PANEL_MUTED }]}>{tr("credits.energy.title")}</Text>
        <Text style={{ color: GLOW[energy], fontFamily: gameFont.extrabold, fontSize: 14, lineHeight: 20, fontVariant: ["tabular-nums"] }}>
          {balance > CELLS ? `${CELLS}+` : `${lit} / ${CELLS}`}
        </Text>
      </View>
      <View style={{ flexDirection: "row", gap: 4 }}>
        {Array.from({ length: CELLS }, (_, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              height: 12,
              borderRadius: 3,
              backgroundColor: i < lit ? GLOW[energy] : CELL_OFF,
              opacity: i < lit ? 1 : 0.9,
            }}
          />
        ))}
      </View>
    </View>
  );
}

/** Robi with its energy: asleep at 0, tired when short, jumping with joy when tokens arrive. */
function EnergyHero({ data }: { data: CreditsData }) {
  const { mood, energy, change, cost } = useRobiMood();
  const gained = change !== null && change.delta > 0;
  const actions = cost > 0 ? Math.floor(data.balance / cost) : 0;
  const title = gained
    ? tr("credits.robi.happy.title")
    : energy === "sleeping"
      ? tr("credits.robi.sleeping.title")
      : energy === "tired"
        ? tr("credits.robi.tired.title")
        : tr("credits.robi.ready.title");
  const text =
    energy === "sleeping"
      ? tr("credits.robi.sleeping.text")
      : energy === "tired"
        ? tr("credits.robi.tired.text", { cost: tokens(cost), balance: tokens(data.balance) })
        : tp("credits.robi.ready.text", actions);
  return (
    <View style={{ borderRadius: radius.lg, overflow: "hidden", backgroundColor: PANEL, borderWidth: 1, borderColor: PANEL_EDGE }}>
      {/* Glow behind Robi, in the color of its state, and a few stars. */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: "center" }]}>
        <Svg width={320} height={240} viewBox="0 0 320 240">
          <Defs>
            <RadialGradient id="heroGlow" cx="160" cy="95" r="120" gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={GLOW[energy]} stopOpacity={energy === "sleeping" ? 0.18 : 0.32} />
              <Stop offset="1" stopColor={GLOW[energy]} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={160} cy={95} r={120} fill="url(#heroGlow)" />
          {[
            [34, 30, 1.6],
            [70, 70, 1],
            [262, 40, 1.4],
            [292, 96, 1],
            [44, 150, 1.2],
            [280, 170, 1.6],
          ].map(([x, y, r], i) => (
            <Circle key={i} cx={x} cy={y} r={r} fill="#FFFFFF" opacity={0.5} />
          ))}
        </Svg>
      </View>
      <View style={{ alignItems: "center", padding: space.xl, gap: space.sm }}>
        <Robot size={132} mood={mood} energy={cost > 0 ? Math.min(1, data.balance / cost) : 1} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }} accessible accessibilityLabel={tr("credits.badgeA11y", { count: data.balance })}>
          <Gem size={32} />
          <Text style={[type.display, { color: "#FFD38A", fontVariant: ["tabular-nums"] }]}>{tokens(data.balance)}</Text>
        </View>
        <Text style={[type.title, { color: "#FFFFFF", textAlign: "center" }]} accessibilityLiveRegion="polite">
          {title}
        </Text>
        <Text style={[type.body, { color: ON_PANEL, textAlign: "center" }]}>{text}</Text>
        <EnergyCells balance={data.balance} energy={energy} />
      </View>
    </View>
  );
}

/** What Robi does for tokens, with its price tag (like a game shop). */
function UseRow({ icon, text, cost, first }: { icon: IconName; text: string; cost?: number; first?: boolean }) {
  const t = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: space.md,
        padding: space.lg,
        borderTopWidth: first ? 0 : 0.5,
        borderTopColor: t.border,
      }}
    >
      <View style={{ width: 36, height: 36, borderRadius: radius.sm, backgroundColor: t.primarySoft, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name={icon} size={19} color={t.primary} />
      </View>
      <Txt style={{ flex: 1 }}>{text}</Txt>
      {cost ? (
        <View
          accessible
          accessibilityLabel={tokens(cost)}
          style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingStart: 6, paddingEnd: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: t.warningSoft }}
        >
          <Gem size={16} />
          <Txt variant="bodyStrong" style={{ color: t.warning, fontVariant: ["tabular-nums"] }}>
            {cost}
          </Txt>
        </View>
      ) : null}
    </View>
  );
}

const REASON_ICON: Record<CreditReason, IconName> = {
  signup_bonus: "gift",
  ad_reward: "play",
  dev_reward: "play",
  vehicle_analysis: "car-sport",
  price_unlock: "pricetags",
  fuel_update: "flame",
  car_estimate: "analytics",
  car_ad: "megaphone",
  refund: "refresh",
  admin: "construct",
};

function CreditsScreen() {
  const t = useTheme();
  const { data, error, refetch, isRefetching } = useCredits();

  if (!data && error) {
    return (
      <View style={{ flex: 1, backgroundColor: t.bg, padding: space.lg }}>
        <GameBackground />
        <RobotGuide mood="alert" title={tr("common.connectionTitle")} action={{ label: tr("common.retry"), onPress: () => void refetch() }}>
          {tr("credits.loadError")}
        </RobotGuide>
      </View>
    );
  }
  if (!data) {
    return (
      <View style={{ flex: 1, backgroundColor: t.bg, padding: space.lg, gap: space.lg }}>
        <GameBackground />
        <Skeleton height={340} style={{ borderRadius: radius.lg }} />
        <Skeleton height={160} />
      </View>
    );
  }

  return (
    <Backdrop>
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 }}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={t.primary} />}
    >
      <EnergyHero data={data} />

      <SectionTitle>{tr("credits.earn.title")}</SectionTitle>
      <Card style={{ gap: space.md }}>
        <Txt tone="muted" style={{ textAlign: "center" }}>
          {tr("credits.earn.text")}
        </Txt>
        <EarnTokenButton slots />
      </Card>

      <SectionTitle>{tr("credits.uses.title")}</SectionTitle>
      <Card padded={false}>
        <UseRow first icon="car-sport-outline" text={tr("credits.uses.vehicle")} cost={data.prices.vehicleAnalysis} />
        <UseRow icon="pricetags-outline" text={tr("credits.uses.prices")} cost={data.prices.priceUnlock} />
        <UseRow icon="analytics-outline" text={tr("credits.uses.sale")} cost={data.prices.carEstimate} />
        <UseRow icon="gift-outline" text={tr("credits.uses.free")} />
        <UseRow icon="refresh-circle-outline" text={tr("credits.uses.refund")} />
      </Card>

      <SectionTitle>{tr("credits.history.title")}</SectionTitle>
      <Card padded={false}>
        {data.history.length === 0 ? (
          <View style={{ padding: space.lg }}>
            <Txt tone="muted">{tr("credits.history.empty")}</Txt>
          </View>
        ) : (
          data.history.map((h, i) => {
            const plus = h.delta > 0;
            return (
              <View
                key={h.id}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: space.md,
                  paddingHorizontal: space.lg,
                  paddingVertical: space.md,
                  borderTopWidth: i === 0 ? 0 : 0.5,
                  borderTopColor: t.border,
                }}
              >
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: radius.pill,
                    backgroundColor: plus ? t.successSoft : t.surface2,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Ionicons name={REASON_ICON[h.reason] ?? (plus ? "add" : "remove")} size={17} color={plus ? t.success : t.muted} />
                </View>
                <View style={{ flex: 1 }}>
                  <Txt variant="bodyStrong">{tr(`credits.reason.${h.reason}` as TKey)}</Txt>
                  <Txt variant="caption" tone="muted">
                    {dateLongFr(h.date)}
                  </Txt>
                </View>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                    paddingStart: 10,
                    paddingEnd: 6,
                    paddingVertical: 3,
                    borderRadius: radius.pill,
                    backgroundColor: plus ? t.successSoft : t.surface2,
                  }}
                >
                  <Txt variant="bodyStrong" tone={plus ? "success" : "default"} style={{ fontVariant: ["tabular-nums"] }}>
                    {/* LRM: the sign stays on the left in Arabic too. */}
                    {plus ? `‎+${h.delta}` : `‎−${-h.delta}`}
                  </Txt>
                  <Gem size={15} />
                </View>
              </View>
            );
          })
        )}
      </Card>
    </ScrollView>
    </Backdrop>
  );
}

export default function Credits() {
  return (
    <RequireAuth>
      <CreditsScreen />
    </RequireAuth>
  );
}
