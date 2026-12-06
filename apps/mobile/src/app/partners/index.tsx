import * as Location from "expo-location";
import { router, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { RefreshControl, View } from "react-native";
import { PartnerCard } from "@/components/PartnerCard";
import { RequireAuth } from "@/components/RequireAuth";
import { RobotGuide } from "@/components/Robot";
import { Button, Card, Screen, Skeleton, Txt } from "@/components/ui";
import { t as tr } from "@/i18n";
import { usePartners } from "@/lib/partners";
import { space, useTheme } from "@/lib/theme";

/** The phone's position, if the owner allowed it (asked only on "Trier par distance"). */
function usePosition() {
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [asked, setAsked] = useState(false);
  const locate = async () => {
    const pos = (await Location.getLastKnownPositionAsync()) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    if (pos) setCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude });
  };
  useEffect(() => {
    void Location.getForegroundPermissionsAsync()
      .then((p) => (p.granted ? locate() : undefined))
      .catch(() => {});
  }, []);
  const ask = async () => {
    setAsked(true);
    const p = await Location.requestForegroundPermissionsAsync().catch(() => null);
    if (p?.granted) await locate().catch(() => {});
  };
  return { coords, ask, asked };
}

function PartnersList() {
  const { coords, ask, asked } = usePosition();
  const t = useTheme();
  const partners = usePartners(coords);
  const list = partners.data?.garages ?? [];
  return (
    <Screen refreshControl={<RefreshControl refreshing={partners.isRefetching} onRefresh={() => void partners.refetch()} tintColor={t.primary} />}>
      <RobotGuide mood="happy" compact>
        {tr("partners.intro")}
      </RobotGuide>
      {!coords && list.length > 1 && !asked ? <Button label={tr("partners.sortNear")} icon="locate-outline" variant="secondary" size="md" onPress={() => void ask()} /> : null}
      {partners.isLoading ? (
        <View style={{ gap: space.md }}>
          <Skeleton height={150} />
          <Skeleton height={150} />
        </View>
      ) : partners.error ? (
        <Card style={{ gap: space.md }}>
          <Txt tone="muted">{tr("partners.error")}</Txt>
          <Button label={tr("common.retry")} icon="refresh" variant="ghost" size="md" onPress={() => void partners.refetch()} />
        </Card>
      ) : list.length === 0 ? (
        <Card>
          <Txt tone="muted">{tr("partners.none")}</Txt>
        </Card>
      ) : (
        list.map((g) => <PartnerCard key={g.id} g={g} />)
      )}
      <Card tone="primary" style={{ gap: space.sm }}>
        <Txt variant="bodyStrong">{tr("partners.join")}</Txt>
        <Txt variant="caption" tone="muted">
          {tr("partners.joinText")}
        </Txt>
        <Button label={tr("partners.apply.title")} icon="storefront-outline" variant="secondary" size="md" onPress={() => router.push("/partners/apply" as Href)} />
      </Card>
    </Screen>
  );
}

export default function PartnersScreen() {
  return (
    <RequireAuth>
      <PartnersList />
    </RequireAuth>
  );
}
