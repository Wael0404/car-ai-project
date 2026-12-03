import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useState, type ReactNode } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Gradient } from "@/components/game";
import { cityLabel } from "@/components/Sell";
import { Button, Segmented, Txt, type IconName } from "@/components/ui";
import { t as tr, tp, type TKey } from "@/i18n";
import { km, tnd } from "@/lib/format";
import { useMarketCount, useMarketFacets } from "@/lib/listings";
import { edge, gameFont, radius, space, useTheme } from "@/lib/theme";
import type { Gearbox, MarketFilters, MarketSort } from "@/lib/types";

/**
 * Filters of "Voitures à vendre": make, budget, year, mileage, fuel,
 * gearbox, city, and the order of the cars. Everything is picked with chips
 * (no typing), and the button says how many cars match before applying.
 */

export const SORTS: { value: MarketSort; icon: IconName }[] = [
  { value: "recent", icon: "time-outline" },
  { value: "price_asc", icon: "trending-up-outline" },
  { value: "price_desc", icon: "trending-down-outline" },
  { value: "km_asc", icon: "speedometer-outline" },
  { value: "year_desc", icon: "calendar-outline" },
];
const PRICES_MAX = [15_000, 25_000, 35_000, 50_000, 75_000, 100_000];
const YEARS_MIN = [2005, 2010, 2015, 2018, 2020, 2022];
const KMS_MAX = [50_000, 100_000, 150_000, 200_000];
const FUELS: { value: string; key: TKey }[] = [
  { value: "Essence", key: "vehicle.fuel.essence" },
  { value: "Diesel", key: "vehicle.fuel.diesel" },
  { value: "Hybride", key: "vehicle.fuel.hybride" },
  { value: "Électrique", key: "vehicle.fuel.electrique" },
  { value: "GPL", key: "vehicle.fuel.gpl" },
];

const fuelLabel = (fuel: string) => {
  const f = FUELS.find((x) => x.value === fuel);
  return f ? tr(f.key) : fuel;
};

/** The filters in use, each with its label and how to remove it (for the chips above the list). */
export function activeFilters(f: MarketFilters): { key: keyof MarketFilters; label: string }[] {
  const out: { key: keyof MarketFilters; label: string }[] = [];
  if (f.make) out.push({ key: "make", label: f.make });
  if (f.priceMax !== undefined) out.push({ key: "priceMax", label: tr("market.filters.upTo", { value: tnd(f.priceMax) }) });
  if (f.yearMin !== undefined) out.push({ key: "yearMin", label: tr("market.filters.fromYear", { year: f.yearMin }) });
  if (f.kmMax !== undefined) out.push({ key: "kmMax", label: tr("market.filters.upTo", { value: km(f.kmMax) }) });
  if (f.fuel) out.push({ key: "fuel", label: fuelLabel(f.fuel) });
  if (f.gearbox) out.push({ key: "gearbox", label: tr(`sell.gearbox.${f.gearbox}`) });
  if (f.city) out.push({ key: "city", label: cityLabel(f.city) });
  return out;
}

const tap = () => void Haptics.selectionAsync().catch(() => {});

/** A choice in the filters: raised when off, shiny and pressed in when on. */
export function Chip({ label, active, onPress, icon, count }: { label: string; active: boolean; onPress: () => void; icon?: IconName; count?: number }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        minHeight: 40,
        paddingHorizontal: space.md,
        borderRadius: radius.pill,
        borderWidth: 2,
        borderBottomWidth: pressed ? 2 : edge.small,
        marginTop: pressed ? edge.small - 2 : 0,
        backgroundColor: active ? t.primary : t.card,
        borderColor: active ? t.primaryEdge : t.border,
        borderBottomColor: active ? t.primaryEdge : t.edge,
        overflow: "hidden",
      })}
    >
      {active ? <Gradient from={t.primaryTop} to={t.primaryBottom} /> : null}
      {icon ? <Ionicons name={icon} size={16} color={active ? t.primaryText : t.muted} /> : null}
      <Text style={{ color: active ? t.primaryText : t.text, fontFamily: gameFont.bold, fontSize: 14, lineHeight: 20 }}>{label}</Text>
      {count !== undefined ? (
        <Text style={{ color: active ? t.primaryText : t.muted, fontFamily: gameFont.semibold, fontSize: 12, lineHeight: 18, opacity: 0.85 }}>{count}</Text>
      ) : null}
    </Pressable>
  );
}

function Section({ title, icon, children }: { title: string; icon: IconName; children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
        <Ionicons name={icon} size={18} color={t.primary} />
        <Txt variant="bodyStrong" accessibilityRole="header">
          {title}
        </Txt>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>{children}</View>
    </View>
  );
}

/**
 * The filter sheet. Works on a copy: nothing changes in the list until
 * "Voir N voitures" is pressed.
 */
export function MarketFilterSheet({
  q,
  filters,
  sort,
  onApply,
  onClose,
}: {
  q: string;
  filters: MarketFilters;
  sort: MarketSort;
  onApply: (filters: MarketFilters, sort: MarketSort) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [f, setF] = useState<MarketFilters>(filters);
  const [s, setS] = useState<MarketSort>(sort);
  const facets = useMarketFacets();
  const count = useMarketCount(q, f);
  const total = count.data?.total;

  /** Tapping the chip that is already on turns it off. */
  const toggle = <K extends keyof MarketFilters>(key: K, value: MarketFilters[K]) => setF((cur) => ({ ...cur, [key]: cur[key] === value ? undefined : value }));
  const makes = facets.data?.makes ?? [];
  const cities = facets.data?.cities ?? [];

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr("common.close")}
          onPress={onClose}
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: t.overlay }}
        />
        <View accessibilityViewIsModal style={{ maxHeight: "92%", backgroundColor: t.bg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, overflow: "hidden" }}>
          <View style={{ paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.md, gap: space.sm, backgroundColor: t.card, borderBottomWidth: 1, borderBottomColor: t.border }}>
            <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: t.border }} />
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md }}>
              <Txt variant="title" accessibilityRole="header">
                {tr("market.filters.title")}
              </Txt>
              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => {
                  tap();
                  setF({});
                  setS("recent");
                }}
              >
                <Text style={{ color: t.primary, fontFamily: gameFont.bold, fontSize: 15, lineHeight: 22 }}>{tr("market.filters.reset")}</Text>
              </Pressable>
            </View>
          </View>

          <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.xl }}>
            <Section title={tr("market.sort.title")} icon="swap-vertical">
              {SORTS.map((o) => (
                <Chip key={o.value} icon={o.icon} label={tr(`market.sort.${o.value}`)} active={s === o.value} onPress={() => setS(o.value)} />
              ))}
            </Section>

            {makes.length > 0 ? (
              <Section title={tr("market.filters.make")} icon="car-sport">
                {makes.map((m) => (
                  <Chip key={m.value} label={m.value} count={m.count} active={f.make?.toLowerCase() === m.value.toLowerCase()} onPress={() => toggle("make", m.value)} />
                ))}
              </Section>
            ) : null}

            <Section title={tr("market.filters.budget")} icon="cash">
              {PRICES_MAX.map((p) => (
                <Chip key={p} label={tr("market.filters.upTo", { value: tnd(p) })} active={f.priceMax === p} onPress={() => toggle("priceMax", p)} />
              ))}
            </Section>

            <Section title={tr("market.filters.year")} icon="calendar">
              {YEARS_MIN.map((y) => (
                <Chip key={y} label={tr("market.filters.fromYear", { year: y })} active={f.yearMin === y} onPress={() => toggle("yearMin", y)} />
              ))}
            </Section>

            <Section title={tr("market.filters.mileage")} icon="speedometer">
              {KMS_MAX.map((k) => (
                <Chip key={k} label={tr("market.filters.upTo", { value: km(k) })} active={f.kmMax === k} onPress={() => toggle("kmMax", k)} />
              ))}
            </Section>

            <Section title={tr("market.filters.fuel")} icon="flame">
              {FUELS.map((x) => (
                <Chip key={x.value} label={tr(x.key)} active={f.fuel === x.value} onPress={() => toggle("fuel", x.value)} />
              ))}
            </Section>

            <View style={{ gap: space.sm }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
                <Ionicons name="cog" size={18} color={t.primary} />
                <Txt variant="bodyStrong" accessibilityRole="header">
                  {tr("sell.gearbox.title")}
                </Txt>
              </View>
              <Segmented<Gearbox | "any">
                value={f.gearbox ?? "any"}
                onChange={(v) => setF((cur) => ({ ...cur, gearbox: v === "any" ? undefined : v }))}
                options={[
                  { value: "any", label: tr("market.filters.any") },
                  { value: "manual", label: tr("sell.gearbox.manual") },
                  { value: "automatic", label: tr("sell.gearbox.automatic") },
                ]}
              />
            </View>

            {cities.length > 0 ? (
              <Section title={tr("market.filters.city")} icon="location">
                {cities.map((c) => (
                  <Chip key={c.value} label={cityLabel(c.value)} count={c.count} active={f.city?.toLowerCase() === c.value.toLowerCase()} onPress={() => toggle("city", c.value)} />
                ))}
              </Section>
            ) : null}
          </ScrollView>

          <View style={{ padding: space.lg, paddingBottom: space.lg + insets.bottom, backgroundColor: t.card, borderTopWidth: 1, borderTopColor: t.border }}>
            <Button
              label={total === undefined ? tr("market.filters.show") : total === 0 ? tr("market.filters.none") : tp("market.filters.showCount", total)}
              icon="search"
              loading={count.isFetching && total === undefined}
              onPress={() => {
                onApply(f, s);
                onClose();
              }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}
