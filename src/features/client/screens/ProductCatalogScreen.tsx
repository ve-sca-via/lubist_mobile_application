import Ionicons from '@expo/vector-icons/Ionicons';
import { RouteProp, StackActions, useIsFocused, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { parseBannerLink } from '@/features/client/bannerLinks';
import { ProductCard, useCardCart } from '@/features/client/components/shop/ProductCard';
import {
  BannerCarousel,
  CategoryTiles,
  CollectionSection,
  OfferRow,
  PAGE_PADDING,
  SectionHeader,
} from '@/features/client/components/shop/ShopBlocks';
import { FilterSheet, SORTS, SortSheet, appliedCount } from '@/features/client/components/shop/ShopSheets';
import type { ClientStackParamList } from '@/navigation/navigation.types';
import {
  useProductCart,
  useProductPages,
  useShopHome,
  type Product,
  type ProductFilters,
  type ProductSort,
  type ShopBanner,
} from '@/services/api/hooks/useProductsAPI';
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue';
import { shopColors as c } from '@/theme/palette';

type Navigation = NativeStackNavigationProp<ClientStackParamList>;
type Route = RouteProp<ClientStackParamList, 'ProductCatalog'>;

const GRID_GAP = 12;
const BAR_HEIGHT = 56;

export function ProductCatalogScreen() {
  const { params } = useRoute<Route>();
  const insets = useSafeAreaInsets();
  return (
    <ShopView
      bottomInset={insets.bottom}
      canGoBack
      initialBrand={params?.brand}
      initialCategory={params?.category}
      initialSearch={params?.search}
    />
  );
}

/**
 * The shop. With nothing chosen it is the shop home: the admin's banners,
 * offers, category tiles and collections, then every product. Choosing a
 * category, searching, sorting or filtering turns it into a listing.
 */
export function ShopView({
  bottomInset,
  canGoBack = false,
  initialCategory,
  initialSearch,
  initialBrand,
}: {
  /** Space the screen's bottom edge takes: the tab bar, or the phone's home indicator. */
  bottomInset: number;
  canGoBack?: boolean;
  initialCategory?: string;
  initialSearch?: string;
  initialBrand?: string;
}) {
  const navigation = useNavigation<Navigation>();
  const focused = useIsFocused();
  const { width } = useWindowDimensions();
  const columns = width >= 600 ? 3 : 2;
  const cardWidth = (width - PAGE_PADDING * 2 - GRID_GAP * (columns - 1)) / columns;

  const [category, setCategory] = useState(initialCategory);
  const [searchText, setSearchText] = useState(initialSearch ?? '');
  const search = useDebouncedValue(searchText.trim());
  const [sort, setSort] = useState<ProductSort>('relevance');
  const [narrow, setNarrow] = useState<ProductFilters>(() => (initialBrand ? { brands: [initialBrand] } : {}));
  const [sheet, setSheet] = useState<'sort' | 'filter' | null>(null);

  const filters = useMemo<ProductFilters>(
    () => ({ ...narrow, category, search: search || undefined, sort }),
    [narrow, category, search, sort],
  );
  const filtered = appliedCount(narrow);
  const isHome = !category && !search && sort === 'relevance' && filtered === 0;

  const shop = useShopHome();
  const pages = useProductPages(filters);
  const products = useMemo(() => pages.data?.pages.flatMap((page) => page.products) ?? [], [pages.data]);
  const total = pages.data?.pages[0]?.total ?? null;
  const cart = useCardCart();
  const cartCount = useProductCart().data?.item_count ?? 0;

  const openListing = useCallback(
    (params: ClientStackParamList['ProductCatalog']) =>
      navigation.dispatch(StackActions.push('ProductCatalog', params)),
    [navigation],
  );
  const openCategory = useCallback((name: string) => openListing({ category: name }), [openListing]);

  const openBanner = useCallback(
    (banner: ShopBanner) => {
      const raw = banner.link_url?.trim();
      if (!raw) return;
      if (/^https?:\/\//i.test(raw)) {
        Linking.openURL(raw).catch(() => {});
        return;
      }
      const target = parseBannerLink(raw);
      if (target?.type === 'product') navigation.navigate('ProductDetail', { productId: target.id, slug: target.slug });
      else if (target?.type === 'catalog') openListing(target);
      else if (target?.type === 'offers') navigation.navigate('Offers');
      else if (target?.type === 'salon')
        navigation.navigate('SalonDetails', { salon: { id: target.id, name: '', location: '', rating: '' } });
    },
    [navigation, openListing],
  );

  const clearAll = () => {
    setNarrow({});
    setSearchText('');
    setSort('relevance');
  };

  const renderProduct = useCallback(
    ({ item }: { item: Product }) => (
      <ProductCard
        product={item}
        width={cardWidth}
        quantity={cart.quantities.get(item.id) ?? 0}
        busy={cart.busy.has(item.id)}
        onOpen={cart.open}
        onAdd={cart.add}
        onDecrease={cart.decrease}
      />
    ),
    [cardWidth, cart],
  );

  const home = shop.data;
  const categories = home?.categories ?? [];
  const heading = category ?? (search ? `Results for “${search}”` : 'All products');

  const header = (
    <View style={styles.headerBlocks}>
      {isHome && home ? (
        <>
          <BannerCarousel active={focused} banners={home.banners} onPress={openBanner} />
          {home.offers.length > 0 ? (
            <View>
              <SectionHeader subtitle="Apply the code at checkout" title="Offers for you" />
              <OfferRow offers={home.offers} />
            </View>
          ) : null}
          <CategoryTiles categories={categories} onPress={openCategory} />
          {home.collections.map((collection) => (
            <CollectionSection cart={cart} collection={collection} key={collection.id} onCategory={openCategory} />
          ))}
        </>
      ) : !isHome && categories.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
          {[undefined, ...categories.map((cat) => cat.name)].map((name) => {
            const selected = name === category;
            return (
              <Pressable
                accessibilityState={{ selected }}
                key={name ?? 'all'}
                onPress={() => setCategory(name)}
                style={[styles.pill, selected && styles.pillSelected]}
              >
                <Text style={[styles.pillText, selected && styles.pillTextSelected]}>{name ?? 'All'}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
      <View style={styles.listingHead}>
        <Text numberOfLines={1} style={styles.listingTitle}>
          {heading}
        </Text>
        {total != null ? (
          <Text style={styles.count}>
            {total} {total === 1 ? 'product' : 'products'}
          </Text>
        ) : null}
      </View>
    </View>
  );

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <View style={styles.topBar}>
        {canGoBack ? (
          <Pressable accessibilityLabel="Back" hitSlop={10} onPress={() => navigation.goBack()}>
            <Ionicons color={c.ink} name="arrow-back" size={24} />
          </Pressable>
        ) : null}
        <View style={styles.search}>
          <Ionicons color={c.muted} name="search-outline" size={18} />
          <TextInput
            accessibilityLabel="Search products"
            onChangeText={setSearchText}
            placeholder="Search products and brands"
            placeholderTextColor="#9CA3AF"
            returnKeyType="search"
            style={styles.searchInput}
            value={searchText}
          />
          {searchText ? (
            <Pressable accessibilityLabel="Clear search" hitSlop={10} onPress={() => setSearchText('')}>
              <Ionicons color={c.muted} name="close-circle" size={18} />
            </Pressable>
          ) : null}
        </View>
        <Pressable accessibilityLabel="Cart" hitSlop={10} onPress={() => navigation.navigate('Cart')}>
          <Ionicons color={c.ink} name="bag-outline" size={24} />
          {cartCount > 0 ? (
            <View style={styles.cartBadge}>
              <Text style={styles.cartBadgeText}>{cartCount}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>

      <FlatList
        key={columns}
        data={products}
        keyExtractor={productKey}
        renderItem={renderProduct}
        numColumns={columns}
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={[styles.listContent, { paddingBottom: bottomInset + BAR_HEIGHT + 24 }]}
        ListHeaderComponent={header}
        ListEmptyComponent={
          pages.isLoading ? (
            <ActivityIndicator color={c.accent} size="large" style={styles.loader} />
          ) : pages.isError ? (
            <Text style={styles.empty}>Couldn’t load products. Pull down to try again.</Text>
          ) : (
            <View style={styles.emptyBox}>
              <Text style={styles.empty}>No products match.</Text>
              {filtered > 0 || search ? (
                <Pressable onPress={clearAll} style={styles.emptyButton}>
                  <Text style={styles.emptyButtonText}>Clear filters</Text>
                </Pressable>
              ) : null}
            </View>
          )
        }
        ListFooterComponent={
          pages.isFetchingNextPage ? <ActivityIndicator color={c.accent} style={styles.loader} /> : null
        }
        onEndReached={() => {
          if (pages.hasNextPage && !pages.isFetchingNextPage) pages.fetchNextPage();
        }}
        onEndReachedThreshold={0.6}
        refreshControl={
          <RefreshControl
            colors={[c.accent]}
            onRefresh={() => {
              shop.refetch();
              pages.refetch();
            }}
            refreshing={pages.isRefetching && !pages.isFetchingNextPage}
          />
        }
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
      />

      <View style={[styles.bar, { bottom: bottomInset }]}>
        <Pressable onPress={() => setSheet('sort')} style={styles.barButton}>
          <Ionicons color={c.ink} name="swap-vertical" size={18} />
          <View>
            <Text style={styles.barLabel}>Sort</Text>
            <Text style={styles.barValue}>{SORTS[sort]}</Text>
          </View>
        </Pressable>
        <View style={styles.barDivider} />
        <Pressable onPress={() => setSheet('filter')} style={styles.barButton}>
          <Ionicons color={c.ink} name="options-outline" size={18} />
          <View>
            <Text style={styles.barLabel}>Filter</Text>
            <Text style={styles.barValue}>{filtered ? `${filtered} applied` : 'None'}</Text>
          </View>
        </Pressable>
      </View>

      <SortSheet onChange={setSort} onClose={() => setSheet(null)} value={sort} visible={sheet === 'sort'} />
      <FilterSheet filters={filters} onApply={setNarrow} onClose={() => setSheet(null)} visible={sheet === 'filter'} />
    </SafeAreaView>
  );
}

const productKey = (product: Product) => product.id;

const styles = StyleSheet.create({
  safeArea: { backgroundColor: c.page, flex: 1 },
  topBar: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    paddingBottom: 8,
    paddingHorizontal: PAGE_PADDING,
    paddingTop: 6,
  },
  search: {
    alignItems: 'center',
    backgroundColor: c.chip,
    borderRadius: 999,
    flex: 1,
    flexDirection: 'row',
    gap: 8,
    height: 42,
    paddingHorizontal: 14,
  },
  searchInput: { color: c.ink, flex: 1, fontFamily: 'Inter_400Regular', fontSize: 14, paddingVertical: 0 },
  cartBadge: {
    alignItems: 'center',
    backgroundColor: c.accent,
    borderColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 2,
    height: 20,
    justifyContent: 'center',
    minWidth: 20,
    paddingHorizontal: 3,
    position: 'absolute',
    right: -9,
    top: -8,
  },
  cartBadgeText: { color: '#FFFFFF', fontFamily: 'Inter_700Bold', fontSize: 10 },
  listContent: { paddingTop: 4 },
  headerBlocks: { gap: 24, paddingBottom: 12 },
  pills: { gap: 8, paddingHorizontal: PAGE_PADDING },
  pill: { backgroundColor: c.chip, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  pillSelected: { backgroundColor: c.ink },
  pillText: { color: c.ink, fontFamily: 'Inter_500Medium', fontSize: 13 },
  pillTextSelected: { color: '#FFFFFF' },
  listingHead: {
    alignItems: 'baseline',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
    paddingHorizontal: PAGE_PADDING,
  },
  listingTitle: { color: c.ink, flexShrink: 1, fontFamily: 'Montserrat_700Bold', fontSize: 18 },
  count: { color: c.muted, fontFamily: 'Inter_400Regular', fontSize: 13 },
  gridRow: { gap: GRID_GAP, marginBottom: 20, paddingHorizontal: PAGE_PADDING },
  loader: { marginVertical: 24 },
  emptyBox: { alignItems: 'center', gap: 12 },
  empty: {
    color: c.muted,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    paddingHorizontal: PAGE_PADDING,
    paddingTop: 24,
    textAlign: 'center',
  },
  emptyButton: { backgroundColor: c.ink, borderRadius: 10, paddingHorizontal: 18, paddingVertical: 10 },
  emptyButtonText: { color: '#FFFFFF', fontFamily: 'Inter_700Bold', fontSize: 13 },
  bar: {
    backgroundColor: '#FFFFFF',
    borderTopColor: '#EFEFEF',
    borderTopWidth: 1,
    flexDirection: 'row',
    height: BAR_HEIGHT,
    left: 0,
    position: 'absolute',
    right: 0,
  },
  barButton: { alignItems: 'center', flex: 1, flexDirection: 'row', gap: 10, justifyContent: 'center' },
  barDivider: { backgroundColor: '#EFEFEF', marginVertical: 12, width: 1 },
  barLabel: { color: c.ink, fontFamily: 'Inter_700Bold', fontSize: 13 },
  barValue: { color: c.muted, fontFamily: 'Inter_400Regular', fontSize: 11 },
});
