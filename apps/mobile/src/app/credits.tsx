import { Ionicons } from "@expo/vector-icons";
import { RefreshControl, ScrollView, View } from "react-native";
import { RequireAuth } from "@/components/RequireAuth";
import { RobotGuide } from "@/components/Robot";
import { EarnTokenButton, tokens } from "@/components/Tokens";
import { Card, SectionTitle, Skeleton, Txt, type IconName } from "@/components/ui";
import { t as tr, type TKey } from "@/i18n";
import { useCredits } from "@/lib/credits";
import { dateLongFr } from "@/lib/format";
import { radius, space, useTheme } from "@/lib/theme";

function UseRow({ icon, text, cost, first }: { icon: IconName; text: string; cost?: string; first?: boolean }) {
  const t = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "flex-start",
        gap: space.md,
        padding: space.lg,
        borderTopWidth: first ? 0 : 0.5,
        borderTopColor: t.border,
      }}
    >
      <Ionicons name={icon} size={20} color={t.primary} style={{ marginTop: 1 }} />
      <Txt style={{ flex: 1 }}>{text}</Txt>
      {cost ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Ionicons name="diamond" size={12} color={t.warning} />
          <Txt variant="bodyStrong" style={{ color: t.warning }}>
            {cost}
          </Txt>
        </View>
      ) : null}
    </View>
  );
}

function CreditsScreen() {
  const t = useTheme();
  const { data, error, refetch, isRefetching } = useCredits();

  if (!data && error) {
    return (
      <View style={{ flex: 1, backgroundColor: t.bg, padding: space.lg }}>
        <RobotGuide mood="alert" title={tr("common.connectionTitle")} action={{ label: tr("common.retry"), onPress: () => void refetch() }}>
          {tr("credits.loadError")}
        </RobotGuide>
      </View>
    );
  }
  if (!data) {
    return (
      <View style={{ flex: 1, backgroundColor: t.bg, padding: space.lg, gap: space.lg }}>
        <Skeleton height={170} />
        <Skeleton height={120} />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: t.bg }}
      contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 }}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={t.primary} />}
    >
      <Card style={{ alignItems: "center", gap: space.sm, paddingVertical: space.xl }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: t.warningSoft, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="diamond" size={30} color={t.warning} />
        </View>
        <Txt variant="caption" tone="muted">
          {tr("credits.balanceLabel")}
        </Txt>
        <Txt variant="display" accessibilityLiveRegion="polite">
          {tokens(data.balance)}
        </Txt>
        <Txt tone="muted" style={{ textAlign: "center" }}>
          {tr("credits.intro")}
        </Txt>
      </Card>

      <SectionTitle>{tr("credits.earn.title")}</SectionTitle>
      <Card style={{ gap: space.md }}>
        <Txt>{tr("credits.earn.text")}</Txt>
        <EarnTokenButton />
      </Card>

      <SectionTitle>{tr("credits.uses.title")}</SectionTitle>
      <Card padded={false}>
        <UseRow first icon="car-sport-outline" text={tr("credits.uses.vehicle")} cost={tokens(data.prices.vehicleAnalysis)} />
        <UseRow icon="pricetags-outline" text={tr("credits.uses.prices")} cost={tokens(data.prices.priceUnlock)} />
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
                  <Ionicons name={plus ? "add" : "remove"} size={18} color={plus ? t.success : t.muted} />
                </View>
                <View style={{ flex: 1 }}>
                  <Txt variant="bodyStrong">{tr(`credits.reason.${h.reason}` as TKey)}</Txt>
                  <Txt variant="caption" tone="muted">
                    {dateLongFr(h.date)}
                  </Txt>
                </View>
                <Txt variant="bodyStrong" tone={plus ? "success" : "default"} style={{ fontVariant: ["tabular-nums"] }}>
                  {/* LRM: the sign stays on the left in Arabic too. */}
                  {plus ? `‎+${h.delta}` : `‎−${-h.delta}`}
                </Txt>
              </View>
            );
          })
        )}
      </Card>
    </ScrollView>
  );
}

export default function Credits() {
  return (
    <RequireAuth>
      <CreditsScreen />
    </RequireAuth>
  );
}
