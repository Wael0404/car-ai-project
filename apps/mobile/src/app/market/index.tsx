import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, View } from "react-native";
import { RequireAuth } from "@/components/RequireAuth";
import { RobotGuide } from "@/components/Robot";
import { MarketCardView } from "@/components/Sell";
import { Field, Skeleton } from "@/components/ui";
import { t as tr } from "@/i18n";
import { useMarket } from "@/lib/listings";
import { space, useTheme } from "@/lib/theme";
import { Backdrop } from "@/components/game";

/** "Voitures à vendre": every car put on sale by the app's users, newest first. */
function MarketScreen() {
  const t = useTheme();
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  // Searches once the owner stops typing.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 400);
    return () => clearTimeout(timer);
  }, [text]);
  const market = useMarket(query);
  const items = market.data?.pages.flatMap((p) => p.items) ?? [];

  const header = (
    <View style={{ gap: space.lg, paddingBottom: space.lg }}>
      <Field
        label={tr("market.search")}
        icon="search-outline"
        value={text}
        onChangeText={setText}
        placeholder="Panda, Clio, Sousse…"
        returnKeyType="search"
        autoCorrect={false}
      />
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
        ) : (
          <RobotGuide mood="wave">{tr(query ? "market.emptySearch" : "market.empty")}</RobotGuide>
        )
      }
      ListFooterComponent={market.isFetchingNextPage ? <ActivityIndicator style={{ marginTop: space.lg }} color={t.primary} /> : undefined}
    />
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
