import { Ionicons } from "@expo/vector-icons";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { lazy, Suspense, useState, type ComponentProps } from "react";
import { Alert, Linking, Pressable, View } from "react-native";
import { HistorySection } from "@/components/HistorySection";
import { OilLogCard } from "@/components/OilLogCard";
import { MaintenanceSection } from "@/components/MaintenanceSection";
import { cleanHints, OwnerHintsFields, prefillHints } from "@/components/OwnerHintsFields";
import { FuelSection } from "@/components/Fuel";
import { RequireAuth } from "@/components/RequireAuth";
import { RobotGuide } from "@/components/Robot";
import { useRobi } from "@/components/RobiToast";
import { NoCreditsCard, tokens, useRobiMood } from "@/components/Tokens";
import { Appear, Button, Card, Pill, Row, Screen, ScrollTabs, SectionTitle, Skeleton, Steps, Txt, IconTile, sunk } from "@/components/ui";
import { dirIcon, t as tr, tp, type TKey } from "@/i18n";
import { isNoCredits } from "@/lib/api";
import { useCredits } from "@/lib/credits";
import { tnd, vehicleTitle } from "@/lib/format";
import { useListing } from "@/lib/listings";
import { space, useTheme } from "@/lib/theme";
import type { Car3D as Car3DComponent } from "@/components/Car3D";
import { PhotoGallery } from "@/components/PhotoGallery";
import type { Maintenance, OwnerHints, Vehicle } from "@/lib/types";
import { useDeleteVehicle, useMaintenance, useResearchAgain, useSetFuel, useVehicle } from "@/lib/vehicles";

/**
 * The 3D viewer (three.js, a quarter of the app) is loaded when a car is
 * opened, not at start-up: the app starts faster, also on a slow connection.
 */
const Car3D = lazy(() =>
  import("@/components/Car3D").then(
    (m) => ({ default: m.Car3D }),
    () => ({ default: CarPlaceholder }),
  ),
);

/** The car's colour, if the 3D viewer could not be downloaded (very slow connection). */
function CarPlaceholder({ color, height = 280 }: ComponentProps<typeof Car3DComponent>) {
  const t = useTheme();
  return (
    <View style={{ height, alignItems: "center", justifyContent: "center", gap: space.sm, backgroundColor: t.surface2 }}>
      <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: color, borderWidth: 2, borderColor: t.border }} />
      <Ionicons name="car-sport" size={28} color={t.muted} />
    </View>
  );
}

/** What Robi recognised (make, model, generation), never the owner's nickname for the car. */
const identifiedAs = (v: Vehicle) => {
  const p = v.profile;
  const name = [p?.make, p?.model, p?.generation].filter(Boolean).join(" ");
  return name || vehicleTitle(v);
};

type Tab = "entretien" | "conso" | "carnet" | "historique" | "fiche" | "reglages";
const TABS: readonly Tab[] = ["entretien", "conso", "carnet", "historique", "fiche", "reglages"];
const asTab = (s: string | undefined): Tab | undefined => TABS.find((x) => x === s);
const CONFIDENCE: Record<"high" | "medium" | "low", TKey> = {
  high: "vehicle.specs.confidence.high",
  medium: "vehicle.specs.confidence.medium",
  low: "vehicle.specs.confidence.low",
};

/** Fuel values saved by the app ("Essence", "Diesel"...), shown in the owner's language. */
const FUEL: Record<string, TKey> = {
  Essence: "vehicle.fuel.essence",
  Diesel: "vehicle.fuel.diesel",
  Hybride: "vehicle.fuel.hybride",
  Électrique: "vehicle.fuel.electrique",
  GPL: "vehicle.fuel.gpl",
};
const fuelLabel = (fuel: string) => (Object.prototype.hasOwnProperty.call(FUEL, fuel) ? tr(FUEL[fuel]) : fuel);

/** What Robi says on this car, depending on where the analysis stands. */
/**
 * Robi asks "essence ou diesel ?" when it could not find it: spark plugs,
 * fuel filter, glow plugs and many parts depend on it.
 */
function FuelQuestion({ v, onOther }: { v: Vehicle; onOther: () => void }) {
  const setFuel = useSetFuel(v.id);
  const credits = useCredits();
  const cost = credits.data?.prices.vehicleAnalysis ?? 0;
  const robi = useRobi();
  const { mood } = useRobiMood(cost, "thinking");
  const short = isNoCredits(setFuel.error) || (credits.data !== undefined && credits.data.balance < cost);
  function answer(fuel: string) {
    setFuel.mutate(fuel, {
      onSuccess: () =>
        robi.say(tr("vehicle.fuel.saved", { fuel: fuelLabel(fuel).toLowerCase() }), {
          title: tr("vehicle.noted"),
          mood: "celebrate",
        }),
    });
  }
  return (
    <RobotGuide mood={mood} title={tr("vehicle.fuel.title")}>
      <View style={{ gap: space.md, marginTop: 4 }}>
        <Txt variant="caption" tone="muted">
          {tr("vehicle.fuel.intro")}
        </Txt>
        <View style={{ flexDirection: "row", gap: space.sm }}>
          <View style={{ flex: 1 }}>
            <Button label={tr("vehicle.fuel.essence")} variant="secondary" size="md" cost={cost || undefined} loading={setFuel.isPending && setFuel.variables === "Essence"} disabled={setFuel.isPending} onPress={() => answer("Essence")} />
          </View>
          <View style={{ flex: 1 }}>
            <Button label={tr("vehicle.fuel.diesel")} variant="secondary" size="md" cost={cost || undefined} loading={setFuel.isPending && setFuel.variables === "Diesel"} disabled={setFuel.isPending} onPress={() => answer("Diesel")} />
          </View>
        </View>
        {cost > 0 ? (
          <Txt variant="caption" tone="muted" style={{ textAlign: "center" }}>
            {tr("credits.fuel.cost", { cost: tokens(cost) })}
          </Txt>
        ) : null}
        <Button label={tr("vehicle.fuel.other")} variant="ghost" size="md" onPress={onOther} />
        {short ? (
          <NoCreditsCard
            robot={false}
            needed={cost}
            onEarned={(c) => {
              if (c.balance >= cost) setFuel.reset();
            }}
          />
        ) : setFuel.error ? (
          <Txt tone="danger">{setFuel.error.message}</Txt>
        ) : null}
      </View>
    </RobotGuide>
  );
}

function Guide({ v, m, onFix }: { v: Vehicle; m: Maintenance | undefined; onFix: () => void }) {
  const searching3d = v.model3d?.kind === "procedural" && v.model3d.searching === true;
  const planPending = !m || m.status === "PENDING";
  const overdue = m?.items.filter((i) => i.status === "overdue").length ?? 0;
  const soon = m?.items.filter((i) => i.status === "soon").length ?? 0;

  if (v.status === "FAILED") {
    return (
      <RobotGuide mood="alert" title={tr("vehicle.guide.failedTitle")} action={{ label: tr("vehicle.guide.failedAction"), onPress: onFix }}>
        {tr("vehicle.guide.failedText")}
      </RobotGuide>
    );
  }
  if (v.status === "PENDING" || searching3d || (v.status === "READY" && planPending)) {
    return (
      <RobotGuide mood="thinking" title={tr("vehicle.guide.analyzingTitle")}>
        <View style={{ marginTop: space.sm }}>
          <Steps
            steps={[
              { label: tr("vehicle.guide.stepIdentification"), state: v.status === "READY" ? "done" : "active" },
              { label: tr("vehicle.guide.stepModel"), state: v.status !== "READY" ? "todo" : searching3d ? "active" : "done" },
              { label: tr("vehicle.guide.stepPlan"), state: v.status !== "READY" ? "todo" : planPending ? "active" : "done" },
            ]}
          />
        </View>
      </RobotGuide>
    );
  }
  if (!v.fuel) return <FuelQuestion v={v} onOther={onFix} />;
  if (v.mileageKm === null) {
    return (
      <RobotGuide mood="happy" title={tr("vehicle.guide.readyTitle")}>
        {tr("vehicle.guide.readyText")}
      </RobotGuide>
    );
  }
  if (overdue > 0) {
    return (
      <RobotGuide mood="alert" title={tp("vehicle.guide.overdueTitle", overdue)} compact>
        {tr("vehicle.guide.overdueText")}
      </RobotGuide>
    );
  }
  return (
    <RobotGuide mood="happy" compact>
      {soon > 0 ? tp("vehicle.guide.soon", soon) : tr("vehicle.guide.upToDate")}
    </RobotGuide>
  );
}

function Specs({ v }: { v: Vehicle }) {
  const p = v.profile!;
  const e = p.engine;
  const check = p.ownerDataCheck;
  return (
    <View style={{ gap: space.lg }}>
      {check?.status === "conflict" && (
        <Card tone="danger">
          <Txt variant="bodyStrong" tone="danger">
            {tr("vehicle.specs.conflictTitle")}
          </Txt>
          <Txt tone="muted">{check.explanation || tr("vehicle.specs.conflictHint")}</Txt>
        </Card>
      )}
      <Card>
        <Txt>{p.summary}</Txt>
        <Pill label={tr(CONFIDENCE[p.confidence])} tone={p.confidence === "high" ? "success" : "warning"} icon="shield-checkmark" />
      </Card>
      <SectionTitle>{tr("vehicle.specs.identity")}</SectionTitle>
      <Card style={{ gap: 0 }}>
        <Row label={tr("vehicle.specs.make")} value={p.make} />
        <Row label={tr("vehicle.specs.model")} value={p.model} />
        <Row label={tr("vehicle.specs.generation")} value={p.generation} />
        <Row label={tr("vehicle.specs.version")} value={p.bodyVariant && p.bodyVariant !== "standard" ? p.bodyVariant : tr("vehicle.specs.standard")} />
        <Row label={tr("vehicle.specs.trim")} value={p.trim} />
        <Row label={tr("vehicle.specs.modelYear")} value={p.modelYear} />
        <Row label={tr("vehicle.specs.bodyType")} value={p.bodyType} />
        <Row label={tr("vehicle.specs.doors")} value={p.doors} />
        <Row label={tr("vehicle.specs.seats")} value={p.seats} />
        {v.manual ? <Row label={tr("vehicle.specs.addedHow")} value={tr("vehicle.specs.noCard")} /> : <Row label={tr("vehicle.specs.vin")} value={v.vin} />}
      </Card>
      <SectionTitle>{tr("vehicle.specs.mechanics")}</SectionTitle>
      <Card style={{ gap: 0 }}>
        <Row label={tr("vehicle.specs.engine")} value={e.description} />
        <Row label={tr("vehicle.specs.displacement")} value={e.displacementL ? `${e.displacementL.toFixed(1)} L` : null} />
        <Row label={tr("vehicle.specs.cylinders")} value={e.cylinders} />
        <Row label={tr("vehicle.specs.power")} value={e.powerHp ? tr("vehicle.specs.powerHp", { hp: e.powerHp }) : null} />
        <Row label={tr("vehicle.specs.fuel")} value={fuelLabel(v.fuel ?? e.fuelType ?? tr("vehicle.specs.toFill"))} />
        <Row label={tr("vehicle.specs.gearbox")} value={p.transmission} />
        <Row label={tr("vehicle.specs.drivetrain")} value={p.drivetrain} />
        <Row label={tr("vehicle.specs.manufacturer")} value={p.manufacturer} />
        <Row label={tr("vehicle.specs.plantCountry")} value={p.plantCountry} />
      </Card>
      {p.sources.length > 0 && (
        <>
          <SectionTitle>{tr("vehicle.specs.sources")}</SectionTitle>
          <Card>
            {p.sources.slice(0, 6).map((url) => (
              <Txt key={url} variant="caption" tone="primary" numberOfLines={1} onPress={() => Linking.openURL(url)}>
                {url}
              </Txt>
            ))}
          </Card>
        </>
      )}
    </View>
  );
}

function Settings({ v, onDeleted, startOpen }: { v: Vehicle; onDeleted: () => void; startOpen: boolean }) {
  const research = useResearchAgain(v.id);
  const credits = useCredits();
  const researchCost = credits.data?.prices.vehicleAnalysis ?? 0;
  const remove = useDeleteVehicle();
  const robi = useRobi();
  // Opened by "Ce n'est pas ma voiture ?": filled in with what is already known.
  const [editing, setEditing] = useState(startOpen);
  const [hints, setHints] = useState<OwnerHints>(() => prefillHints(v));

  function confirmDelete() {
    Alert.alert(tr("vehicle.settings.deleteTitle"), tr("vehicle.settings.deleteMessage"), [
      { text: tr("common.cancel"), style: "cancel" },
      {
        text: tr("common.delete"),
        style: "destructive",
        onPress: () =>
          remove.mutate(v.id, {
            onSuccess: () => {
              robi.say(tr("vehicle.settings.deleted"));
              onDeleted();
            },
            onError: (err) => Alert.alert(tr("vehicle.settings.deleteFailed"), err.message),
          }),
      },
    ]);
  }

  return (
    <View style={{ gap: space.lg }}>
      <SectionTitle>{tr("vehicle.settings.identification")}</SectionTitle>
      <Card style={{ gap: space.lg }}>
        {!editing ? (
          <>
            <Txt tone="muted">
              {v.profile
                ? v.profile.modelYear
                  ? tr("vehicle.settings.identifiedYear", { car: identifiedAs(v), year: v.profile.modelYear })
                  : tr("vehicle.settings.identified", { car: identifiedAs(v) })
                : tr("vehicle.settings.notIdentified")}{" "}
              {tr("vehicle.settings.notYourCarHint")}
            </Txt>
            <Button
              label={tr("vehicle.settings.notMyCar")}
              icon="create-outline"
              variant="secondary"
              onPress={() => {
                setHints(prefillHints(v));
                setEditing(true);
              }}
            />
          </>
        ) : (
          <>
            <Txt tone="muted">
              {tr("vehicle.settings.editIntro")}
            </Txt>
            <OwnerHintsFields value={hints} onChange={setHints} />
            <Button
              label={tr("vehicle.settings.researchAgain")}
              icon="refresh"
              cost={researchCost || undefined}
              disabled={v.status === "PENDING" || !hints.make}
              loading={research.isPending}
              onPress={() =>
                research.mutate(cleanHints(hints), {
                  onSuccess: () => {
                    setEditing(false);
                    robi.say(tr("vehicle.settings.researchStarted"), { title: tr("vehicle.settings.letsGo"), mood: "thinking" });
                  },
                })
              }
            />
            {researchCost > 0 ? (
              <Txt variant="caption" tone="muted" style={{ textAlign: "center" }}>
                {tr("credits.research.cost", { cost: tokens(researchCost) })}
              </Txt>
            ) : null}
            <Button label={tr("common.cancel")} variant="ghost" size="md" onPress={() => setEditing(false)} />
          </>
        )}
        {isNoCredits(research.error) ? (
          <NoCreditsCard
            needed={researchCost}
            onEarned={(c) => {
              if (c.balance >= researchCost) research.reset();
            }}
          />
        ) : research.error ? (
          <Txt tone="danger" accessibilityLiveRegion="polite">
            {tr("vehicle.settings.researchFailed", { message: research.error.message })}
          </Txt>
        ) : research.isSuccess ? (
          <Txt tone="success" accessibilityLiveRegion="polite">
            {tr("vehicle.settings.researchSuccess")}
          </Txt>
        ) : null}
      </Card>

      <Button label={tr("vehicle.settings.deleteCar")} icon="trash-outline" variant="danger" onPress={confirmDelete} loading={remove.isPending} />
    </View>
  );
}

/** "Vendre ma voiture": Robi estimates the price, compares, writes the ad. */
function SellEntry({ vehicleId }: { vehicleId: string }) {
  const t = useTheme();
  const listing = useListing(vehicleId);
  const l = listing.data;
  const status =
    l?.status === "PUBLISHED"
      ? tr("sell.entry.onSale", { price: l.priceTnd ? tnd(l.priceTnd) : "" })
      : l?.status === "SOLD"
        ? tr("sell.entry.sold")
        : l
          ? tr("sell.entry.draft")
          : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[tr("sell.entry.title"), status ?? tr("sell.entry.text")].join(". ")}
      onPress={() => router.push({ pathname: "/sell/[vehicleId]", params: { vehicleId } })}
    >
      {({ pressed }) => (
        <Card tone={l?.status === "PUBLISHED" ? "success" : "primary"} style={[{ flexDirection: "row", alignItems: "center", gap: space.md }, sunk(pressed)]}>
          <IconTile icon={l?.status === "PUBLISHED" ? "radio-button-on" : "pricetags"} tone={l?.status === "PUBLISHED" ? "success" : "card"} size={48} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt variant="heading">{tr("sell.entry.title")}</Txt>
            <Txt variant="caption" tone={l?.status === "PUBLISHED" ? "success" : "muted"}>
              {status ?? tr("sell.entry.text")}
            </Txt>
          </View>
          <Ionicons name={dirIcon("chevron-forward")} size={22} color={l?.status === "PUBLISHED" ? t.success : t.primary} />
        </Card>
      )}
    </Pressable>
  );
}

function Dashboard({ id, openTab }: { id: string; openTab?: Tab }) {
  const { data: v, isLoading, error, refetch } = useVehicle(id);
  const maintenance = useMaintenance(id, v?.status === "READY");
  const [tab, setTab] = useState<Tab>(openTab ?? "entretien");
  // A link (the home-screen widget's shortcuts) can ask for a tab, also when the screen is already open.
  const [askedTab, setAskedTab] = useState(openTab);
  if (openTab !== askedTab) {
    setAskedTab(openTab);
    if (openTab) setTab(openTab);
  }
  const [fixRequested, setFixRequested] = useState(false);

  if (!v && error) {
    return (
      <Screen>
        <RobotGuide mood="alert" title={tr("common.connectionTitle")} action={{ label: tr("common.retry"), onPress: () => void refetch() }}>
          {tr("vehicle.loadError")}
        </RobotGuide>
      </Screen>
    );
  }
  if (isLoading || !v) {
    return (
      <Screen>
        <Skeleton height={260} />
        <Skeleton height={28} width="60%" />
        <Skeleton height={90} />
      </Screen>
    );
  }

  const p = v.profile;
  const credit = v.model3d?.kind === "glb" || v.model3d?.kind === "sketchfab" ? v.model3d.credit : null;

  return (
    <Screen>
      <Stack.Screen options={{ title: vehicleTitle(v) }} />

      <Card padded={false} style={{ overflow: "hidden" }}>
        {v.model3d?.kind === "photos" ? (
          // Real photos need no 3D engine: shown at once, without downloading three.js first.
          <PhotoGallery photos={v.model3d.photos} height={260} />
        ) : (
          <Suspense fallback={<Skeleton height={260} />}>
            <Car3D model3d={v.model3d} color={v.color} height={260} />
          </Suspense>
        )}
      </Card>
      {credit ? (
        <Txt variant="micro" tone="muted" onPress={() => Linking.openURL(credit.url)}>
          {tr("vehicle.model3dCredit", { title: credit.title, author: credit.author })}
          {credit.license ? ` (${credit.license})` : ""}
        </Txt>
      ) : null}

      <View style={{ gap: space.sm }}>
        <Txt variant="title">{vehicleTitle(v)}</Txt>
        {p ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
            {p.modelYear ? <Pill label={String(p.modelYear)} icon="calendar" /> : null}
            {v.fuel ? <Pill label={fuelLabel(v.fuel)} icon={v.fuel === "Électrique" ? "flash" : "water"} tone="primary" /> : <Pill label={tr("vehicle.fuelToFill")} icon="help-circle" tone="warning" />}
            <Pill label={p.bodyVariant && p.bodyVariant !== "standard" ? p.bodyVariant : tr("vehicle.standardVersion")} icon="car-sport" />
          </View>
        ) : null}
      </View>

      <Guide
        v={v}
        m={maintenance.data}
        onFix={() => {
          setFixRequested(true);
          setTab("reglages");
        }}
      />

      {v.status === "READY" ? <SellEntry vehicleId={v.id} /> : null}

      <ScrollTabs<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: "entretien", label: tr("vehicle.tabs.entretien"), icon: "construct-outline" },
          { value: "conso", label: tr("fuel.tab"), icon: "speedometer-outline" },
          { value: "carnet", label: tr("vehicle.tabs.carnet"), icon: "water-outline" },
          { value: "historique", label: tr("vehicle.tabs.historique"), icon: "time-outline" },
          { value: "fiche", label: tr("vehicle.tabs.fiche"), icon: "document-text-outline" },
          { value: "reglages", label: tr("vehicle.tabs.reglages"), icon: "options-outline" },
        ]}
      />

      <Appear key={tab} style={{ gap: space.lg }}>
      {tab === "entretien" &&
        (v.status === "READY" ? (
          <MaintenanceSection
            vehicleId={v.id}
            mileageKm={v.mileageKm}
            data={maintenance.data}
            loading={maintenance.isLoading}
            error={maintenance.error}
            onRetry={() => void maintenance.refetch()}
          />
        ) : (
          <Card>
            <Txt tone="muted">{tr("vehicle.planAfterIdentification")}</Txt>
          </Card>
        ))}
      {tab === "carnet" && (
        <View style={{ gap: space.lg }}>
          <RobotGuide mood="happy" compact>
            {tr("vehicle.carnetIntro")}
          </RobotGuide>
          <OilLogCard vehicleId={v.id} mileageKm={v.mileageKm} />
        </View>
      )}
      {tab === "conso" && <FuelSection vehicleId={v.id} />}
      {tab === "historique" && <HistorySection vehicleId={v.id} mileageKm={v.mileageKm} />}
      {tab === "fiche" &&
        (v.status === "READY" && p ? (
          <Specs v={v} />
        ) : (
          <Card>
            <Txt tone="muted">{tr("vehicle.specsAfterAnalysis")}</Txt>
          </Card>
        ))}
      {tab === "reglages" && <Settings v={v} startOpen={fixRequested || v.status === "FAILED"} onDeleted={() => router.back()} />}
      </Appear>
      <View style={{ height: space.sm }} />
    </Screen>
  );
}

export default function VehicleScreen() {
  const { id, tab } = useLocalSearchParams<{ id: string; tab?: string }>();
  return <RequireAuth>{id ? <Dashboard id={id} openTab={asTab(tab)} /> : null}</RequireAuth>;
}
