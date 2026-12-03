import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useState, type ReactNode } from "react";
import { ActivityIndicator, Alert, Image, Linking, Pressable, ScrollView, Text, View, type LayoutChangeEvent } from "react-native";
import Svg, { Circle, Line, Path, Rect } from "react-native-svg";
import { EquipmentList } from "@/components/Equipment";
import { useRobi } from "@/components/RobiToast";
import { Card, Pill, Txt, type IconName } from "@/components/ui";
import { getLang, t as tr, tp, type TKey } from "@/i18n";
import { ApiError } from "@/lib/api";
import { dateLongFr, km as kmText, tnd } from "@/lib/format";
import { pickCarPhoto, useDeletePhoto, useUploadPhoto } from "@/lib/listings";
import { font, radius, space, type, useTheme, gameFont } from "@/lib/theme";
import type { Comparable, Estimate, ListingPhoto, MarketCard, MarketListing, MyListing, PhotoSlot, PriceTag } from "@/lib/types";

/* ---------------------------------- Data ---------------------------------- */

/** The 24 governorates (stored in French, shown in the owner's language). */
export const CITIES: { fr: string; ar: string }[] = [
  { fr: "Tunis", ar: "تونس" },
  { fr: "Ariana", ar: "أريانة" },
  { fr: "Ben Arous", ar: "بن عروس" },
  { fr: "Manouba", ar: "منوبة" },
  { fr: "Nabeul", ar: "نابل" },
  { fr: "Zaghouan", ar: "زغوان" },
  { fr: "Bizerte", ar: "بنزرت" },
  { fr: "Béja", ar: "باجة" },
  { fr: "Jendouba", ar: "جندوبة" },
  { fr: "Le Kef", ar: "الكاف" },
  { fr: "Siliana", ar: "سليانة" },
  { fr: "Sousse", ar: "سوسة" },
  { fr: "Monastir", ar: "المنستير" },
  { fr: "Mahdia", ar: "المهدية" },
  { fr: "Sfax", ar: "صفاقس" },
  { fr: "Kairouan", ar: "القيروان" },
  { fr: "Kasserine", ar: "القصرين" },
  { fr: "Sidi Bouzid", ar: "سيدي بوزيد" },
  { fr: "Gabès", ar: "قابس" },
  { fr: "Médenine", ar: "مدنين" },
  { fr: "Tataouine", ar: "تطاوين" },
  { fr: "Gafsa", ar: "قفصة" },
  { fr: "Tozeur", ar: "توزر" },
  { fr: "Kébili", ar: "قبلي" },
];
export const cityLabel = (city: string) => (getLang() === "ar" ? (CITIES.find((c) => c.fr === city)?.ar ?? city) : city);

export const SLOTS: { slot: PhotoSlot; icon: IconName }[] = [
  { slot: "front", icon: "car-sport-outline" },
  { slot: "back", icon: "car-outline" },
  { slot: "side", icon: "swap-horizontal-outline" },
  { slot: "interior", icon: "person-outline" },
  { slot: "dashboard", icon: "speedometer-outline" },
  { slot: "engine", icon: "cog-outline" },
];

/** What the owner's own price says compared with the estimate (same rule as the server). */
export function priceTagOf(price: number | null, e: Estimate | null): PriceTag | null {
  if (!price || !e) return null;
  if (price <= e.typicalTnd) return "good";
  return price <= e.highTnd ? "fair" : "high";
}

const LRM = "‎";

/* --------------------------------- Badges --------------------------------- */

export function PriceTagBadge({ tag, large = false }: { tag: PriceTag; large?: boolean }) {
  const t = useTheme();
  const c = { good: { bg: t.successSoft, fg: t.success, icon: "trending-down" as const }, fair: { bg: t.primarySoft, fg: t.primary, icon: "remove" as const }, high: { bg: t.warningSoft, fg: t.warning, icon: "trending-up" as const } }[tag];
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", paddingHorizontal: large ? 10 : 8, paddingVertical: large ? 4 : 2, borderRadius: radius.pill, backgroundColor: c.bg }}>
      <Ionicons name={c.icon} size={large ? 15 : 13} color={c.fg} />
      <Text style={{ color: c.fg, fontFamily: gameFont.bold, fontSize: large ? 14 : 12, lineHeight: large ? 20 : 17 }}>{tr(`sell.price.tag.${tag}` as TKey)}</Text>
    </View>
  );
}

/* ---------------------------- Price comparison ---------------------------- */

/**
 * One price axis: the comparable listings (dots), the owner's estimated range
 * (band, with the fair price marked) and the owner's own price (pin).
 */
export function PriceRangeChart({ estimate, price }: { estimate: Estimate; price: number | null }) {
  const t = useTheme();
  const [w, setW] = useState(0);
  const prices = estimate.comparables.map((c) => c.priceTnd).filter((p): p is number => p !== null);
  const all = [...prices, estimate.lowTnd, estimate.highTnd, ...(price ? [price] : [])];
  const span = Math.max(...all) - Math.min(...all) || estimate.typicalTnd * 0.2;
  const min = Math.min(...all) - span * 0.08;
  const max = Math.max(...all) + span * 0.08;
  const PAD = 12;
  const x = (v: number) => PAD + ((v - min) / (max - min)) * (w - 2 * PAD);
  const H = 92;
  const axisY = 52;
  const short = (v: number) => `${Math.round(v / 100) / 10}k`;

  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
      accessible
      accessibilityLabel={tr("sell.compare.chartA11y", { min: tnd(Math.min(...all)), max: tnd(Math.max(...all)), typical: tnd(estimate.typicalTnd) })}
      style={{ gap: space.sm }}
    >
      {w > 0 ? (
        <Svg width={w} height={H}>
          {/* axis */}
          <Line x1={PAD} x2={w - PAD} y1={axisY} y2={axisY} stroke={t.border} strokeWidth={2} strokeLinecap="round" />
          {/* estimated range */}
          <Rect x={x(estimate.lowTnd)} y={axisY - 11} width={Math.max(4, x(estimate.highTnd) - x(estimate.lowTnd))} height={22} rx={11} fill={t.primary} opacity={0.18} />
          <Line x1={x(estimate.typicalTnd)} x2={x(estimate.typicalTnd)} y1={axisY - 14} y2={axisY + 14} stroke={t.primary} strokeWidth={3} strokeLinecap="round" />
          {/* comparable listings: two rows so equal prices do not hide each other */}
          {prices.map((p, i) => (
            <Circle key={i} cx={x(p)} cy={axisY + (i % 2 ? 4 : -4)} r={5} fill={t.muted} stroke={t.card} strokeWidth={2} />
          ))}
          {/* the owner's price */}
          {price ? (
            <Path
              d={`M${x(price)} ${axisY + 16} l-7 12 h14 z`}
              fill="#FFB547"
              stroke={t.card}
              strokeWidth={1.5}
            />
          ) : null}
        </Svg>
      ) : (
        <View style={{ height: H }} />
      )}
      {w > 0 ? (
        <>
          {/* Typical price label above its mark, ends of the axis below. */}
          <View pointerEvents="none" style={{ position: "absolute", top: 4, left: Math.min(Math.max(0, x(estimate.typicalTnd) - 40), w - 80), width: 80, alignItems: "center" }}>
            <Text style={{ color: t.primary, fontFamily: gameFont.extrabold, fontSize: 12, lineHeight: 17 }}>{short(estimate.typicalTnd)}</Text>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: -space.md }}>
            <Text style={[type.micro, { color: t.muted }]}>{LRM + short(min)}</Text>
            <Text style={[type.micro, { color: t.muted }]}>{LRM + short(max)}</Text>
          </View>
        </>
      ) : null}
      {/* legend */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md }}>
        <Legend swatch={<View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: t.muted }} />} label={tr("sell.compare.legendListing")} />
        <Legend swatch={<View style={{ width: 18, height: 10, borderRadius: 5, backgroundColor: t.primary, opacity: 0.35 }} />} label={tr("sell.compare.legendRange")} />
        {price ? (
          <Legend
            swatch={
              <Svg width={12} height={11}>
                <Path d="M6 0 L12 11 H0 Z" fill="#FFB547" />
              </Svg>
            }
            label={tr("sell.compare.legendYou")}
          />
        ) : null}
      </View>
    </View>
  );
}

function Legend({ swatch, label }: { swatch: ReactNode; label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      {swatch}
      <Txt variant="caption" tone="muted">
        {label}
      </Txt>
    </View>
  );
}

/** Year, mileage and price of the owner's car next to the market's medians. */
function CompareTable({ estimate, year, mileageKm, price }: { estimate: Estimate; year: number | null; mileageKm: number | null; price: number }) {
  const t = useTheme();
  const m = estimate.market;
  // Better for the seller: newer, fewer km. Price: just shown side by side.
  const rows: { label: string; mine: string; market: string; good: boolean | null }[] = [
    {
      label: tr("sell.compare.year"),
      mine: year ? String(year) : "—",
      market: m.medianYear ? String(Math.round(m.medianYear)) : "—",
      good: year && m.medianYear ? (year === Math.round(m.medianYear) ? null : year > m.medianYear) : null,
    },
    {
      label: tr("sell.compare.km"),
      mine: mileageKm !== null ? kmText(mileageKm) : "—",
      market: m.medianKm ? kmText(Math.round(m.medianKm / 1000) * 1000) : "—",
      good: mileageKm !== null && m.medianKm ? mileageKm < m.medianKm : null,
    },
    { label: tr("sell.compare.price"), mine: tnd(price), market: m.medianPriceTnd ? tnd(m.medianPriceTnd) : "—", good: null },
  ];
  return (
    <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: t.border, overflow: "hidden" }}>
      <View style={{ flexDirection: "row", backgroundColor: t.surface2, paddingVertical: space.sm, paddingHorizontal: space.md }}>
        <View style={{ flex: 1 }} />
        <Txt variant="caption" style={{ flex: 1.2, fontFamily: font.bold, textAlign: "center" }}>
          {tr("sell.compare.yours")}
        </Txt>
        <Txt variant="caption" tone="muted" style={{ flex: 1.2, fontFamily: font.bold, textAlign: "center" }}>
          {tr("sell.compare.market")}
        </Txt>
      </View>
      {rows.map((r) => (
        <View key={r.label} style={{ flexDirection: "row", alignItems: "center", paddingVertical: space.sm, paddingHorizontal: space.md, borderTopWidth: 0.5, borderTopColor: t.border }}>
          <Txt variant="caption" tone="muted" style={{ flex: 1 }}>
            {r.label}
          </Txt>
          <View style={{ flex: 1.2, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 }}>
            <Txt variant="bodyStrong" style={{ fontVariant: ["tabular-nums"] }}>
              {r.mine}
            </Txt>
            {r.good !== null ? <Ionicons name={r.good ? "arrow-up-circle" : "arrow-down-circle"} size={15} color={r.good ? t.success : t.warning} /> : null}
          </View>
          <Txt variant="body" tone="muted" style={{ flex: 1.2, textAlign: "center", fontVariant: ["tabular-nums"] }}>
            {r.market}
          </Txt>
        </View>
      ))}
    </View>
  );
}

function ComparableRow({ c, myKm, first }: { c: Comparable; myKm: number | null; first: boolean }) {
  const t = useTheme();
  const diff = myKm !== null && c.mileageKm !== null ? c.mileageKm - myKm : null;
  const meta = [c.year, c.mileageKm !== null ? kmText(c.mileageKm) : null, c.fuel, c.city].filter(Boolean).join(" · ");
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityHint={tr("sell.comparables.open", { source: c.source })}
      onPress={() => void Linking.openURL(c.url)}
      style={({ pressed }) => ({ paddingVertical: space.md, gap: 4, borderTopWidth: first ? 0 : 0.5, borderTopColor: t.border, opacity: pressed ? 0.6 : 1 })}
    >
      <View style={{ flexDirection: "row", gap: space.md, alignItems: "flex-start" }}>
        <Txt variant="bodyStrong" numberOfLines={2} style={{ flex: 1 }}>
          {c.title}
        </Txt>
        <Txt variant="bodyStrong" tone="primary" style={{ fontVariant: ["tabular-nums"] }}>
          {c.priceTnd !== null ? tnd(c.priceTnd) : "—"}
        </Txt>
      </View>
      {meta ? (
        <Txt variant="caption" tone="muted">
          {meta}
        </Txt>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, flexWrap: "wrap" }}>
        {diff !== null && Math.abs(diff) >= 1000 ? (
          <Pill
            label={tr(diff > 0 ? "sell.comparables.vsKmMore" : "sell.comparables.vsKmLess", { km: kmText(Math.abs(diff)) })}
            tone={diff > 0 ? "success" : "warning"}
          />
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
          <Ionicons name="open-outline" size={13} color={t.primary} />
          <Txt variant="caption" tone="primary">
            {c.source}
          </Txt>
        </View>
      </View>
    </Pressable>
  );
}

/** Robi's estimate: the price, the range, the comparison with the market, why. */
export function EstimateCard({ estimate, year, mileageKm, price }: { estimate: Estimate; year: number | null; mileageKm: number | null; price: number | null }) {
  const t = useTheme();
  const steps: { key: TKey; value: number; main?: boolean }[] = [
    { key: "sell.estimate.quick", value: estimate.quickSaleTnd },
    { key: "sell.estimate.typical", value: estimate.typicalTnd, main: true },
    { key: "sell.estimate.high", value: estimate.highTnd },
  ];
  return (
    <View style={{ gap: space.lg }}>
      <Card style={{ gap: space.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm }}>
          <Txt variant="label" tone="muted">
            {tr("sell.estimate.resultLabel")}
          </Txt>
          <Pill
            label={tr(`sell.estimate.confidence.${estimate.confidence}` as TKey)}
            tone={estimate.confidence === "high" ? "success" : estimate.confidence === "medium" ? "primary" : "warning"}
            icon="shield-checkmark-outline"
          />
        </View>
        <Txt variant="display" style={{ fontSize: 36, lineHeight: 42, fontVariant: ["tabular-nums"] }} accessibilityLiveRegion="polite">
          {tnd(estimate.typicalTnd)}
        </Txt>
        <Txt tone="muted">{tr("sell.estimate.range", { low: tnd(estimate.lowTnd), high: tnd(estimate.highTnd) })}</Txt>
        <View style={{ flexDirection: "row", gap: space.sm }}>
          {steps.map((s) => (
            <View
              key={s.key}
              style={{ flex: 1, padding: space.sm, borderRadius: radius.md, backgroundColor: s.main ? t.primarySoft : t.surface2, alignItems: "center", gap: 2 }}
            >
              <Txt variant="micro" tone={s.main ? "primary" : "muted"} style={{ fontFamily: font.semibold }}>
                {tr(s.key)}
              </Txt>
              <Txt variant="bodyStrong" tone={s.main ? "primary" : "default"} style={{ fontVariant: ["tabular-nums"] }} adjustsFontSizeToFit numberOfLines={1}>
                {tnd(s.value)}
              </Txt>
            </View>
          ))}
        </View>
        <Txt>{estimate.summary}</Txt>
        {estimate.newPriceTnd ? (
          <Txt variant="caption" tone="muted">
            {tr("sell.estimate.newPrice", { price: tnd(estimate.newPriceTnd) })}
          </Txt>
        ) : null}
      </Card>

      <Card style={{ gap: space.md }}>
        <Txt variant="heading">{tr("sell.compare.title")}</Txt>
        {estimate.market.count > 0 ? (
          <Txt variant="caption" tone="muted">
            {tp("sell.estimate.based", estimate.market.count)}
          </Txt>
        ) : null}
        {estimate.comparables.some((c) => c.priceTnd !== null) ? <PriceRangeChart estimate={estimate} price={price} /> : null}
        <CompareTable estimate={estimate} year={year} mileageKm={mileageKm} price={price ?? estimate.typicalTnd} />
      </Card>

      {estimate.factors.length > 0 ? (
        <Card style={{ gap: space.md }}>
          <Txt variant="heading">{tr("sell.factors.title")}</Txt>
          {estimate.factors.map((f, i) => (
            <View key={i} style={{ flexDirection: "row", gap: space.md, alignItems: "flex-start" }}>
              <View
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 15,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: f.effect === "up" ? t.successSoft : f.effect === "down" ? t.warningSoft : t.surface2,
                }}
              >
                <Ionicons
                  name={f.effect === "up" ? "trending-up" : f.effect === "down" ? "trending-down" : "remove"}
                  size={16}
                  color={f.effect === "up" ? t.success : f.effect === "down" ? t.warning : t.muted}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Txt variant="bodyStrong">{f.label}</Txt>
                <Txt variant="caption" tone="muted">
                  {f.detail}
                </Txt>
              </View>
            </View>
          ))}
        </Card>
      ) : null}

      <Card style={{ gap: 0 }}>
        <Txt variant="heading" style={{ marginBottom: space.xs }}>
          {tr("sell.comparables.title")}
        </Txt>
        {estimate.comparables.length === 0 ? (
          <Txt tone="muted" style={{ paddingTop: space.sm }}>
            {tr("sell.comparables.none")}
          </Txt>
        ) : (
          estimate.comparables.map((c, i) => <ComparableRow key={c.url} c={c} myKm={mileageKm} first={i === 0} />)
        )}
      </Card>
    </View>
  );
}

/* ---------------------------------- Photos ---------------------------------- */

function chooseSource(title: string, onPick: (s: "camera" | "library") => void, extra?: { label: string; onPress: () => void; destructive?: boolean }) {
  Alert.alert(title, undefined, [
    { text: tr("sell.photos.take"), onPress: () => onPick("camera") },
    { text: tr("sell.photos.pick"), onPress: () => onPick("library") },
    ...(extra ? [{ text: extra.label, onPress: extra.onPress, style: extra.destructive ? ("destructive" as const) : ("default" as const) }] : []),
    { text: tr("sell.photos.cancel"), style: "cancel" as const },
  ]);
}

/**
 * The photo checklist: one tile per view buyers expect (front, back, side,
 * interior, dashboard, engine) plus free ones. Robi checks each photo when it
 * is sent: a refused photo is explained and not kept.
 */
export function PhotoSlots({ vehicleId, listing }: { vehicleId: string; listing: MyListing | null }) {
  const robi = useRobi();
  const upload = useUploadPhoto(vehicleId);
  const remove = useDeletePhoto(vehicleId);
  const [w, setW] = useState(0);
  const [sending, setSending] = useState<{ slot: PhotoSlot; key: string; uri: string } | null>(null);
  const photos = listing?.photos ?? [];
  const others = photos.filter((p) => p.slot === "other");
  const GAP = space.sm;
  const size = w > 0 ? (w - 2 * GAP) / 3 : 0;

  const tiles: { key: string; slot: PhotoSlot; icon: IconName; photo?: ListingPhoto }[] = [
    ...SLOTS.map((x) => ({ key: x.slot as string, slot: x.slot, icon: x.icon, photo: photos.find((p) => p.slot === x.slot) })),
    ...others.map((p) => ({ key: p.id, slot: "other" as const, icon: "images-outline" as const, photo: p })),
    ...(photos.length < 10 ? [{ key: "new-other", slot: "other" as const, icon: "add" as const }] : []),
  ];

  async function take(slot: PhotoSlot, key: string, source: "camera" | "library") {
    const picked = await pickCarPhoto(source).catch(() => null);
    if (!picked) return;
    if ("error" in picked) return robi.say(tr("sell.photos.permission"), { mood: "alert" });
    setSending({ slot, key, uri: `data:image/jpeg;base64,${picked.base64}` });
    upload.mutate(
      { slot, image: picked.base64 },
      {
        onSuccess: () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
        onError: (err) => {
          if (err instanceof ApiError && err.code === "PHOTO_REJECTED") {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
            robi.say(err.message, { title: tr("sell.photos.rejectedTitle"), mood: "alert" });
          } else robi.say(err instanceof ApiError && err.status < 500 ? err.message : tr("sell.photos.error"), { mood: "alert" });
        },
        onSettled: () => setSending(null),
      },
    );
  }

  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ flexDirection: "row", flexWrap: "wrap", gap: GAP }}>
      {size > 0
        ? tiles.map((tile) => (
            <PhotoTile
              key={tile.key}
              slot={tile.slot}
              icon={tile.icon}
              photo={tile.photo}
              size={size}
              sendingUri={sending?.key === tile.key ? sending.uri : null}
              locked={sending !== null && sending.key !== tile.key}
              onPress={() =>
                chooseSource(
                  tr(`sell.slot.${tile.slot}` as TKey),
                  (source) => void take(tile.slot, tile.key, source),
                  tile.photo ? { label: tr("sell.photos.delete"), onPress: () => remove.mutate(tile.photo!.id), destructive: true } : undefined,
                )
              }
            />
          ))
        : null}
    </View>
  );
}

function PhotoTile({
  slot,
  icon,
  photo,
  size,
  sendingUri,
  locked,
  onPress,
}: {
  slot: PhotoSlot;
  icon: IconName;
  photo?: ListingPhoto;
  size: number;
  /** The photo being sent and checked (shown dimmed with a spinner). */
  sendingUri: string | null;
  /** Another photo is being sent. */
  locked: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  const label = tr(`sell.slot.${slot}` as TKey);
  const uri = sendingUri ?? photo?.url;
  const required = slot === "front" && !photo;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tr("sell.photos.slotA11y", { slot: label })}
      accessibilityState={{ busy: !!sendingUri, checked: !!photo }}
      disabled={locked || !!sendingUri}
      onPress={onPress}
      style={({ pressed }) => ({
        width: size,
        height: size * 0.78,
        borderRadius: radius.md,
        overflow: "hidden",
        backgroundColor: t.surface2,
        borderWidth: uri ? 0 : 1.5,
        borderStyle: "dashed",
        borderColor: required ? t.primary : t.inputBorder,
        opacity: pressed ? 0.75 : locked ? 0.6 : 1,
        alignItems: "center",
        justifyContent: "center",
      })}
    >
      {uri ? (
        <>
          <Image source={{ uri }} style={{ position: "absolute", width: "100%", height: "100%" }} resizeMode="cover" />
          <View style={{ position: "absolute", top: 5, start: 5, paddingHorizontal: 6, paddingVertical: 1, borderRadius: radius.pill, backgroundColor: "rgba(11,31,42,0.72)" }}>
            <Text style={[type.micro, { color: "#FFFFFF", fontFamily: font.semibold }]}>{label}</Text>
          </View>
          {sendingUri ? (
            <View style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0, backgroundColor: "rgba(11,31,42,0.55)", alignItems: "center", justifyContent: "center", gap: 4 }}>
              <ActivityIndicator color="#FFFFFF" />
              <Text style={[type.micro, { color: "#FFFFFF" }]}>{tr("sell.photos.checking")}</Text>
            </View>
          ) : (
            <View style={{ position: "absolute", bottom: 5, start: 5, flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 6, paddingVertical: 1, borderRadius: radius.pill, backgroundColor: "#178045" }}>
              <Ionicons name="shield-checkmark" size={11} color="#FFFFFF" />
              <Text style={[type.micro, { color: "#FFFFFF", fontFamily: font.semibold }]}>{tr("sell.photos.verified")}</Text>
            </View>
          )}
        </>
      ) : (
        <>
          <Ionicons name={icon} size={24} color={required ? t.primary : t.muted} />
          <Txt variant="caption" tone={required ? "primary" : "muted"} style={{ fontFamily: font.semibold }}>
            {label}
          </Txt>
          <View style={{ position: "absolute", bottom: 6, end: 6, width: 22, height: 22, borderRadius: 11, backgroundColor: t.primary, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name="camera" size={13} color={t.primaryText} />
          </View>
        </>
      )}
    </Pressable>
  );
}

/* ------------------------------ Listing views ------------------------------ */

const metaLine = (c: { year: number | null; mileageKm: number | null; fuel: string | null; city: string | null }) =>
  [c.year, c.mileageKm !== null ? kmText(c.mileageKm) : null, c.fuel, c.city ? cityLabel(c.city) : null].filter(Boolean).join(" · ");

/** A car in "Voitures à vendre": big photo, price, the essentials. */
export function MarketCardView({ item, onPress }: { item: MarketCard; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.99 : 1 }] })}>
      <Card padded={false} style={{ overflow: "hidden", gap: 0 }}>
        <View style={{ aspectRatio: 16 / 10, backgroundColor: t.surface2 }}>
          {item.coverUrl ? <Image source={{ uri: item.coverUrl }} style={{ width: "100%", height: "100%" }} resizeMode="cover" /> : null}
          {item.priceTnd ? (
            <View style={{ position: "absolute", bottom: space.sm, start: space.sm, paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: "rgba(11,31,42,0.82)" }}>
              <Text style={{ color: "#FFFFFF", fontFamily: gameFont.extrabold, fontSize: 17, lineHeight: 24, fontVariant: ["tabular-nums"] }}>{tnd(item.priceTnd)}</Text>
            </View>
          ) : null}
          <View style={{ position: "absolute", top: space.sm, end: space.sm, flexDirection: "row", gap: 6 }}>
            {item.mine ? (
              <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: t.primary }}>
                <Text style={{ color: t.primaryText, fontFamily: gameFont.bold, fontSize: 12, lineHeight: 17 }}>{tr("market.mine")}</Text>
              </View>
            ) : null}
            {item.priceTag ? <PriceTagBadge tag={item.priceTag} /> : null}
          </View>
          <View style={{ position: "absolute", bottom: space.sm, end: space.sm, flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: "rgba(11,31,42,0.65)" }}>
            <Ionicons name="images" size={12} color="#FFFFFF" />
            <Text style={[type.micro, { color: "#FFFFFF", fontFamily: font.semibold }]}>{item.photoCount}</Text>
          </View>
        </View>
        <View style={{ padding: space.md, gap: 2 }}>
          <Txt variant="bodyStrong" numberOfLines={2}>
            {item.title ?? `${item.make} ${item.model}`}
          </Txt>
          <Txt variant="caption" tone="muted" numberOfLines={1}>
            {metaLine(item)}
          </Txt>
        </View>
      </Card>
    </Pressable>
  );
}

/** Photos one after the other (swipe), with a counter. */
function Gallery({ photos }: { photos: ListingPhoto[] }) {
  const t = useTheme();
  const [w, setW] = useState(0);
  const [index, setIndex] = useState(0);
  const h = w * 0.72;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ borderRadius: radius.lg, overflow: "hidden", backgroundColor: t.surface2, minHeight: 200 }}>
      {w > 0 ? (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / w))}
        >
          {photos.map((p, i) => (
            <Image
              key={p.id}
              accessibilityLabel={tr("market.photoA11y", { n: i + 1, total: photos.length })}
              source={{ uri: p.url ?? undefined }}
              style={{ width: w, height: h }}
              resizeMode="cover"
            />
          ))}
        </ScrollView>
      ) : null}
      {photos.length > 1 ? (
        <View style={{ position: "absolute", bottom: space.sm, alignSelf: "center", flexDirection: "row", gap: 5, paddingHorizontal: 8, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: "rgba(11,31,42,0.55)" }}>
          {photos.map((p, i) => (
            <View key={p.id} style={{ width: i === index ? 16 : 6, height: 6, borderRadius: 3, backgroundColor: i === index ? "#FFFFFF" : "rgba(255,255,255,0.5)" }} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** The listing as buyers see it (also the preview before publishing). */
export function ListingDetailView({ data }: { data: MarketListing }) {
  const t = useTheme();
  const meta: { icon: IconName; label: string }[] = [
    ...(data.year ? [{ icon: "calendar-outline" as const, label: String(data.year) }] : []),
    ...(data.mileageKm !== null ? [{ icon: "speedometer-outline" as const, label: kmText(data.mileageKm) }] : []),
    ...(data.fuel ? [{ icon: "water-outline" as const, label: data.fuel }] : []),
    ...(data.gearbox
      ? [{ icon: "cog-outline" as const, label: data.gearbox === "manual" || data.gearbox === "automatic" ? tr(`sell.gearbox.${data.gearbox}`) : data.gearbox }]
      : []),
    ...(data.city ? [{ icon: "location-outline" as const, label: cityLabel(data.city) }] : []),
  ];
  return (
    <View style={{ gap: space.lg }}>
      {data.photos.length > 0 ? <Gallery photos={data.photos} /> : null}
      <View style={{ gap: space.sm }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, flexWrap: "wrap" }}>
          {data.priceTnd ? (
            <Txt variant="display" style={{ fontVariant: ["tabular-nums"] }}>
              {tnd(data.priceTnd)}
            </Txt>
          ) : null}
          {data.priceTag ? <PriceTagBadge tag={data.priceTag} large /> : null}
        </View>
        <Txt variant="title">{data.title ?? `${data.make} ${data.model}`}</Txt>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          {meta.map((m) => (
            <Pill key={m.label} label={m.label} icon={m.icon} />
          ))}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Ionicons name="shield-checkmark" size={15} color={t.success} />
          <Txt variant="caption" tone="success" style={{ fontFamily: font.semibold }}>
            {tr("market.verifiedPhotos")}
          </Txt>
        </View>
      </View>

      {data.highlights.length > 0 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          {data.highlights.map((h) => (
            <Pill key={h} label={h} tone="primary" icon="checkmark-circle" />
          ))}
        </View>
      ) : null}

      <EquipmentList keys={data.equipment ?? []} />

      {data.description ? (
        <Card style={{ gap: space.sm }}>
          <Txt variant="heading">{tr("market.description")}</Txt>
          <Txt selectable>{data.description}</Txt>
        </Card>
      ) : null}

      <Card tone={data.service.count > 0 ? "success" : "default"} style={{ gap: space.sm }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <Ionicons name="book" size={18} color={data.service.count > 0 ? t.success : t.muted} />
          <Txt variant="heading" style={{ flex: 1 }}>
            {tr("market.serviceTitle")}
          </Txt>
        </View>
        <Txt tone="muted">{data.service.count > 0 ? tp("market.service", data.service.count) : tr("market.serviceNone")}</Txt>
        {data.service.last.slice(0, 4).map((s, i) => (
          <View key={i} style={{ flexDirection: "row", gap: space.sm, alignItems: "flex-start" }}>
            <Ionicons name="checkmark-circle" size={16} color={t.success} style={{ marginTop: 2 }} />
            <Txt variant="caption" style={{ flex: 1 }}>
              {s.name}
              <Txt variant="caption" tone="muted">
                {` · ${dateLongFr(s.date)}${s.km !== null ? ` · ${kmText(s.km)}` : ""}`}
              </Txt>
            </Txt>
          </View>
        ))}
      </Card>

      <Txt variant="caption" tone="muted">
        {[tr("market.sellerSince", { date: dateLongFr(data.sellerSince) }), tp("market.views", data.views)].join(" · ")}
      </Txt>
    </View>
  );
}
