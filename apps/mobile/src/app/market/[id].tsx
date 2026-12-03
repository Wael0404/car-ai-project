import { Ionicons } from "@expo/vector-icons";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { RequireAuth } from "@/components/RequireAuth";
import { RobotGuide } from "@/components/Robot";
import { ListingDetailView } from "@/components/Sell";
import { Button, Skeleton } from "@/components/ui";
import { t as tr } from "@/i18n";
import { ApiError } from "@/lib/api";
import { useMarketListing } from "@/lib/listings";
import { gameFont, radius, space, useTheme } from "@/lib/theme";
import { GameBackground } from "@/components/game";

/** WhatsApp green: the brand color buyers recognise; white text on it is readable (4.5:1). */
const WHATSAPP = "#0F7A40";

function ContactButton({ label, icon, color, fg, onPress }: { label: string; icon: "call" | "logo-whatsapp"; color: string; fg: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 54,
        borderRadius: radius.md,
        backgroundColor: color,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: space.sm,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <Ionicons name={icon} size={20} color={fg} />
      <Text style={{ color: fg, fontFamily: gameFont.bold, fontSize: 18, lineHeight: 26 }}>{label}</Text>
    </Pressable>
  );
}

function MarketDetail({ id }: { id: string }) {
  const t = useTheme();
  const q = useMarketListing(id);
  const d = q.data;

  if (q.error) {
    const gone = q.error instanceof ApiError && q.error.status === 404;
    return (
      <View style={{ flex: 1, backgroundColor: t.bg, padding: space.lg }}>
        <GameBackground />
        {gone ? (
          <RobotGuide mood="wave">{tr("market.unavailable")}</RobotGuide>
        ) : (
          <RobotGuide mood="alert" title={tr("common.connectionTitle")} action={{ label: tr("common.retry"), onPress: () => void q.refetch() }}>
            {tr("market.loadError")}
          </RobotGuide>
        )}
      </View>
    );
  }
  if (!d) {
    return (
      <View style={{ flex: 1, backgroundColor: t.bg, padding: space.lg, gap: space.lg }}>
        <GameBackground />
        <Skeleton height={260} style={{ borderRadius: radius.lg }} />
        <Skeleton height={40} width="60%" />
        <Skeleton height={140} />
      </View>
    );
  }

  const car = `${d.make} ${d.model}`.trim();
  const digits = d.phone?.replace(/^\+/, "") ?? "";
  return (
    <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: t.bg }}>
      <GameBackground />
      <Stack.Screen options={{ title: car }} />
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl }}>
        <ListingDetailView data={d} />
      </ScrollView>
      <View style={{ padding: space.lg, gap: space.sm, borderTopWidth: 2, borderTopColor: t.border, backgroundColor: t.card }}>
        {d.mine ? (
          d.vehicleId ? (
            <Button label={tr("market.manage")} icon="create-outline" onPress={() => router.push({ pathname: "/sell/[vehicleId]", params: { vehicleId: d.vehicleId! } })} />
          ) : null
        ) : d.phone ? (
          <View style={{ flexDirection: "row", gap: space.sm }}>
            <ContactButton label={tr("market.call")} icon="call" color={t.primary} fg={t.primaryText} onPress={() => void Linking.openURL(`tel:${d.phone}`)} />
            <ContactButton
              label={tr("market.whatsapp")}
              icon="logo-whatsapp"
              color={WHATSAPP}
              fg="#FFFFFF"
              onPress={() => void Linking.openURL(`https://wa.me/${digits}?text=${encodeURIComponent(tr("market.whatsappMessage", { car }))}`)}
            />
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

export default function MarketListingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RequireAuth>{id ? <MarketDetail id={id} /> : null}</RequireAuth>;
}
