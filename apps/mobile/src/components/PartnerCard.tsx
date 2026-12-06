import { Ionicons } from "@expo/vector-icons";
import { router, type Href } from "expo-router";
import { Linking, Pressable, View } from "react-native";
import { Card, IconTile, Pill, sunk, Txt, type IconName } from "@/components/ui";
import { dirIcon, t as tr, type TKey } from "@/i18n";
import { recordLead } from "@/lib/partners";
import { space, useTheme } from "@/lib/theme";
import type { PartnerGarage, PartnerService } from "@/lib/types";

export const SERVICE_ICON: Record<PartnerService, IconName> = {
  oil: "water-outline",
  mechanics: "construct-outline",
  body: "color-fill-outline",
  tyres: "radio-button-on-outline",
  electric: "flash-outline",
  diagnosis: "pulse-outline",
  aircon: "snow-outline",
  wash: "sparkles-outline",
};

export const serviceLabel = (s: PartnerService) => tr(`partners.service.${s}` as TKey);

/** Call, WhatsApp, and the way there: each one counted for the garage. */
export function contactPartner(g: PartnerGarage, kind: "call" | "whatsapp" | "route") {
  recordLead(g.id, kind);
  if (kind === "call") return void Linking.openURL(`tel:${g.phone}`);
  if (kind === "whatsapp" && g.whatsapp) return void Linking.openURL(`https://wa.me/${g.whatsapp.replace(/\D/g, "")}`);
  const dest = g.lat !== null && g.lon !== null ? `${g.lat},${g.lon}` : encodeURIComponent(`${g.name}, ${g.address}, ${g.city}`);
  void Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${dest}`);
}

/** A partner garage in a list: its offer first, then where it is and what it does. */
export function PartnerCard({ g }: { g: PartnerGarage }) {
  const t = useTheme();
  const where = g.distanceKm != null ? `${g.city} · ${tr("partners.distance", { km: g.distanceKm.toLocaleString("fr-FR") })}` : g.city;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${g.name}. ${g.offer}. ${where}`} onPress={() => router.push(`/partners/${g.id}` as Href)}>
      {({ pressed }) => (
        <Card style={[{ gap: space.sm }, sunk(pressed)]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
            <IconTile icon="ribbon" tone="gold" size={44} />
            <View style={{ flex: 1, gap: 2 }}>
              <Txt variant="bodyStrong" numberOfLines={1}>
                {g.name}
              </Txt>
              <Txt variant="caption" tone="muted" numberOfLines={1}>
                {where}
              </Txt>
            </View>
            <Ionicons name={dirIcon("chevron-forward")} size={20} color={t.muted} />
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.sm, borderRadius: 12, backgroundColor: t.warningSoft }}>
            <Ionicons name="pricetag" size={16} color={t.warning} />
            <Txt variant="bodyStrong" style={{ flex: 1, color: t.warning }} numberOfLines={2}>
              {g.offer}
            </Txt>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            <Pill label={tr("partners.badge")} tone="primary" icon="shield-checkmark" />
            {g.services.slice(0, 3).map((s) => (
              <Pill key={s} label={serviceLabel(s)} icon={SERVICE_ICON[s]} />
            ))}
          </View>
        </Card>
      )}
    </Pressable>
  );
}
