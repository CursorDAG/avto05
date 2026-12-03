import type { ListingDto } from '@avto05/types';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ListingCard, formatPrice } from '../../components/ListingCard';
import { chatApi } from '../../lib/api/chat';
import { favoritesApi } from '../../lib/api/favorites';
import { listingsApi, type SimilarListingItem } from '../../lib/api/listings';
import { useSession } from '../../lib/session';
import { colors, fontSize, radius, spacing } from '../../lib/theme';

const FUEL_LABELS: Record<string, string> = {
  PETROL: 'Бензин',
  DIESEL: 'Дизель',
  HYBRID: 'Гибрид',
  ELECTRIC: 'Электро',
  GAS: 'Газ',
  GAS_PETROL: 'Газ/бензин',
};

const TRANSMISSION_LABELS: Record<string, string> = {
  MANUAL: 'МКПП',
  AUTOMATIC: 'АКПП',
  ROBOT: 'Робот',
  CVT: 'Вариатор',
};

const DRIVE_LABELS: Record<string, string> = {
  FRONT: 'Передний',
  REAR: 'Задний',
  ALL: 'Полный',
};

const BODY_LABELS: Record<string, string> = {
  SEDAN: 'Седан',
  HATCHBACK: 'Хетчбэк',
  SUV: 'Внедорожник',
  CROSSOVER: 'Кроссовер',
  WAGON: 'Универсал',
  COUPE: 'Купе',
  CABRIOLET: 'Кабриолет',
  PICKUP: 'Пикап',
  VAN: 'Минивэн',
  MINIVAN: 'Минивэн',
  LIFTBACK: 'Лифтбэк',
};

const CONDITION_LABELS: Record<string, string> = {
  NEW: 'Новый',
  USED: 'С пробегом',
  AFTER_ACCIDENT: 'После ДТП',
};

function label(map: Record<string, string>, key: string | null | undefined): string {
  if (!key) return '—';
  return map[key] ?? key;
}

const screenWidth = Dimensions.get('window').width;

export default function ListingDetailScreen() {
  const { shortId } = useLocalSearchParams<{ shortId: string }>();
  const router = useRouter();
  const { isAuthenticated } = useSession();
  const [listing, setListing] = useState<ListingDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [similar, setSimilar] = useState<SimilarListingItem[]>([]);
  const [favorited, setFavorited] = useState(false);
  const [favBusy, setFavBusy] = useState(false);
  const [phoneBusy, setPhoneBusy] = useState(false);

  useEffect(() => {
    if (!shortId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    listingsApi
      .byShortId(shortId)
      .then((data) => {
        if (cancelled) return;
        setListing(data);
        listingsApi
          .similar(data.id, 8)
          .then((res) => {
            if (!cancelled) setSimilar(res.items);
          })
          .catch(() => undefined);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Не удалось загрузить');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [shortId]);

  const handleCall = useCallback(async () => {
    if (!listing || !listing.hasContactPhone || phoneBusy) return;
    setPhoneBusy(true);
    try {
      const contact = await listingsApi.revealContact(listing.id);
      await Linking.openURL(`tel:${contact.phone}`);
    } catch {
      Alert.alert('Не удалось получить номер', 'Попробуйте написать продавцу в чате.');
    } finally {
      setPhoneBusy(false);
    }
  }, [listing, phoneBusy]);

  const handleChat = useCallback(async () => {
    if (!listing) return;
    if (!isAuthenticated) {
      router.push('/auth/login');
      return;
    }
    try {
      // Идём через /conversations/start: диалог создаётся или переиспользуется,
      // а не открывается по id объявления (раньше кнопка вела в несуществующий чат).
      const { conversationId } = await chatApi.ensureConversation(listing.id);
      router.push({ pathname: '/chat/[id]', params: { id: conversationId } });
    } catch (e) {
      Alert.alert('Не удалось открыть чат', e instanceof Error ? e.message : 'Попробуйте позже.');
    }
  }, [router, listing, isAuthenticated]);

  const handleToggleFav = useCallback(async () => {
    if (!listing || favBusy) return;
    if (!isAuthenticated) {
      router.push('/auth/login');
      return;
    }
    setFavBusy(true);
    const previous = favorited;
    setFavorited(!previous);
    try {
      const res = previous
        ? await favoritesApi.remove(listing.id)
        : await favoritesApi.add(listing.id);
      setFavorited(res.favorited);
    } catch {
      setFavorited(previous);
    } finally {
      setFavBusy(false);
    }
  }, [listing, favorited, favBusy, isAuthenticated, router]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.brandRed} />
      </View>
    );
  }

  if (error || !listing) {
    return (
      <View style={styles.center} testID="listing-error">
        <Text style={styles.error}>{error ?? 'Объявление не найдено'}</Text>
      </View>
    );
  }

  const photos = listing.photos.length > 0 ? listing.photos : null;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View testID="listing-gallery" style={styles.gallery}>
        {photos ? (
          <FlatList
            data={photos}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyExtractor={(p) => p.id}
            renderItem={({ item }) => (
              <Image
                source={{ uri: item.url }}
                style={[styles.heroImage, { width: screenWidth }]}
                accessibilityIgnoresInvertColors
              />
            )}
          />
        ) : (
          <View style={[styles.heroImage, styles.heroPlaceholder, { width: screenWidth }]}>
            <Text style={styles.muted}>Нет фото</Text>
          </View>
        )}
      </View>

      <View style={styles.body}>
        <Text style={styles.title} testID="listing-title">
          {listing.title}
        </Text>
        <Text style={styles.price} testID="listing-price">
          {formatPrice(listing.price, listing.currency)}
        </Text>

        <Text style={styles.subtitle}>
          {listing.brandName} {listing.modelName} · {listing.year}
        </Text>
        <Text style={styles.muted}>
          {listing.cityName}, {listing.regionName}
        </Text>

        <View style={styles.actionsRow}>
          <Pressable
            onPress={() => void handleCall()}
            disabled={!listing.hasContactPhone || phoneBusy}
            accessibilityState={{ disabled: !listing.hasContactPhone }}
            style={[styles.btnPrimary, !listing.hasContactPhone && styles.btnDisabled]}
            testID="listing-call"
          >
            <Text style={styles.btnPrimaryText}>{phoneBusy ? 'Загружаем…' : 'Позвонить'}</Text>
          </Pressable>
          <Pressable
            onPress={() => void handleChat()}
            style={styles.btnSecondary}
            testID="listing-chat"
          >
            <Text style={styles.btnSecondaryText}>Написать</Text>
          </Pressable>
          <Pressable
            onPress={handleToggleFav}
            style={styles.btnIcon}
            testID="listing-fav"
            accessibilityState={{ selected: favorited }}
          >
            <Text style={[styles.btnIconText, favorited && styles.btnIconActive]}>
              {favorited ? '★' : '☆'}
            </Text>
          </Pressable>
        </View>

        {!listing.hasContactPhone ? (
          <Text style={styles.phoneNotice} testID="listing-no-phone">
            Продавец не указал телефон — напишите в чат, он пришлёт номер в диалоге.
          </Text>
        ) : null}
        {listing.hasContactPhone && !listing.contactPhoneVerified ? (
          <Text style={styles.phoneWarning} testID="listing-unverified-phone">
            Номер не подтверждён площадкой — будьте внимательны: проверяйте документы и не
            переводите предоплату.
          </Text>
        ) : null}

        <View style={styles.divider} />
        <Text style={styles.sectionTitle}>Характеристики</Text>
        <View style={styles.specsGrid}>
          <SpecCell
            label="Пробег"
            value={listing.mileage === null ? '—' : `${listing.mileage.toLocaleString('ru-RU')} км`}
          />
          <SpecCell label="Коробка" value={label(TRANSMISSION_LABELS, listing.transmission)} />
          <SpecCell label="Кузов" value={label(BODY_LABELS, listing.bodyType)} />
          <SpecCell label="Топливо" value={label(FUEL_LABELS, listing.fuelType)} />
          <SpecCell label="Привод" value={label(DRIVE_LABELS, listing.drive)} />
          <SpecCell
            label="Двигатель"
            value={
              listing.engineVolume !== undefined && listing.engineVolume !== null
                ? `${listing.engineVolume} л${
                    listing.enginePower ? ` · ${listing.enginePower} л.с.` : ''
                  }`
                : listing.enginePower
                  ? `${listing.enginePower} л.с.`
                  : '—'
            }
          />
          <SpecCell label="Цвет" value={listing.color || '—'} />
          <SpecCell label="Состояние" value={label(CONDITION_LABELS, listing.condition)} />
        </View>

        <View style={styles.divider} />
        <Text style={styles.sectionTitle}>Описание</Text>
        <Text style={styles.description}>{listing.description}</Text>

        <View style={styles.divider} />
        <Text style={styles.sectionTitle}>Продавец</Text>
        <View style={styles.sellerRow}>
          <View>
            <Text style={styles.sellerName}>Пользователь</Text>
            <Text style={styles.muted}>{listing.cityName}</Text>
          </View>
        </View>

        {similar.length > 0 ? (
          <>
            <View style={styles.divider} />
            <Text style={styles.sectionTitle}>Похожие</Text>
            <FlatList
              data={similar}
              horizontal
              keyExtractor={(s) => s.id}
              showsHorizontalScrollIndicator={false}
              testID="listing-similar"
              contentContainerStyle={styles.similarRow}
              renderItem={({ item }) => (
                <ListingCard
                  item={item}
                  variant="compact"
                  testID={`listing-similar-${item.shortId}`}
                  onPress={() =>
                    router.push({
                      pathname: '/listing/[shortId]',
                      params: { shortId: item.shortId },
                    })
                  }
                />
              )}
            />
          </>
        ) : null}
      </View>
    </ScrollView>
  );
}

function SpecCell({ label: l, value }: { label: string; value: string }) {
  return (
    <View style={styles.specCell}>
      <Text style={styles.specLabel}>{l}</Text>
      <Text style={styles.specValue} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingBottom: spacing[8], backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing[4] },
  gallery: { backgroundColor: colors.bgMuted },
  heroImage: { height: 280, backgroundColor: colors.bgMuted },
  heroPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  body: { padding: spacing[4], gap: spacing[2] },
  title: { fontSize: fontSize.xl, fontWeight: '700', color: colors.text },
  price: { fontSize: fontSize['3xl'], fontWeight: '700', color: colors.brandRed },
  subtitle: { fontSize: fontSize.base, color: colors.text },
  muted: { fontSize: fontSize.sm, color: colors.mutedText },
  phoneNotice: { fontSize: fontSize.sm, color: colors.mutedText, marginTop: spacing[1] },
  phoneWarning: { fontSize: fontSize.sm, color: colors.warning, marginTop: spacing[1] },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing[3] },
  sectionTitle: { fontSize: fontSize.lg, fontWeight: '600', color: colors.text },
  description: { fontSize: fontSize.base, color: colors.text, lineHeight: 22 },
  actionsRow: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[2] },
  btnPrimary: {
    flex: 1,
    backgroundColor: colors.brandRed,
    paddingVertical: spacing[3],
    borderRadius: radius.md,
    alignItems: 'center',
  },
  btnPrimaryText: { color: colors.bg, fontWeight: '700' },
  btnDisabled: { opacity: 0.5 },
  btnSecondary: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingVertical: spacing[3],
    borderRadius: radius.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  btnSecondaryText: { color: colors.text, fontWeight: '600' },
  btnIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  btnIconText: { fontSize: fontSize['2xl'], color: colors.mutedText },
  btnIconActive: { color: colors.brandRed },
  specsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  specCell: {
    width: '48%',
    backgroundColor: colors.bgMuted,
    padding: spacing[3],
    borderRadius: radius.md,
  },
  specLabel: { fontSize: fontSize.xs, color: colors.mutedText, marginBottom: spacing[1] },
  specValue: { fontSize: fontSize.base, color: colors.text, fontWeight: '500' },
  sellerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sellerName: { fontSize: fontSize.base, fontWeight: '600', color: colors.text },
  similarRow: { paddingVertical: spacing[2] },
  error: { color: colors.danger },
});
