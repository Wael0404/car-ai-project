import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { RequireAuth } from "@/components/RequireAuth";
import { useRobi } from "@/components/RobiToast";
import { RobotGuide } from "@/components/Robot";
import { CITIES, cityLabel, EstimateCard, ListingDetailView, MarketCardView, PhotoSlots, PriceTagBadge, priceTagOf } from "@/components/Sell";
import { EquipmentPicker, GearboxPicker, gearboxFromText, hasGearboxChoice, type CarTraits } from "@/components/Equipment";
import { NoCreditsCard, tokens, useRobiMood } from "@/components/Tokens";
import { SelectField } from "@/components/SelectField";
import { Button, Card, Field, Pill, Segmented, Skeleton, Txt } from "@/components/ui";
import { dirIcon, t as tr, type TKey } from "@/i18n";
import { ApiError, isNoCredits } from "@/lib/api";
import { useCredits } from "@/lib/credits";
import { dateLongFr, tnd, vehicleTitle } from "@/lib/format";
import {
  normalizePhone,
  phoneDisplay,
  useDeleteListing,
  useEstimate,
  useListing,
  useMarketListing,
  useMarkSold,
  usePublish,
  useSaveListing,
  useUnpublish,
  useWriteAd,
} from "@/lib/listings";
import { radius, space, useTheme } from "@/lib/theme";
import type { CarCondition, EquipmentKey, Gearbox, MyListing, Vehicle } from "@/lib/types";
import { useVehicle } from "@/lib/vehicles";
import { Backdrop, GameBackground } from "@/components/game";

const STEPS: TKey[] = ["sell.steps.price", "sell.steps.photos", "sell.steps.ad", "sell.steps.publish"];
const CONDITIONS: { value: CarCondition; icon: "star" | "thumbs-up" | "hand-left" | "construct" }[] = [
  { value: "excellent", icon: "star" },
  { value: "good", icon: "thumbs-up" },
  { value: "fair", icon: "hand-left" },
  { value: "needs_work", icon: "construct" },
];

/** Year of the car: first registration, else the model year. */
function yearOf(v: Vehicle): number | null {
  const m = v.declared.firstRegistration?.match(/(\d{4})/);
  return m ? Number(m[1]) : (v.profile?.modelYear ?? null);
}

const hasFront = (l: MyListing | null) => !!l?.photos.some((p) => p.slot === "front");
const photosOk = (l: MyListing | null) => !!l && l.photos.length >= l.minPhotos && hasFront(l);

/** Where to resume a draft: the first step not done yet. */
function firstOpenStep(l: MyListing | null): number {
  if (!l || l.estimateStatus === "NONE") return 0;
  if (!photosOk(l)) return 1;
  if (l.missing.length > 0) return 2;
  return 3;
}

function Progress({ step }: { step: number }) {
  const t = useTheme();
  const params = { step: step + 1, total: STEPS.length, name: tr(STEPS[step]!) };
  return (
    <View style={{ gap: space.sm }} accessibilityLabel={tr("sell.progress", params)}>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {STEPS.map((s, i) => (
          <View key={s} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i <= step ? t.primary : t.border }} />
        ))}
      </View>
      <Txt variant="caption" tone="muted">
        {tr("sell.progress", params)}
      </Txt>
    </View>
  );
}

/** Bottom bar of the wizard: main action, then "Retour". */
function BottomBar({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <View style={{ padding: space.lg, gap: space.sm, borderTopWidth: 2, borderTopColor: t.border, backgroundColor: t.card }}>{children}</View>;
}

/* ------------------------------ Step 1: price ------------------------------ */

function StepPrice({ v, l, onNext }: { v: Vehicle; l: MyListing | null; onNext: () => void }) {
  const credits = useCredits();
  const cost = credits.data?.prices.carEstimate ?? 0;
  const estimate = useEstimate(v.id);
  const save = useSaveListing(v.id);
  const [mileage, setMileage] = useState(() => String(l?.mileageKm ?? v.mileageKm ?? ""));
  const [condition, setCondition] = useState<CarCondition>(l?.condition ?? "good");
  const [city, setCity] = useState(l?.city ?? "");
  const [extras, setExtras] = useState(l?.extras ?? "");
  const traits: CarTraits = { year: yearOf(v), fuel: v.fuel, bodyType: v.profile?.bodyType ?? null };
  // The gearbox the VIN research found, until the owner says otherwise.
  const [gearbox, setGearbox] = useState<Gearbox | null>(() => l?.gearbox ?? gearboxFromText(v.profile?.transmission));
  const [equipment, setEquipment] = useState<EquipmentKey[]>(() => l?.equipment ?? []);
  const km = Number(mileage.replace(/\D/g, ""));
  const kmOk = mileage.trim() !== "" && km >= 0 && km <= 2_000_000;
  const pending = l?.estimateStatus === "PENDING" || estimate.isPending;
  const short = isNoCredits(estimate.error) || (credits.data !== undefined && credits.data.balance < cost);
  const { mood } = useRobiMood(cost, pending ? "thinking" : "happy");
  const details = {
    mileageKm: km,
    condition,
    city: city || undefined,
    extras: extras.trim() || undefined,
    gearbox: hasGearboxChoice(traits) ? gearbox : null,
    equipment,
  };
  const otherError = estimate.error && !isNoCredits(estimate.error) ? estimate.error.message : null;

  return (
    <>
      {pending ? (
        <RobotGuide mood="thinking" title={tr("sell.estimate.pendingTitle")}>
          {tr("sell.estimate.pendingText")}
        </RobotGuide>
      ) : l?.estimateStatus === "FAILED" ? (
        <RobotGuide mood="alert" title={tr("sell.estimate.failedTitle")}>
          {tr("sell.estimate.failedText")}
        </RobotGuide>
      ) : (
        <RobotGuide mood={mood} title={tr("sell.details.guideTitle")}>
          {tr("sell.details.guideText")}
        </RobotGuide>
      )}

      <Card style={{ gap: space.lg }}>
        <Field
          label={tr("sell.details.mileage")}
          icon="speedometer-outline"
          value={mileage}
          onChangeText={(s) => setMileage(s.replace(/[^\d\s]/g, ""))}
          keyboardType="number-pad"
          helper={tr("sell.details.mileageHint")}
          maxLength={9}
        />
        <View style={{ gap: space.sm }}>
          <Txt variant="bodyStrong">{tr("sell.details.condition")}</Txt>
          <Segmented<CarCondition>
            value={condition}
            onChange={setCondition}
            options={CONDITIONS.map((c) => ({ value: c.value, label: tr(`sell.condition.${c.value}` as TKey), icon: c.icon }))}
          />
        </View>
        <SelectField
          label={tr("sell.details.city")}
          icon="location-outline"
          value={city}
          options={CITIES.map((c) => c.fr)}
          optionLabel={cityLabel}
          onChange={setCity}
          placeholder={tr("sell.details.cityPlaceholder")}
        />
        {hasGearboxChoice(traits) ? <GearboxPicker value={gearbox} onChange={setGearbox} /> : null}
        <EquipmentPicker car={traits} value={equipment} onChange={setEquipment} />
        <Field
          label={tr("sell.details.extras")}
          icon="chatbox-ellipses-outline"
          value={extras}
          onChangeText={setExtras}
          placeholder={tr("sell.details.extrasPlaceholder")}
          multiline
          maxLength={300}
        />
      </Card>

      {short ? (
        <NoCreditsCard robot={false} needed={cost} onEarned={() => estimate.reset()} />
      ) : (
        <View style={{ gap: space.sm }}>
          <Button
            label={tr(l?.estimate ? "sell.estimate.again" : "sell.estimate.button")}
            icon="analytics-outline"
            variant={l?.estimate ? "secondary" : "primary"}
            cost={cost || undefined}
            loading={pending}
            disabled={!kmOk}
            onPress={() => estimate.mutate(details)}
          />
          {cost > 0 ? (
            <Txt variant="caption" tone="muted" style={{ textAlign: "center" }}>
              {tr("sell.estimate.cost", { cost: tokens(cost) })}
            </Txt>
          ) : null}
          {otherError ? (
            <Txt tone="danger" accessibilityLiveRegion="polite">
              {otherError}
            </Txt>
          ) : null}
        </View>
      )}

      {l?.estimate && !pending ? <EstimateCard estimate={l.estimate} year={yearOf(v)} mileageKm={l.mileageKm ?? (kmOk ? km : null)} price={l.priceTnd} /> : null}

      {/* The main action sits at the end of the results too. */}
      <Button
        label={tr("sell.toSale")}
        icon={dirIcon("arrow-forward")}
        variant={l?.estimate ? "primary" : "ghost"}
        disabled={!kmOk || save.isPending}
        loading={save.isPending}
        onPress={() => save.mutate(details, { onSuccess: onNext })}
      />
    </>
  );
}

/* ------------------------------ Step 2: photos ------------------------------ */

function StepPhotos({ v, l }: { v: Vehicle; l: MyListing | null }) {
  const count = l?.photos.length ?? 0;
  const min = l?.minPhotos ?? 4;
  return (
    <>
      <RobotGuide mood="happy" title={tr("sell.photos.guideTitle")}>
        {tr("sell.photos.guideText")}
      </RobotGuide>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Pill label={tr("sell.photos.count", { count, min })} tone={photosOk(l) ? "success" : "neutral"} icon={photosOk(l) ? "checkmark-circle" : "images-outline"} />
      </View>
      <PhotoSlots vehicleId={v.id} listing={l} />
      {count > 0 && !hasFront(l) ? (
        <Txt variant="caption" tone="warning">
          {tr("sell.photos.needFront")}
        </Txt>
      ) : null}
    </>
  );
}

/* --------------------------- Step 3: ad, price, phone --------------------------- */

function StepAd({ v, l, form, setForm }: { v: Vehicle; l: MyListing | null; form: AdForm; setForm: (f: AdForm) => void }) {
  const t = useTheme();
  const credits = useCredits();
  const cost = credits.data?.prices.carAd ?? 0;
  const write = useWriteAd(v.id);
  const [selfWrite, setSelfWrite] = useState(false);
  const pending = l?.adStatus === "PENDING" || write.isPending;
  const short = isNoCredits(write.error);
  const { mood } = useRobiMood(cost, "happy");
  const hasText = !!(form.title || form.description || l?.title);
  const price = Number(form.price.replace(/\D/g, "")) || null;
  const tag = priceTagOf(price, l?.estimate ?? null);
  const phoneOk = normalizePhone(form.phone) !== null;
  const e = l?.estimate;

  return (
    <>
      {pending ? (
        <RobotGuide mood="thinking" title={tr("sell.ad.pendingTitle")}>
          {tr("sell.ad.pendingText")}
        </RobotGuide>
      ) : l?.adStatus === "FAILED" ? (
        <RobotGuide mood="alert">{tr("sell.ad.failed")}</RobotGuide>
      ) : !hasText && !selfWrite ? (
        <RobotGuide mood={mood} title={tr("sell.ad.guideTitle")}>
          {tr("sell.ad.guideText")}
        </RobotGuide>
      ) : null}

      {short ? <NoCreditsCard robot={false} needed={cost} onEarned={() => write.reset()} /> : null}
      {write.error && !short ? (
        <Txt tone="danger" accessibilityLiveRegion="polite">
          {write.error.message}
        </Txt>
      ) : null}

      {!hasText && !selfWrite && !pending ? (
        <View style={{ gap: space.sm }}>
          <Button label={tr("sell.ad.write")} icon="sparkles-outline" cost={cost || undefined} onPress={() => write.mutate()} />
          {cost > 0 ? (
            <Txt variant="caption" tone="muted" style={{ textAlign: "center" }}>
              {tr("sell.ad.cost", { cost: tokens(cost) })}
            </Txt>
          ) : null}
          <Button label={tr("sell.ad.self")} variant="ghost" size="md" onPress={() => setSelfWrite(true)} />
        </View>
      ) : null}

      {(hasText || selfWrite) && !pending ? (
        <Card style={{ gap: space.md }}>
          <Field label={tr("sell.ad.titleLabel")} icon="text-outline" value={form.title} onChangeText={(s) => setForm({ ...form, title: s })} maxLength={100} />
          <Field
            label={tr("sell.ad.descriptionLabel")}
            value={form.description}
            onChangeText={(s) => setForm({ ...form, description: s })}
            multiline
            maxLength={4000}
            style={{ minHeight: 180, textAlignVertical: "top" }}
          />
          {l?.highlights.length ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
              {l.highlights.map((h) => (
                <Pill key={h} label={h} tone="primary" icon="checkmark-circle" />
              ))}
            </View>
          ) : null}
          <Button label={tr("sell.ad.rewrite")} icon="sparkles-outline" variant="secondary" size="md" cost={cost || undefined} onPress={() => write.mutate()} />
        </Card>
      ) : null}

      {l?.photoTips.length && !pending ? (
        <Card tone="primary" style={{ gap: space.sm }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
            <Ionicons name="bulb-outline" size={18} color={t.primary} />
            <Txt variant="bodyStrong">{tr("sell.ad.tipsTitle")}</Txt>
          </View>
          {l.photoTips.map((tip) => (
            <Txt key={tip} variant="caption" tone="muted">
              {`• ${tip}`}
            </Txt>
          ))}
        </Card>
      ) : null}

      <Card style={{ gap: space.md }}>
        <Txt variant="heading">{tr("sell.price.title")}</Txt>
        {e ? (
          <View style={{ flexDirection: "row", gap: space.sm }}>
            {(
              [
                ["sell.estimate.quick", e.quickSaleTnd],
                ["sell.estimate.typical", e.typicalTnd],
                ["sell.estimate.high", e.highTnd],
              ] as const
            ).map(([key, value]) => {
              const chosen = price === value;
              return (
                <Pressable
                  key={key}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: chosen }}
                  accessibilityLabel={`${tr(key)}, ${tnd(value)}`}
                  onPress={() => setForm({ ...form, price: String(value) })}
                  style={({ pressed }) => ({
                    flex: 1,
                    alignItems: "center",
                    gap: 2,
                    paddingVertical: space.sm,
                    paddingHorizontal: 4,
                    borderRadius: radius.md,
                    borderWidth: 1.5,
                    borderColor: chosen ? t.primary : t.border,
                    backgroundColor: chosen ? t.primarySoft : t.card,
                    opacity: pressed ? 0.75 : 1,
                  })}
                >
                  <Txt variant="micro" tone={chosen ? "primary" : "muted"} numberOfLines={1}>
                    {tr(key)}
                  </Txt>
                  <Txt variant="bodyStrong" tone={chosen ? "primary" : "default"} numberOfLines={1} adjustsFontSizeToFit style={{ fontVariant: ["tabular-nums"] }}>
                    {tnd(value)}
                  </Txt>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        <Field
          label={tr("sell.price.label")}
          icon="pricetag-outline"
          value={form.price}
          onChangeText={(s) => setForm({ ...form, price: s.replace(/[^\d]/g, "") })}
          keyboardType="number-pad"
          maxLength={8}
        />
        {tag ? (
          <View style={{ gap: 4 }}>
            <PriceTagBadge tag={tag} large />
            <Txt variant="caption" tone="muted">
              {tr(`sell.price.hint.${tag}` as TKey)}
            </Txt>
          </View>
        ) : null}
      </Card>

      <Card style={{ gap: space.md }}>
        <Txt variant="heading">{tr("sell.phone.title")}</Txt>
        <Field
          label={tr("sell.phone.label")}
          icon="call-outline"
          value={form.phone}
          onChangeText={(s) => setForm({ ...form, phone: s })}
          keyboardType="phone-pad"
          placeholder="22 123 456"
          maxLength={20}
          error={form.phone.trim() && !phoneOk ? tr("sell.phone.invalid") : null}
          helper={tr("sell.phone.hint")}
          autoComplete="tel"
          textContentType="telephoneNumber"
        />
      </Card>
    </>
  );
}

interface AdForm {
  title: string;
  description: string;
  price: string;
  phone: string;
}
const formOf = (l: MyListing | null): AdForm => ({
  title: l?.title ?? "",
  description: l?.description ?? "",
  price: l?.priceTnd ? String(l.priceTnd) : "",
  phone: l?.phone ? phoneDisplay(l.phone) : "",
});
const formReady = (f: AdForm) =>
  f.title.trim().length >= 5 && f.description.trim().length >= 30 && Number(f.price) >= 500 && normalizePhone(f.phone) !== null;

/** Test server only: what the owner typed is kept, the fields still empty or wrong get test values. */
function testAd(f: AdForm, l: MyListing | null) {
  const price = Number(f.price);
  return {
    title: f.title.trim().length >= 5 ? f.title.trim() : tr("sell.ad.testTitle"),
    description: f.description.trim().length >= 30 ? f.description.trim() : tr("sell.ad.testDescription"),
    priceTnd: price >= 500 ? price : (l?.estimate?.typicalTnd ?? 20_000),
    phone: normalizePhone(f.phone) !== null ? f.phone.trim() : "70000000",
  };
}

/* ------------------------------ Step 4: preview ------------------------------ */

function StepPreview({ l }: { l: MyListing }) {
  const preview = useMarketListing(l.id);
  const { refetch } = preview;
  // Always the latest text and photos.
  useEffect(() => {
    void refetch();
  }, [refetch]);
  return (
    <>
      <RobotGuide mood="happy" title={tr("sell.preview.title")}>
        {tr("sell.preview.text")}
      </RobotGuide>
      {l.missing.map((m) => (
        <Txt key={m} tone="warning">
          {`• ${tr(`sell.missing.${m}` as TKey, { min: l.minPhotos })}`}
        </Txt>
      ))}
      {preview.data ? <ListingDetailView data={preview.data} /> : <Skeleton height={320} />}
    </>
  );
}

/* --------------------------------- Managing --------------------------------- */

function Manage({ v, l, onEdit }: { v: Vehicle; l: MyListing; onEdit: () => void }) {
  const t = useTheme();
  const robi = useRobi();
  const sold = useMarkSold(v.id);
  const unpublish = useUnpublish(v.id);
  const publish = usePublish(v.id);
  const remove = useDeleteListing(v.id);
  const card = useMarketListing(l.id);
  const onSale = l.status === "PUBLISHED";

  function share() {
    void Share.share({
      message: tr("sell.share.message", {
        title: l.title ?? vehicleTitle(v),
        price: l.priceTnd ? tnd(l.priceTnd) : "",
        description: l.description ?? "",
        phone: l.phone ? phoneDisplay(l.phone) : "",
      }),
    });
  }

  return (
    <>
      <Card tone={onSale ? "success" : "default"} style={{ gap: space.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, flexWrap: "wrap" }}>
          <Pill
            label={tr(onSale ? "sell.manage.onSale" : l.status === "SOLD" ? "sell.manage.sold" : "sell.manage.draft")}
            tone={onSale ? "success" : l.status === "SOLD" ? "primary" : "neutral"}
            icon={onSale ? "radio-button-on" : l.status === "SOLD" ? "trophy" : "document-outline"}
          />
          {l.priceTag ? <PriceTagBadge tag={l.priceTag} /> : null}
        </View>
        {l.priceTnd ? (
          <Txt variant="display" style={{ fontVariant: ["tabular-nums"] }}>
            {tnd(l.priceTnd)}
          </Txt>
        ) : null}
        <View style={{ flexDirection: "row", gap: space.lg, flexWrap: "wrap" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Ionicons name="eye-outline" size={16} color={t.muted} />
            <Txt tone="muted">{String(l.views)}</Txt>
          </View>
          {l.status === "SOLD" && l.soldAt ? (
            <Txt tone="muted">{tr("sell.manage.soldOn", { date: dateLongFr(l.soldAt) })}</Txt>
          ) : l.publishedAt ? (
            <Txt tone="muted">{tr("sell.manage.since", { date: dateLongFr(l.publishedAt) })}</Txt>
          ) : null}
        </View>
      </Card>

      {card.data ? <MarketCardView item={card.data} onPress={() => router.push({ pathname: "/market/[id]", params: { id: l.id } })} /> : <Skeleton height={240} />}

      <View style={{ gap: space.sm }}>
        {onSale ? <Button label={tr("sell.manage.share")} icon="share-social-outline" onPress={share} /> : null}
        <Button label={tr("sell.manage.edit")} icon="create-outline" variant="secondary" onPress={onEdit} />
        {onSale ? (
          <Button
            label={tr("sell.manage.markSold")}
            icon="trophy-outline"
            variant="secondary"
            loading={sold.isPending}
            onPress={() =>
              sold.mutate(undefined, {
                onSuccess: () => {
                  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                  robi.say(tr("sell.manage.soldText"), { title: tr("sell.manage.soldTitle"), mood: "celebrate" });
                },
              })
            }
          />
        ) : (
          <Button label={tr("sell.manage.republish")} icon="refresh" variant="secondary" loading={publish.isPending} onPress={() => publish.mutate()} />
        )}
        {onSale ? (
          <Button label={tr("sell.manage.unpublish")} icon="pause-circle-outline" variant="ghost" loading={unpublish.isPending} onPress={() => unpublish.mutate()} />
        ) : null}
        <Button
          label={tr("sell.manage.delete")}
          icon="trash-outline"
          variant="danger"
          loading={remove.isPending}
          onPress={() =>
            Alert.alert(tr("sell.manage.delete"), tr("sell.manage.deleteConfirm"), [
              { text: tr("common.cancel"), style: "cancel" },
              { text: tr("sell.photos.delete"), style: "destructive", onPress: () => remove.mutate() },
            ])
          }
        />
        {publish.error ? <Txt tone="danger">{publish.error.message}</Txt> : null}
      </View>
    </>
  );
}

/* ---------------------------------- Screen ---------------------------------- */

function SellScreen({ vehicleId }: { vehicleId: string }) {
  const t = useTheme();
  const robi = useRobi();
  const vehicle = useVehicle(vehicleId);
  const listing = useListing(vehicleId);
  const save = useSaveListing(vehicleId);
  const publish = usePublish(vehicleId);
  const l = listing.data ?? null;
  const [step, setStep] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<AdForm>(formOf(null));
  // The ad text Robi (or the server) last gave: when it changes, the fields follow.
  const [syncedAd, setSyncedAd] = useState<string | null>(null);

  // Adjusting state while rendering, as React recommends for new data.
  if (listing.isSuccess && step === null) setStep(firstOpenStep(l));
  const serverAd = l ? `${l.title}|${l.description}|${l.priceTnd}|${l.phone}` : "";
  if (listing.isSuccess && serverAd !== syncedAd) {
    setSyncedAd(serverAd);
    setForm(formOf(l));
  }

  if (vehicle.isLoading || listing.isLoading || !vehicle.data || step === null) {
    return (
      <View style={{ flex: 1, backgroundColor: t.bg, padding: space.lg, gap: space.lg }}>
        <GameBackground />
        <Skeleton height={16} />
        <Skeleton height={110} />
        <Skeleton height={260} />
      </View>
    );
  }
  const v = vehicle.data;

  if (l && l.status !== "DRAFT" && !editing) {
    return (
      <Backdrop>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 }}>
          <Manage
            v={v}
            l={l}
            onEdit={() => {
              setEditing(true);
              setStep(2);
            }}
          />
        </ScrollView>
      </Backdrop>
    );
  }

  const adPayload = () => ({
    title: form.title.trim(),
    description: form.description.trim(),
    priceTnd: Number(form.price) || null,
    phone: form.phone.trim(),
  });
  const saveError = save.error instanceof ApiError ? save.error.message : null;

  return (
    <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: t.bg }}>
      <GameBackground />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
          <Progress step={step} />
          {step === 0 && <StepPrice v={v} l={l} onNext={() => setStep(1)} />}
          {step === 1 && <StepPhotos v={v} l={l} />}
          {step === 2 && <StepAd v={v} l={l} form={form} setForm={setForm} />}
          {step === 3 && l && <StepPreview l={l} />}
          {saveError ? (
            <Txt tone="danger" accessibilityLiveRegion="polite">
              {saveError}
            </Txt>
          ) : null}
        </ScrollView>

        {step > 0 ? (
          <BottomBar>
            {step === 1 &&
              (!photosOk(l) && l?.testMode ? (
                // Test server only: go on without photos.
                <Button label={tr("sell.photos.skipTest")} icon="play-skip-forward" variant="secondary" onPress={() => setStep(2)} />
              ) : (
                <Button label={tr("common.continue")} icon={dirIcon("arrow-forward")} disabled={!photosOk(l)} onPress={() => setStep(2)} />
              ))}
            {step === 2 &&
              (!formReady(form) && l?.testMode ? (
                // Test server only: fill what is missing with test values and go on.
                <Button
                  label={tr("sell.ad.skipTest")}
                  icon="play-skip-forward"
                  variant="secondary"
                  loading={save.isPending}
                  onPress={() => save.mutate(testAd(form, l), { onSuccess: () => setStep(3) })}
                />
              ) : (
                <Button
                  label={tr("common.continue")}
                  icon={dirIcon("arrow-forward")}
                  disabled={!formReady(form) || l?.adStatus === "PENDING"}
                  loading={save.isPending}
                  onPress={() => save.mutate(adPayload(), { onSuccess: () => setStep(3) })}
                />
              ))}
            {step === 3 && l && (
              <Button
                label={tr("sell.publish")}
                icon="rocket-outline"
                disabled={l.missing.length > 0}
                loading={publish.isPending}
                onPress={() =>
                  publish.mutate(undefined, {
                    onSuccess: () => {
                      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                      robi.say(tr("sell.published.text"), { title: tr("sell.published.title"), mood: "celebrate" });
                      setEditing(false);
                    },
                  })
                }
              />
            )}
            {publish.error && step === 3 ? <Txt tone="danger">{publish.error.message}</Txt> : null}
            <Button label={tr("common.back")} variant="ghost" size="md" onPress={() => setStep(step - 1)} />
          </BottomBar>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export default function Sell() {
  const { vehicleId } = useLocalSearchParams<{ vehicleId: string }>();
  return (
    <RequireAuth>
      <Stack.Screen options={{ title: tr("sell.title") }} />
      {vehicleId ? <SellScreen vehicleId={vehicleId} /> : null}
    </RequireAuth>
  );
}
