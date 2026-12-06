import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { contactPartner, SERVICE_ICON, serviceLabel } from "@/components/PartnerCard";
import { RequireAuth } from "@/components/RequireAuth";
import { Button, Card, IconTile, Pill, Screen, SectionTitle, Skeleton, Txt } from "@/components/ui";
import { t as tr } from "@/i18n";
import { recordLead, usePartner } from "@/lib/partners";
import { gameFont, space, useTheme } from "@/lib/theme";

function PartnerDetail({ id }: { id: string }) {
  const t = useTheme();
  const q = usePartner(id);
  const [couponShown, setCouponShown] = useState(false);
  if (q.isLoading) {
    return (
      <Screen>
        <Skeleton height={120} />
        <Skeleton height={160} />
      </Screen>
    );
  }
  const g = q.data?.garage;
  if (!g) {
    return (
      <Screen>
        <Card style={{ gap: space.md }}>
          <Txt tone="muted">{tr("partners.error")}</Txt>
          <Button label={tr("common.retry")} icon="refresh" variant="ghost" size="md" onPress={() => void q.refetch()} />
        </Card>
      </Screen>
    );
  }
  return (
    <Screen>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <IconTile icon="ribbon" tone="gold" size={56} />
        <View style={{ flex: 1, gap: 4 }}>
          <Txt variant="title">{g.name}</Txt>
          <Pill label={tr("partners.badge")} tone="primary" icon="shield-checkmark" />
        </View>
      </View>

      <Card tone="gold" style={{ gap: space.xs }}>
        <Txt variant="caption" tone="muted">
          {tr("partners.offer")}
        </Txt>
        <Txt variant="heading" style={{ color: t.warning }}>
          {g.offer}
        </Txt>
      </Card>

      <View style={{ flexDirection: "row", gap: space.sm }}>
        <View style={{ flex: 1 }}>
          <Button label={tr("partners.call")} icon="call" size="md" onPress={() => contactPartner(g, "call")} />
        </View>
        {g.whatsapp ? (
          <View style={{ flex: 1 }}>
            <Button label={tr("partners.whatsapp")} icon="logo-whatsapp" variant="secondary" size="md" onPress={() => contactPartner(g, "whatsapp")} />
          </View>
        ) : null}
      </View>
      <Button label={tr("partners.route")} icon="navigate-outline" variant="secondary" size="md" onPress={() => contactPartner(g, "route")} />

      <SectionTitle>{tr("partners.coupon")}</SectionTitle>
      {couponShown && g.coupon ? (
        <Card tone="primary" style={{ alignItems: "center", gap: space.sm }}>
          <Ionicons name="ticket" size={28} color={t.primary} />
          <Txt selectable style={{ fontFamily: gameFont.bold, fontSize: 30, lineHeight: 40, letterSpacing: 2, color: t.primary }}>
            {g.coupon}
          </Txt>
          <Txt variant="caption" tone="muted" style={{ textAlign: "center" }}>
            {tr("partners.couponHint")}
          </Txt>
        </Card>
      ) : (
        <Button
          label={tr("partners.couponShow")}
          icon="ticket-outline"
          variant="secondary"
          onPress={() => {
            setCouponShown(true);
            recordLead(g.id, "coupon");
          }}
        />
      )}

      <SectionTitle>{tr("partners.services")}</SectionTitle>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {g.services.map((s) => (
          <Pill key={s} label={serviceLabel(s)} icon={SERVICE_ICON[s]} />
        ))}
      </View>

      <Card style={{ gap: space.md }}>
        <View style={{ flexDirection: "row", gap: space.sm }}>
          <Ionicons name="location-outline" size={20} color={t.primary} />
          <View style={{ flex: 1 }}>
            <Txt variant="caption" tone="muted">
              {tr("partners.address")}
            </Txt>
            <Txt>{`${g.address}, ${g.city}`}</Txt>
          </View>
        </View>
        {g.hours ? (
          <View style={{ flexDirection: "row", gap: space.sm }}>
            <Ionicons name="time-outline" size={20} color={t.primary} />
            <View style={{ flex: 1 }}>
              <Txt variant="caption" tone="muted">
                {tr("partners.hours")}
              </Txt>
              <Txt>{g.hours}</Txt>
            </View>
          </View>
        ) : null}
        {g.description ? (
          <View style={{ flexDirection: "row", gap: space.sm }}>
            <Ionicons name="information-circle-outline" size={20} color={t.primary} />
            <View style={{ flex: 1 }}>
              <Txt variant="caption" tone="muted">
                {tr("partners.about")}
              </Txt>
              <Txt>{g.description}</Txt>
            </View>
          </View>
        ) : null}
      </Card>
    </Screen>
  );
}

export default function PartnerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RequireAuth>{id ? <PartnerDetail id={id} /> : null}</RequireAuth>;
}
