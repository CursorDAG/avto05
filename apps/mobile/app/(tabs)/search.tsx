import type { ListingListItem } from "@avto05/types";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { FilterSheet, type SearchFilters } from "../../components/FilterSheet";
import { ListingCard } from "../../components/ListingCard";
import { listingsApi, type ListingListParams } from "../../lib/api/listings";
import { colors, fontSize, radius, spacing } from "../../lib/theme";

function filtersToParams(q: string, f: SearchFilters): ListingListParams {
  return {
    q: q.trim() === "" ? undefined : q.trim(),
    brandId: f.brandId,
    modelId: f.modelId,
    regionId: f.regionId,
    priceFrom: f.priceFrom,
    priceTo: f.priceTo,
    yearFrom: f.yearFrom,
    yearTo: f.yearTo,
    limit: 20,
  };
}

export default function SearchScreen() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState<SearchFilters>({});
  const [items, setItems] = useState<ListingListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const submit = useCallback(
    async (next: { q: string; filters: SearchFilters }) => {
      setLoading(true);
      setError(null);
      try {
        const res = await listingsApi.list(filtersToParams(next.q, next.filters));
        setItems(res.items);
        setSubmitted(true);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Не удалось выполнить поиск");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  useEffect(() => {
    submit({ q: "", filters: {} });
  }, [submit]);

  const handleSubmit = useCallback(() => {
    submit({ q, filters });
  }, [submit, q, filters]);

  const handleApplyFilters = useCallback(
    (f: SearchFilters) => {
      setFilters(f);
      setFilterOpen(false);
      submit({ q, filters: f });
    },
    [submit, q],
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    submit({ q, filters });
  }, [submit, q, filters]);

  const activeFiltersCount = Object.values(filters).filter(
    (v) => v !== undefined && v !== "",
  ).length;

  return (
    <View style={styles.root}>
      <View style={styles.searchRow}>
        <TextInput
          value={q}
          onChangeText={setQ}
          onSubmitEditing={handleSubmit}
          returnKeyType="search"
          placeholder="Поиск по марке или модели"
          placeholderTextColor={colors.mutedText}
          style={styles.searchInput}
          testID="search-input"
        />
        <Pressable
          onPress={() => setFilterOpen(true)}
          style={styles.filterBtn}
          testID="search-filters-open"
        >
          <Text style={styles.filterBtnText}>
            Фильтры{activeFiltersCount > 0 ? ` · ${activeFiltersCount}` : ""}
          </Text>
        </Pressable>
      </View>

      <Pressable onPress={handleSubmit} style={styles.submitBtn} testID="search-submit">
        <Text style={styles.submitBtnText}>Найти</Text>
      </Pressable>

      {loading && !refreshing ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.brandRed} />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.error}>{error}</Text>
        </View>
      ) : (
        <FlatList
          testID="search-results"
          data={items}
          keyExtractor={(item: ListingListItem) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.brandRed}
            />
          }
          renderItem={({ item }: { item: ListingListItem }) => (
            <ListingCard
              item={item}
              testID={`search-card-${item.shortId}`}
              onPress={() =>
                router.push({
                  pathname: "/listing/[shortId]",
                  params: { shortId: item.shortId },
                })
              }
            />
          )}
          ListEmptyComponent={
            submitted ? (
              <View style={styles.center} testID="search-empty">
                <Text style={styles.muted}>По запросу ничего не найдено</Text>
              </View>
            ) : null
          }
        />
      )}

      <FilterSheet
        visible={filterOpen}
        initial={filters}
        onClose={() => setFilterOpen(false)}
        onApply={handleApplyFilters}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  searchRow: { flexDirection: "row", gap: spacing[2], padding: spacing[3] },
  searchInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    color: colors.text,
    fontSize: fontSize.base,
    backgroundColor: colors.bg,
  },
  filterBtn: {
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: "center",
  },
  filterBtnText: { color: colors.text, fontWeight: "600", fontSize: fontSize.sm },
  submitBtn: {
    backgroundColor: colors.brandRed,
    marginHorizontal: spacing[3],
    marginBottom: spacing[2],
    paddingVertical: spacing[3],
    borderRadius: radius.md,
    alignItems: "center",
  },
  submitBtnText: { color: colors.bg, fontWeight: "700", fontSize: fontSize.base },
  list: { padding: spacing[3], gap: spacing[3], flexGrow: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing[4] },
  muted: { fontSize: fontSize.sm, color: colors.mutedText },
  error: { color: colors.danger },
});
