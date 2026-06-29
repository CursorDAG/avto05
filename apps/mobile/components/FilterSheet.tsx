import type { BrandDto, ModelDto, RegionDto } from "@avto05/types";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { catalogApi } from "../lib/api/catalog";
import { colors, fontSize, radius, spacing } from "../lib/theme";

export type SearchFilters = {
  brandId?: string;
  modelId?: string;
  regionId?: string;
  priceFrom?: number;
  priceTo?: number;
  yearFrom?: number;
  yearTo?: number;
};

export type FilterSheetProps = {
  visible: boolean;
  initial: SearchFilters;
  onClose: () => void;
  onApply: (filters: SearchFilters) => void;
};

function toIntOrUndef(text: string): number | undefined {
  const v = text.trim();
  if (v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : undefined;
}

function toNumOrUndef(text: string): number | undefined {
  const v = text.trim();
  if (v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

export function FilterSheet({ visible, initial, onClose, onApply }: FilterSheetProps) {
  const [brands, setBrands] = useState<BrandDto[]>([]);
  const [models, setModels] = useState<ModelDto[]>([]);
  const [regions, setRegions] = useState<RegionDto[]>([]);
  const [brandId, setBrandId] = useState<string | undefined>(initial.brandId);
  const [modelId, setModelId] = useState<string | undefined>(initial.modelId);
  const [regionId, setRegionId] = useState<string | undefined>(initial.regionId);
  const [priceFrom, setPriceFrom] = useState<string>(
    initial.priceFrom !== undefined ? String(initial.priceFrom) : "",
  );
  const [priceTo, setPriceTo] = useState<string>(
    initial.priceTo !== undefined ? String(initial.priceTo) : "",
  );
  const [yearFrom, setYearFrom] = useState<string>(
    initial.yearFrom !== undefined ? String(initial.yearFrom) : "",
  );
  const [yearTo, setYearTo] = useState<string>(
    initial.yearTo !== undefined ? String(initial.yearTo) : "",
  );
  const [loadingBrands, setLoadingBrands] = useState(false);
  const [loadingModels, setLoadingModels] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setLoadingBrands(true);
    Promise.all([catalogApi.brands(), catalogApi.regions()])
      .then(([b, r]) => {
        if (cancelled) return;
        setBrands(b.items);
        setRegions(r.items);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoadingBrands(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visible]);

  useEffect(() => {
    if (!brandId) {
      setModels([]);
      return;
    }
    let cancelled = false;
    setLoadingModels(true);
    catalogApi
      .models(brandId)
      .then((res) => {
        if (!cancelled) setModels(res.items);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoadingModels(false);
      });
    return () => {
      cancelled = true;
    };
  }, [brandId]);

  function handleApply() {
    onApply({
      brandId,
      modelId,
      regionId,
      priceFrom: toNumOrUndef(priceFrom),
      priceTo: toNumOrUndef(priceTo),
      yearFrom: toIntOrUndef(yearFrom),
      yearTo: toIntOrUndef(yearTo),
    });
  }

  function handleReset() {
    setBrandId(undefined);
    setModelId(undefined);
    setRegionId(undefined);
    setPriceFrom("");
    setPriceTo("");
    setYearFrom("");
    setYearTo("");
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} testID="filter-sheet">
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Фильтры</Text>
          <Pressable onPress={onClose} testID="filter-close">
            <Text style={styles.headerClose}>Закрыть</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          <Text style={styles.sectionTitle}>Бренд</Text>
          {loadingBrands ? (
            <ActivityIndicator color={colors.brandRed} />
          ) : (
            <FlatList
              data={brands}
              horizontal
              keyExtractor={(b) => b.id}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    setBrandId((prev) => (prev === item.id ? undefined : item.id));
                    setModelId(undefined);
                  }}
                  style={[styles.chip, brandId === item.id && styles.chipActive]}
                  testID={`filter-brand-${item.slug}`}
                >
                  <Text
                    style={[styles.chipText, brandId === item.id && styles.chipTextActive]}
                  >
                    {item.name}
                  </Text>
                </Pressable>
              )}
            />
          )}

          {brandId ? (
            <>
              <Text style={styles.sectionTitle}>Модель</Text>
              {loadingModels ? (
                <ActivityIndicator color={colors.brandRed} />
              ) : (
                <FlatList
                  data={models}
                  horizontal
                  keyExtractor={(m) => m.id}
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipRow}
                  renderItem={({ item }) => (
                    <Pressable
                      onPress={() =>
                        setModelId((prev) => (prev === item.id ? undefined : item.id))
                      }
                      style={[styles.chip, modelId === item.id && styles.chipActive]}
                      testID={`filter-model-${item.slug}`}
                    >
                      <Text
                        style={[styles.chipText, modelId === item.id && styles.chipTextActive]}
                      >
                        {item.name}
                      </Text>
                    </Pressable>
                  )}
                />
              )}
            </>
          ) : null}

          <Text style={styles.sectionTitle}>Регион</Text>
          <FlatList
            data={regions}
            horizontal
            keyExtractor={(r) => r.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
            renderItem={({ item }) => (
              <Pressable
                onPress={() =>
                  setRegionId((prev) => (prev === item.id ? undefined : item.id))
                }
                style={[styles.chip, regionId === item.id && styles.chipActive]}
                testID={`filter-region-${item.iso}`}
              >
                <Text
                  style={[styles.chipText, regionId === item.id && styles.chipTextActive]}
                >
                  {item.name}
                </Text>
              </Pressable>
            )}
          />

          <Text style={styles.sectionTitle}>Цена, ₽</Text>
          <View style={styles.rangeRow}>
            <TextInput
              value={priceFrom}
              onChangeText={setPriceFrom}
              placeholder="от"
              placeholderTextColor={colors.mutedText}
              keyboardType="numeric"
              style={styles.input}
              testID="filter-price-from"
            />
            <TextInput
              value={priceTo}
              onChangeText={setPriceTo}
              placeholder="до"
              placeholderTextColor={colors.mutedText}
              keyboardType="numeric"
              style={styles.input}
              testID="filter-price-to"
            />
          </View>

          <Text style={styles.sectionTitle}>Год выпуска</Text>
          <View style={styles.rangeRow}>
            <TextInput
              value={yearFrom}
              onChangeText={setYearFrom}
              placeholder="от"
              placeholderTextColor={colors.mutedText}
              keyboardType="numeric"
              style={styles.input}
              testID="filter-year-from"
            />
            <TextInput
              value={yearTo}
              onChangeText={setYearTo}
              placeholder="до"
              placeholderTextColor={colors.mutedText}
              keyboardType="numeric"
              style={styles.input}
              testID="filter-year-to"
            />
          </View>
        </ScrollView>

        <View style={styles.footer}>
          <Pressable onPress={handleReset} style={styles.btnGhost} testID="filter-reset">
            <Text style={styles.btnGhostText}>Сбросить</Text>
          </Pressable>
          <Pressable onPress={handleApply} style={styles.btnPrimary} testID="filter-apply">
            <Text style={styles.btnPrimaryText}>Применить</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: spacing[4],
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: { fontSize: fontSize.lg, fontWeight: "700", color: colors.text },
  headerClose: { color: colors.brandRed, fontWeight: "600" },
  scrollContent: { padding: spacing[4], gap: spacing[2] },
  sectionTitle: {
    fontSize: fontSize.sm,
    fontWeight: "600",
    color: colors.text,
    marginTop: spacing[3],
    marginBottom: spacing[2],
  },
  chipRow: { gap: spacing[2], paddingVertical: spacing[1] },
  chip: {
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    marginRight: spacing[2],
  },
  chipActive: { backgroundColor: colors.brandRed, borderColor: colors.brandRed },
  chipText: { fontSize: fontSize.sm, color: colors.text },
  chipTextActive: { color: colors.bg, fontWeight: "600" },
  rangeRow: { flexDirection: "row", gap: spacing[2] },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    color: colors.text,
    fontSize: fontSize.base,
  },
  footer: {
    flexDirection: "row",
    gap: spacing[2],
    padding: spacing[4],
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  btnPrimary: {
    flex: 1,
    backgroundColor: colors.brandRed,
    borderRadius: radius.md,
    paddingVertical: spacing[3],
    alignItems: "center",
  },
  btnPrimaryText: { color: colors.bg, fontWeight: "700", fontSize: fontSize.base },
  btnGhost: {
    flex: 1,
    borderRadius: radius.md,
    paddingVertical: spacing[3],
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
  },
  btnGhostText: { color: colors.text, fontWeight: "600", fontSize: fontSize.base },
});
