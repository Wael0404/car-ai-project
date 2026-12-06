import { Ionicons } from "@expo/vector-icons";
import { router, type Href } from "expo-router";
import { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { RequireAuth } from "@/components/RequireAuth";
import { Button, Card, Row, SectionTitle, Segmented, Skeleton, Txt } from "@/components/ui";
import { GameBackground } from "@/components/game";
import { t as tr, type TKey } from "@/i18n";
import { useAdminStats } from "@/lib/partners";
import { space, useTheme } from "@/lib/theme";

const usd = (n: number) => `${n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: n !== 0 && Math.abs(n) < 0.1 ? 4 : 2 })} $`;

/** One big number with its label: cost, earnings, result. */
function Big({ label, value, tone }: { label: string; value: string; tone?: "danger" | "success" }) {
  return (
    <Card style={{ flex: 1, gap: 2, padding: space.md }}>
      <Txt variant="caption" tone="muted" numberOfLines={1}>
        {label}
      </Txt>
      <Txt variant="heading" tone={tone ?? "default"} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Txt>
    </Card>
  );
}

/**
 * The app owner's profitability page: what Claude cost against what the ads
 * earned, by task and by day, with the users and the partner garages.
 */
function Stats() {
  const t = useTheme();
  const [days, setDays] = useState<"7" | "30" | "90">("30");
  const q = useAdminStats(Number(days));
  const s = q.data;
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <GameBackground />
      <ScrollView
        contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={t.primary} />}
      >
        <Segmented
          value={days}
          onChange={setDays}
          options={(["7", "30", "90"] as const).map((d) => ({ value: d, label: tr("admin.days", { n: d }) }))}
        />
        {q.isLoading ? (
          <Skeleton height={240} />
        ) : !s ? (
          <Card style={{ gap: space.md }}>
            <Txt tone="muted">{q.error?.message ?? tr("admin.empty")}</Txt>
            <Button label={tr("common.retry")} icon="refresh" variant="ghost" size="md" onPress={() => void q.refetch()} />
          </Card>
        ) : (
          <>
            <View style={{ flexDirection: "row", gap: space.sm }}>
              <Big label={tr("admin.aiCost")} value={usd(s.totals.aiCostUsd)} />
              <Big label={tr("admin.adRevenue")} value={usd(s.totals.adRevenueUsd)} />
            </View>
            <View style={{ flexDirection: "row", gap: space.sm }}>
              <Big label={tr("admin.margin")} value={usd(s.totals.marginUsd)} tone={s.totals.marginUsd < 0 ? "danger" : "success"} />
              <Big label={tr("admin.ads")} value={String(s.totals.adsReal + s.totals.adsTest)} />
            </View>
            <Card style={{ gap: space.xs }}>
              <Txt variant="caption">{tr("admin.adsSplit", { real: s.totals.adsReal, test: s.totals.adsTest })}</Txt>
              <Txt variant="caption" tone="muted">
                {tr("admin.ifReal", { usd: s.totals.adRevenueIfRealUsd.toLocaleString("fr-FR", { maximumFractionDigits: 4 }) })}
              </Txt>
              <Txt variant="caption" tone="muted">
                {tr("admin.ecpm", { ecpm: s.ecpmUsd })}
              </Txt>
            </Card>
            {s.totals.adsTest > 0 && s.totals.adsReal === 0 ? (
              <Card tone="gold" style={{ flexDirection: "row", gap: space.sm }}>
                <Ionicons name="alert-circle" size={20} color={t.warning} />
                <Txt variant="caption" style={{ flex: 1 }}>
                  {tr("admin.testWarning")}
                </Txt>
              </Card>
            ) : null}

            <SectionTitle>{tr("admin.byTask")}</SectionTitle>
            {s.tasks.length === 0 ? (
              <Card>
                <Txt tone="muted">{tr("admin.empty")}</Txt>
              </Card>
            ) : (
              <Card style={{ gap: space.md }}>
                {s.tasks.map((k) => (
                  <View key={k.task} style={{ gap: 2 }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: space.sm }}>
                      <Txt variant="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>
                        {k.task}
                      </Txt>
                      <Txt variant="bodyStrong">{usd(k.costUsd)}</Txt>
                    </View>
                    <Txt variant="caption" tone="muted">
                      {tr("admin.runs", { n: k.runs, avg: k.avgCostUsd.toLocaleString("fr-FR", { maximumFractionDigits: 4 }), searches: k.searches })}
                    </Txt>
                  </View>
                ))}
              </Card>
            )}

            <SectionTitle>{tr("admin.tokens")}</SectionTitle>
            <Card padded={false}>
              {s.tokens.map((r) => (
                <Row key={r.reason} label={`${tr(`credits.reason.${r.reason}` as TKey)} (${r.count})`} value={r.total > 0 ? `+${r.total}` : String(r.total)} />
              ))}
            </Card>

            <SectionTitle>{tr("admin.byDay")}</SectionTitle>
            <Card padded={false}>
              {[...s.daily].reverse().map((d) => (
                <Row key={d.day} label={d.day} value={tr("admin.dayLine", { cost: d.costUsd.toLocaleString("fr-FR", { maximumFractionDigits: 3 }), ads: d.adsReal + d.adsTest })} />
              ))}
            </Card>

            <SectionTitle>{tr("admin.users")}</SectionTitle>
            <Card style={{ gap: space.sm }}>
              <Txt>{tr("admin.usersLine", { total: s.users.total, new: s.users.new, active: s.users.active })}</Txt>
              <Txt>{tr("admin.partnersLine", { approved: s.partners.approved, pending: s.partners.pending, leads: s.partners.leads })}</Txt>
              <Button label={tr("admin.partners")} icon="ribbon-outline" variant="secondary" size="md" onPress={() => router.push("/admin/partners" as Href)} />
            </Card>
          </>
        )}
      </ScrollView>
    </View>
  );
}

export default function AdminScreen() {
  return (
    <RequireAuth>
      <Stats />
    </RequireAuth>
  );
}
