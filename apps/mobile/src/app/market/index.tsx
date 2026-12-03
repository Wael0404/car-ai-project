import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { Backdrop, Gradient } from "@/components/game";
import { activeFilters, MarketFilterSheet, SORTS } from "@/components/MarketFilters";
import { RequireAuth } from "@/components/RequireAuth";
import { RobotGuide } from "@/components/Robot";
import { MarketCardView } from "@/components/Sell";
import { Button, Field, Skeleton, Txt } from "@/components/ui";
import { t as tr, tp } from "@/i18n";
import { useMarket } from "@/lib/listings";
import { edge, gameFont, radius, space, useTheme } from "@/lib/theme";
import type { MarketFilters, MarketSort } from "@/lib/types";

/** A raised button of the filter bar ("Filtres" with how many are on, "Tri"). */
function BarButton({ icon, label, badge = 0, onPress, a11y }: { icon: keyof typeof Ionicons.glyphMap; label: string; badge?: number; onPress: () => void; a11y: string }) {
  const t = useTheme();
  const on = badge > 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: space.sm,
        minHeight: 48,
        paddingHorizontal: space.md,
        borderRadius: radius.lg,
        borderWidth: 2,
        borderBottomWidth: pressed ? 2 : edge.small + 1,
        marginTop: pressed ? edge.small - 1 : 0,
        backgroundColor: on ? t.primary : t.card,
        borderColor: on ? t.primaryEdge : t.border,
        borderBottomColor: on ? t.primaryEdge : t.edge,
        overflow: "hidden",
      })}
    >
      {on ? <Gradient from={t.primaryTop} to={t.primaryBottom} /> : null}
      <Ionicons name={icon} size={18} color={on ? t.primaryText : t.primary} />
      <Text numberOfLines={1} style={{ flexShrink: 1, color: on ? t.primaryText : t.text, fontFamily: gameFont.bold, fontSize: 15, lineHeight: 22 }}>
        {label}
      </Text>
      {on ? (
        <View style={{ minWidth: 22, height: 22, paddingHorizontal: 5, borderRadius: 11, backgroundColor: t.gold, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: t.goldText, fontFamily: gameFont.extrabold, fontSize: 12, lineHeight: 16 }}>{badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** A filter in use, above the list: tap to remove it. */
function ActiveChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tr("market.filters.removeA11y", { filter: label })}
      onPress={onRemove}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        minHeight: 36,
        paddingStart: space.md,
        paddingEnd: space.sm,
        borderRadius: radius.pill,
        borderWidth: 1.5,
        borderColor: t.primarySoftEdge,
        backgroundColor: t.primarySoft,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={{ color: t.primary, fontFamily: gameFont.bold, fontSize: 13, lineHeight: 19 }}>{label}</Text>
      <Ionicons name="close-circle" size={18} color={t.primary} />
    </Pressable>
  );
}

/** "Voitures à vendre": every car put on sale by the app's users, with search, filters and sorting. */
function MarketScreen() {
  const t = useTheme();
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<MarketFilters>({});
  const [sort, setSort] = useState<MarketSort>("recent");
  const [sheet, setSheet] = useState(false);
  // Searches once the buyer stops typing.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 400);
    return () => clearTimeout(timer);
  }, [text]);
  const market = useMarket(query, filters, sort);
  // A car can move between two pages while new ones are published: show it once.
  const items = useMemo(() => {
    const seen = new Set<string>();
    return (market.data?.pages.flatMap((p) => p.items) ?? []).filter((i) => !seen.has(i.id) && !!seen.add(i.id));
  }, [market.data]);
  const total = market.data?.pages[0]?.total ?? null;
  const active = activeFilters(filters);
  const narrowed = active.length > 0 || query !== "";
  const sortIcon = SORTS.find((s) => s.value === sort)?.icon ?? "swap-vertical";

  const header = (
    <View style={{ gap: space.md, paddingBottom: space.lg }}>
      <Field
        label={tr("market.search")}
        icon="search-outline"
        value={text}
        onChangeText={setText}
        placeholder="Panda, Clio, Sousse…"
        returnKeyType="search"
        autoCorrect={false}
      />
      <View style={{ flexDirection: "row", gap: space.sm }}>
        <BarButton
          icon="options"
          label={tr("market.filters.title")}
          badge={active.length}
          a11y={active.length > 0 ? tr("market.filters.openA11yOn", { n: active.length }) : tr("market.filters.title")}
          onPress={() => setSheet(true)}
        />
        <BarButton icon={sortIcon} label={tr(`market.sort.${sort}`)} a11y={tr("market.sort.a11y", { sort: tr(`market.sort.${sort}`) })} onPress={() => setSheet(true)} />
      </View>
      {active.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginHorizontal: -space.lg, flexGrow: 0 }}
          contentContainerStyle={{ paddingHorizontal: space.lg, gap: space.sm, alignItems: "center" }}
        >
          {active.map((a) => (
            <ActiveChip key={a.key} label={a.label} onRemove={() => setFilters((cur) => ({ ...cur, [a.key]: undefined }))} />
          ))}
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setFilters({})} style={{ paddingHorizontal: space.sm }}>
            <Text style={{ color: t.muted, fontFamily: gameFont.bold, fontSize: 13, lineHeight: 19, textDecorationLine: "underline" }}>{tr("market.filters.clear")}</Text>
          </Pressable>
        </ScrollView>
      ) : null}
      {total !== null && total > 0 ? (
        <Txt variant="caption" tone="muted" accessibilityLiveRegion="polite">
          {tp("market.count", total)}
        </Txt>
      ) : null}
    </View>
  );

  return (
    <Backdrop>
      <FlatList
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl * 2 }}
        data={items}
        keyExtractor={(i) => i.id}
        ItemSeparatorComponent={() => <View style={{ height: space.lg }} />}
        ListHeaderComponent={header}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => <MarketCardView item={item} onPress={() => router.push({ pathname: "/market/[id]", params: { id: item.id } })} />}
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (market.hasNextPage && !market.isFetchingNextPage) void market.fetchNextPage();
        }}
        refreshControl={<RefreshControl refreshing={market.isRefetching && !market.isFetchingNextPage} onRefresh={() => void market.refetch()} tintColor={t.primary} />}
        ListEmptyComponent={
          market.isLoading ? (
            <View style={{ gap: space.lg }}>
              <Skeleton height={260} />
              <Skeleton height={260} />
            </View>
          ) : market.error ? (
            <RobotGuide mood="alert" title={tr("common.connectionTitle")} action={{ label: tr("common.retry"), onPress: () => void market.refetch() }}>
              {tr("market.loadError")}
            </RobotGuide>
          ) : narrowed ? (
            <View style={{ gap: space.md }}>
              <RobotGuide mood="thinking">{tr("market.emptySearch")}</RobotGuide>
              {active.length > 0 ? <Button label={tr("market.filters.clear")} icon="refresh" variant="secondary" size="md" onPress={() => setFilters({})} /> : null}
            </View>
          ) : (
            <RobotGuide mood="wave">{tr("market.empty")}</RobotGuide>
          )
        }
        ListFooterComponent={market.isFetchingNextPage ? <ActivityIndicator style={{ marginTop: space.lg }} color={t.primary} /> : undefined}
      />
      {sheet ? (
        <MarketFilterSheet
          q={query}
          filters={filters}
          sort={sort}
          onApply={(f, s) => {
            setFilters(f);
            setSort(s);
          }}
          onClose={() => setSheet(false)}
        />
      ) : null}
    </Backdrop>
  );
}

export default function Market() {
  return (
    <RequireAuth>
      <MarketScreen />
    </RequireAuth>
  );
}
