import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { router, Stack, useLocalSearchParams, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, View } from "react-native";
import { CATEGORY_ICON } from "@/components/MaintenanceSection";
import { PartOffers } from "@/components/PartOffers";
import { RequireAuth } from "@/components/RequireAuth";
import { RobotGuide } from "@/components/Robot";
import { NoCreditsCard, tokens, useRobiMood } from "@/components/Tokens";
import { Button, Card, Pill, Screen, SectionTitle, Skeleton, Steps, Txt, type IconName, IconTile } from "@/components/ui";
import { t as tr } from "@/i18n";
import { isNoCredits } from "@/lib/api";
import { useCredits } from "@/lib/credits";
import { tnd } from "@/lib/format";
import { radius, space, useTheme } from "@/lib/theme";
import type { Garage, LockedPrices, PartPrices } from "@/lib/types";
import { useGarages, usePartPrices, useUnlockPrices } from "@/lib/vehicles";
import { usePartners } from "@/lib/partners";
import { PartnerCard } from "@/components/PartnerCard";

/** What to type in Google Maps to find a garage doing this job. */
const GARAGE_QUERY: Record<string, string> = {
  moteur: "vidange",
  filtres: "vidange",
  distribution: "distribution",
  allumage: "garage mécanique",
  freinage: "freins",
  refroidissement: "garage mécanique",
  transmission: "garage mécanique",
  pneus: "pneus",
  climatisation: "climatisation auto",
  electricite: "batterie auto",
};

const mapsSearchUrl = (query: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

function Offers({ data, icon }: { data: PartPrices; icon: IconName }) {
  if (data.status === "PENDING") {
    return (
      <View style={{ gap: space.md }}>
        <Skeleton height={64} />
        <Skeleton height={64} />
        <Skeleton height={64} />
      </View>
    );
  }
  if (data.status === "FAILED") {
    return (
      <Card>
        <Txt tone="muted">{tr("parts.offers.failed")}</Txt>
      </Card>
    );
  }
  return (
    <View style={{ gap: space.md }}>
      {data.offers.length === 0 ? (
        <Card>
          <Txt tone="muted">{tr("parts.offers.none")}</Txt>
        </Card>
      ) : (
        <PartOffers data={data} icon={icon} />
      )}

      {data.labor && (data.labor.minTnd !== null || data.labor.maxTnd !== null) && (
        <Card style={{ flexDirection: "row", gap: space.md, alignItems: "flex-start" }}>
          <IconTile icon="hand-left-outline" size={42} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt variant="caption" tone="muted">
              {tr("parts.labor.title")}
            </Txt>
            <Txt variant="heading">
              {data.labor.minTnd !== null && data.labor.maxTnd !== null
                ? tr("parts.labor.range", { min: tnd(data.labor.minTnd), max: tnd(data.labor.maxTnd) })
                : tnd((data.labor.minTnd ?? data.labor.maxTnd)!)}
            </Txt>
            {data.labor.note ? (
              <Txt variant="caption" tone="muted">
                {data.labor.note}
              </Txt>
            ) : null}
          </View>
        </Card>
      )}

      {data.note ? (
        <Txt variant="caption" tone="muted">
          {data.note}
        </Txt>
      ) : null}
      <Txt variant="micro" tone="muted">
        {tr("parts.offers.disclaimer", { date: new Date(data.updatedAt).toLocaleDateString("fr-FR") })}
      </Txt>
    </View>
  );
}

function GarageRow({ g, first }: { g: Garage; first: boolean }) {
  const t = useTheme();
  return (
    <View style={{ padding: space.lg, gap: space.sm, borderTopWidth: first ? 0 : 0.5, borderTopColor: t.border }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
        <Ionicons
          name={g.kind === "tyres" ? "radio-button-on-outline" : g.kind === "car_parts" ? "cube-outline" : "construct-outline"}
          size={18}
          color={t.primary}
        />
        <Txt variant="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>
          {g.name}
        </Txt>
        <Pill label={tr("unit.km", { n: g.distanceKm })} />
      </View>
      {g.address ? (
        <Txt variant="caption" tone="muted">
          {g.address}
        </Txt>
      ) : null}
      <View style={{ flexDirection: "row", gap: space.sm }}>
        <View style={{ flex: 1 }}>
          <Button
            label={tr("parts.garages.directions")}
            icon="navigate-outline"
            variant="secondary"
            size="md"
            onPress={() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${g.lat},${g.lon}`)}
          />
        </View>
        {g.phone ? (
          <View style={{ flex: 1 }}>
            <Button label={tr("parts.garages.call")} icon="call-outline" variant="ghost" size="md" onPress={() => Linking.openURL(`tel:${g.phone}`)} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

/**
 * What Robi is doing while it searches (about 30 s): the steps of the real
 * search, advanced with time since the agent does not report them one by one.
 */
function PriceSearchSteps({ car, since }: { car: string; since: string }) {
  // Counted from when the search really started (server time), so coming
  // back to this screen does not start the steps over.
  const [start] = useState(() => {
    const t = Date.parse(since);
    return Number.isFinite(t) ? Math.min(t, Date.now()) : Date.now();
  });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const s = Math.max(0, (now - start) / 1000);
  const at = (from: number, to: number) => (s >= to ? "done" : s >= from ? "active" : "todo");
  return (
    <View style={{ gap: space.sm, marginTop: space.sm }}>
      <Steps
        steps={[
          { label: tr("parts.search.step1", { car }), state: at(0, 6) },
          { label: tr("parts.search.step2"), state: at(6, 16) },
          { label: tr("parts.search.step3"), state: at(16, 26) },
          // Last step stays "active" until the results arrive.
          { label: tr("parts.search.step4"), state: s >= 26 ? "active" : "todo" },
        ]}
      />
      <Txt variant="caption" tone="muted">
        {s > 50 ? tr("parts.search.slow") : tr("parts.search.eta")}
      </Txt>
    </View>
  );
}

/**
 * Prices not unlocked yet: what Robi will do and what it costs. Without
 * enough tokens, a rewarded video first; the garages below stay free.
 */
function LockedCard({
  data,
  vehicleId,
  itemId,
  onUnlocked,
}: {
  data: LockedPrices;
  vehicleId: string;
  itemId: string;
  onUnlocked: (unlockId: string | null) => void;
}) {
  const credits = useCredits();
  const unlock = useUnlockPrices(vehicleId, itemId, onUnlocked);
  const balance = credits.data?.balance ?? data.balance;
  const short = balance < data.cost || isNoCredits(unlock.error);
  // Asleep without tokens, tired when short, happy when tokens arrive.
  const { mood } = useRobiMood(data.cost);
  const title = mood === "sleeping" ? tr("credits.robi.sleeping.title") : mood === "tired" ? tr("credits.robi.tired.title") : tr("credits.locked.title");
  return (
    <>
      <RobotGuide mood={mood} title={title}>
        {tr("credits.locked.text", { car: data.car, cost: tokens(data.cost) })}
      </RobotGuide>
      {short ? (
        <NoCreditsCard
          robot={false}
          needed={data.cost}
          onEarned={(c) => {
            if (c.balance >= data.cost) unlock.reset();
          }}
        />
      ) : (
        <View style={{ gap: space.sm }}>
          <Button
            label={tr("credits.locked.unlock")}
            icon="pricetags-outline"
            cost={data.cost}
            loading={unlock.isPending}
            onPress={() => unlock.mutate()}
          />
          <Txt variant="caption" tone="muted" style={{ textAlign: "center" }}>
            {tr("credits.locked.balance", { balance: tokens(balance) })}
          </Txt>
          {unlock.error ? (
            <Txt tone="danger" accessibilityLiveRegion="polite">
              {unlock.error.message}
            </Txt>
          ) : null}
        </View>
      )}
    </>
  );
}

function ItemScreen({ vehicleId, itemId }: { vehicleId: string; itemId: string }) {
  const t = useTheme();
  // The click ("Voir les prix") that paid for the prices shown; none when the screen opens.
  const [unlockId, setUnlockId] = useState<string | null>(null);
  const prices = usePartPrices(vehicleId, itemId, unlockId);
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  // "ask": not asked yet, explain first; "locating": permission given; "denied": refused.
  const [location, setLocation] = useState<"ask" | "locating" | "denied" | "blocked">("ask");
  const garages = useGarages(coords);
  // RobiCar's partner garages come first, with their offer (nearest first once located).
  const partners = usePartners(coords);
  const topPartners = partners.data?.garages.slice(0, 2) ?? [];

  async function locate() {
    setLocation("locating");
    try {
      const pos =
        (await Location.getLastKnownPositionAsync()) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      if (pos) setCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude });
      else setLocation("denied");
    } catch {
      setLocation("denied");
    }
  }

  async function askLocation() {
    const res = await Location.requestForegroundPermissionsAsync().catch(() => null);
    if (res?.status === "granted") return locate();
    setLocation(res && !res.canAskAgain ? "blocked" : "denied");
  }

  // Already allowed earlier: no need to ask again, locate straight away.
  useEffect(() => {
    Location.getForegroundPermissionsAsync()
      .then((p) => {
        if (p.status === "granted") void locate();
      })
      .catch(() => {});
  }, []);

  if (!prices.data && prices.error) {
    return (
      <Screen>
        <RobotGuide mood="alert" title={tr("common.connectionTitle")} action={{ label: tr("common.retry"), onPress: () => void prices.refetch() }}>
          {tr("parts.loadError")}
        </RobotGuide>
      </Screen>
    );
  }
  if (prices.isLoading || !prices.data) {
    return (
      <Screen>
        <Skeleton height={90} />
        <Skeleton height={200} />
      </Screen>
    );
  }
  const { item, car } = prices.data;
  const make = car.split(" ")[0] ?? "";
  const query = `garage ${GARAGE_QUERY[item.category] ?? "mécanique"} ${make}`.trim();

  return (
    <Screen>
      <Stack.Screen options={{ title: item.name }} />

      <View style={{ flexDirection: "row", gap: space.md, alignItems: "center" }}>
        <View style={{ width: 52, height: 52, borderRadius: radius.md, backgroundColor: t.primarySoft, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name={CATEGORY_ICON[item.category] ?? "build-outline"} size={26} color={t.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt variant="title">{item.name}</Txt>
          <Txt tone="muted">{car}</Txt>
        </View>
      </View>

      {prices.data.status === "LOCKED" ? (
        <LockedCard data={prices.data} vehicleId={vehicleId} itemId={itemId} onUnlocked={setUnlockId} />
      ) : (
        <>
          {prices.data.status === "PENDING" ? (
            <RobotGuide mood="thinking" title={tr("parts.search.title")}>
              <PriceSearchSteps car={car} since={prices.data.updatedAt} />
            </RobotGuide>
          ) : (
            <RobotGuide mood="happy" compact>
              {tr("parts.intro")}
            </RobotGuide>
          )}

          <SectionTitle>{tr("parts.section.parts")}</SectionTitle>
          <Offers data={prices.data} icon={CATEGORY_ICON[item.category] ?? "build-outline"} />
        </>
      )}

      <SectionTitle>{tr("parts.section.where")}</SectionTitle>
      {topPartners.length > 0 ? (
        <>
          <Txt variant="bodyStrong">{tr("partners.nearYou")}</Txt>
          {topPartners.map((g) => (
            <PartnerCard key={g.id} g={g} />
          ))}
          {(partners.data?.garages.length ?? 0) > topPartners.length ? (
            <Button label={tr("partners.seeAll")} icon="ribbon-outline" variant="ghost" size="md" onPress={() => router.push("/partners" as Href)} />
          ) : null}
        </>
      ) : null}
      <Button label={tr("parts.garages.openMaps")} icon="map-outline" onPress={() => Linking.openURL(mapsSearchUrl(query))} />
      <Txt variant="caption" tone="muted">
        {tr("parts.garages.mapsHint", { query })}
      </Txt>

      {location === "ask" && !coords ? (
        <Card style={{ gap: space.md }}>
          <View style={{ flexDirection: "row", gap: space.md, alignItems: "flex-start" }}>
            <Ionicons name="location-outline" size={22} color={t.primary} />
            <Txt style={{ flex: 1 }}>
              {tr("parts.location.ask")}
            </Txt>
          </View>
          <Button label={tr("parts.location.use")} icon="locate-outline" variant="secondary" size="md" onPress={() => void askLocation()} />
        </Card>
      ) : location === "denied" || location === "blocked" ? (
        <Card style={{ gap: space.md }}>
          <Txt tone="muted">
            {tr("parts.location.denied")}
          </Txt>
          {location === "blocked" ? (
            <Button label={tr("parts.location.openSettings")} icon="settings-outline" variant="ghost" size="md" onPress={() => void Linking.openSettings()} />
          ) : (
            <Button label={tr("common.retry")} icon="refresh" variant="ghost" size="md" onPress={() => void askLocation()} />
          )}
        </Card>
      ) : garages.error ? (
        <Card style={{ gap: space.md }}>
          <Txt tone="muted">{tr("parts.garages.error")}</Txt>
          <Button label={tr("common.retry")} icon="refresh" variant="ghost" size="md" onPress={() => void garages.refetch()} />
        </Card>
      ) : !coords || garages.isLoading ? (
        <Skeleton height={120} />
      ) : garages.data && garages.data.garages.length > 0 ? (
        <>
          <SectionTitle>{tr("parts.garages.nearby")}</SectionTitle>
          <Card padded={false}>
            {garages.data.garages.slice(0, 8).map((g, i) => (
              <GarageRow key={g.id} g={g} first={i === 0} />
            ))}
          </Card>
          <Txt variant="micro" tone="muted">
            {tr("parts.garages.osmCredit")}
          </Txt>
        </>
      ) : (
        <Card>
          <Txt tone="muted">{tr("parts.garages.none")}</Txt>
        </Card>
      )}
    </Screen>
  );
}

export default function MaintenanceItemScreen() {
  const { vehicleId, itemId } = useLocalSearchParams<{ vehicleId: string; itemId: string }>();
  return <RequireAuth>{vehicleId && itemId ? <ItemScreen vehicleId={vehicleId} itemId={itemId} /> : null}</RequireAuth>;
}
