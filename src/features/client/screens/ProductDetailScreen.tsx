import Ionicons from '@expo/vector-icons/Ionicons';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  FlatList,
  Image,
  LayoutAnimation,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { RelatedProductsSection } from '@/features/client/components/RelatedProductsSection';
import { useCardCart } from '@/features/client/components/shop/ProductCard';
import { OfferRow, PAGE_PADDING, ProductRow, SectionHeader } from '@/features/client/components/shop/ShopBlocks';
import type { ClientStackParamList } from '@/navigation/navigation.types';
import { resolveImageUrl } from '@/services/api/imageUrl';
import {
  effectivePrice,
  formatPrice,
  isInStock,
  originalPrice,
  savingPercent,
  useAddFavoriteProduct,
  useFavoriteProducts,
  useProduct,
  useProductBySlug,
  useProductCart,
  useRemoveFavoriteProduct,
  useShopHome,
  type Product,
} from '@/services/api/hooks/useProductsAPI';
import { useReduceMotion } from '@/shared/hooks/useReduceMotion';
import { useAuth } from '@/store/AuthContext';
import { shopColors as c } from '@/theme/palette';

type Navigation = NativeStackNavigationProp<ClientStackParamList>;
type Route = RouteProp<ClientStackParamList, 'ProductDetail'>;

export function ProductDetailScreen() {
  const navigation = useNavigation<Navigation>();
  const { params } = useRoute<Route>();
  const byId = useProduct(params?.productId);
  const bySlug = useProductBySlug(params?.productId ? undefined : params?.slug);
  const query = params?.productId ? byId : bySlug;
  const product = query.data?.product;
  const cartCount = useProductCart().data?.item_count ?? 0;

  const header = (right?: ReactNode) => (
    <View style={styles.header}>
      <Pressable accessibilityLabel="Back" hitSlop={10} onPress={() => navigation.goBack()}>
        <Ionicons color={c.ink} name="arrow-back" size={24} />
      </Pressable>
      <View style={styles.headerRight}>
        {right}
        <Pressable accessibilityLabel="Cart" hitSlop={10} onPress={() => navigation.navigate('Cart')}>
          <Ionicons color={c.ink} name="bag-outline" size={24} />
          {cartCount > 0 ? (
            <View style={styles.cartBadge}>
              <Text style={styles.cartBadgeText}>{cartCount}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>
    </View>
  );

  if (query.isLoading) {
    return (
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
        {header()}
        <ActivityIndicator color={c.accent} size="large" style={styles.loader} />
      </SafeAreaView>
    );
  }
  if (!product) {
    return (
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
        {header()}
        <Text style={styles.errorText}>Couldn’t load this product.</Text>
      </SafeAreaView>
    );
  }
  return <ProductPage header={header} product={product} />;
}

function ProductPage({ product, header }: { product: Product; header: (right?: ReactNode) => ReactNode }) {
  const navigation = useNavigation<Navigation>();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const cart = useCardCart();
  const shop = useShopHome().data;

  const { isAuthenticated, user } = useAuth();
  const canFavorite = isAuthenticated && !user?.guest;
  const favorites = useFavoriteProducts(canFavorite);
  const addFavorite = useAddFavoriteProduct();
  const removeFavorite = useRemoveFavoriteProduct();
  const isFavorited = !!favorites.data?.favorites.some((p) => p.id === product.id);
  const togglingFavorite = addFavorite.isPending || removeFavorite.isPending;
  const toggleFavorite = () => {
    if (togglingFavorite) return;
    if (!canFavorite) navigation.navigate('Profile');
    else if (isFavorited) removeFavorite.mutate(product.id);
    else addFavorite.mutate(product.id);
  };

  const price = effectivePrice(product);
  const original = originalPrice(product);
  const saving = savingPercent(product);
  const inStock = isInStock(product);
  const quantity = cart.quantities.get(product.id) ?? 0;
  const badge = product.badge_label || (product.is_b2b_price ? 'Your B2B price' : null);
  const offers = shop?.offers ?? [];
  const sameCollection = shop?.collections.find((col) => col.products.some((p) => p.id === product.id));
  const siblings = sameCollection?.products.filter((p) => p.id !== product.id) ?? [];

  // The bottom bar gains the price once the price block has scrolled away.
  const scrollRef = useRef<ScrollView>(null);
  const summaryTop = useRef(0);
  const priceBottom = useRef(Number.POSITIVE_INFINITY);
  const offersTop = useRef(0);
  const [priceInBar, setPriceInBar] = useState(false);
  const slide = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(slide, {
      toValue: priceInBar ? 1 : 0,
      duration: reduceMotion ? 0 : 200,
      useNativeDriver: true,
    }).start();
  }, [priceInBar, reduceMotion, slide]);

  const showPriceInBar = (next: boolean) => {
    if (next === priceInBar) return;
    if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setPriceInBar(next);
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      {header(
        <Pressable
          accessibilityLabel={isFavorited ? 'Remove from saved' : 'Save'}
          disabled={togglingFavorite}
          hitSlop={10}
          onPress={toggleFavorite}
        >
          <Ionicons color={isFavorited ? c.accent : c.ink} name={isFavorited ? 'heart' : 'heart-outline'} size={24} />
        </Pressable>,
      )}

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingBottom: 96 + insets.bottom }}
        onScroll={(e) => showPriceInBar(e.nativeEvent.contentOffset.y > summaryTop.current + priceBottom.current)}
        scrollEventThrottle={32}
        showsVerticalScrollIndicator={false}
      >
        <Gallery product={product} inStock={inStock} />

        <View
          onLayout={(e) => {
            summaryTop.current = e.nativeEvent.layout.y;
          }}
          style={styles.summary}
        >
          {badge ? <Text style={[styles.badge, !product.badge_label && styles.badgeB2b]}>{badge}</Text> : null}
          <Text style={styles.brand}>{(product.brand || product.category).toUpperCase()}</Text>
          <Text style={styles.name}>{product.name}</Text>
          {product.short_description ? <Text style={styles.short}>{product.short_description}</Text> : null}

          <View
            onLayout={(e) => {
              priceBottom.current = e.nativeEvent.layout.y + e.nativeEvent.layout.height;
            }}
            style={styles.priceBlock}
          >
            <View style={styles.priceRow}>
              <Text style={styles.price}>{formatPrice(price)}</Text>
              {original ? <Text style={styles.mrp}>MRP {formatPrice(original)}</Text> : null}
              {saving ? <Text style={styles.off}>{saving}% off</Text> : null}
            </View>
            <Text style={styles.taxes}>Inclusive of all taxes</Text>
          </View>
          {product.best_offer ? (
            <Pressable
              onPress={() => scrollRef.current?.scrollTo({ y: offersTop.current - 12, animated: !reduceMotion })}
              style={styles.offerPill}
            >
              <Text style={styles.offerPillText}>
                Get it for <Text style={styles.bold}>{formatPrice(product.best_offer.final_price)}</Text> with{' '}
                {product.best_offer.code} →
              </Text>
            </Pressable>
          ) : null}
          {!inStock ? <Text style={styles.soldOut}>Out of stock right now</Text> : null}
        </View>

        {offers.length > 0 ? (
          <View
            onLayout={(e) => {
              offersTop.current = e.nativeEvent.layout.y;
            }}
            style={styles.section}
          >
            <SectionHeader title="Offers" />
            <OfferRow offers={offers} price={price} />
          </View>
        ) : null}

        <Details product={product} />

        {sameCollection && siblings.length > 0 ? (
          <View style={styles.section}>
            <SectionHeader title={`More from ${sameCollection.title}`} />
            <ProductRow cart={cart} products={siblings} />
          </View>
        ) : null}

        <RelatedProductsSection cart={cart} productId={product.id} />
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        {priceInBar ? (
          <Animated.View
            style={[
              styles.barPrice,
              { opacity: slide, transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [-16, 0] }) }] },
            ]}
          >
            <Text style={styles.barPriceText}>{formatPrice(price)}</Text>
            {saving ? <Text style={styles.off}>{saving}% off</Text> : null}
          </Animated.View>
        ) : null}
        <Pressable
          disabled={!inStock || cart.busy.has(product.id)}
          onPress={() => (quantity > 0 ? navigation.navigate('Cart') : cart.add(product))}
          style={[styles.buy, (!inStock || cart.busy.has(product.id)) && styles.buyDisabled]}
        >
          {cart.busy.has(product.id) ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.buyText}>
              {!inStock ? 'Out of stock' : quantity > 0 ? `Go to cart (${quantity})` : 'Add to cart'}
            </Text>
          )}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function Gallery({ product, inStock }: { product: Product; inStock: boolean }) {
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const images = (product.image_urls ?? []).map((url) => resolveImageUrl(url)).filter((u): u is string => !!u);

  if (images.length === 0) {
    return (
      <View style={[styles.slide, { width }]}>
        <Text style={styles.initial}>{product.name.charAt(0)}</Text>
      </View>
    );
  }
  return (
    <View>
      <FlatList
        data={images}
        horizontal
        pagingEnabled
        keyExtractor={(uri, i) => `${i}-${uri}`}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item, index: i }) => (
          <View style={[styles.slide, { width }]}>
            <Image
              accessibilityLabel={`${product.name}, photo ${i + 1} of ${images.length}`}
              resizeMode="contain"
              source={{ uri: item }}
              style={[styles.slideImage, !inStock && styles.faded]}
            />
          </View>
        )}
      />
      {images.length > 1 ? (
        <View style={styles.dots}>
          {images.map((uri, i) => (
            <View key={`${i}-${uri}`} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Fold({ title, initiallyOpen = false, children }: { title: string; initiallyOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <View style={styles.fold}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => {
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
          setOpen(!open);
        }}
        style={styles.foldHead}
      >
        <Text style={styles.foldTitle}>{title}</Text>
        <Ionicons color={c.muted} name={open ? 'chevron-up' : 'chevron-down'} size={20} />
      </Pressable>
      {open ? <View style={styles.foldBody}>{children}</View> : null}
    </View>
  );
}

/** Collapsible details. No delivery or returns promises until the business confirms them. */
function Details({ product }: { product: Product }) {
  const description = product.description?.trim() || product.short_description?.trim();
  const specs = [
    ['Brand', product.brand],
    ['Category', product.category],
    ['Size', product.weight],
    ['SKU', product.sku],
  ].filter((row): row is [string, string] => !!row[1]?.trim());

  return (
    <View style={styles.section}>
      {description ? (
        <Fold initiallyOpen title="Details">
          <Text style={styles.description}>{description}</Text>
        </Fold>
      ) : null}
      {specs.length > 0 ? (
        <Fold title="Specifications">
          {specs.map(([label, value]) => (
            <View key={label} style={styles.specRow}>
              <Text style={styles.specLabel}>{label}</Text>
              <Text style={styles.specValue}>{value}</Text>
            </View>
          ))}
        </Fold>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: c.page, flex: 1 },
  loader: { marginTop: 80 },
  errorText: { color: c.muted, fontFamily: 'Inter_400Regular', fontSize: 15, marginTop: 80, textAlign: 'center' },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: PAGE_PADDING,
    paddingVertical: 10,
  },
  headerRight: { alignItems: 'center', flexDirection: 'row', gap: 20 },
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
  slide: { alignItems: 'center', aspectRatio: 1, backgroundColor: c.tile, justifyContent: 'center' },
  slideImage: { height: '86%', width: '86%' },
  faded: { opacity: 0.5 },
  initial: { color: '#D1D5DB', fontFamily: 'Montserrat_600SemiBold', fontSize: 64 },
  dots: { flexDirection: 'row', gap: 6, justifyContent: 'center', marginTop: 10 },
  dot: { backgroundColor: '#D4D4D4', borderRadius: 3, height: 6, width: 6 },
  dotActive: { backgroundColor: c.ink, width: 16 },
  summary: { gap: 6, paddingHorizontal: PAGE_PADDING, paddingTop: 16 },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: c.ink,
    borderRadius: 999,
    color: '#FFFFFF',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  badgeB2b: { backgroundColor: c.b2b },
  brand: { color: c.muted, fontFamily: 'Inter_500Medium', fontSize: 12, letterSpacing: 0.6 },
  name: { color: c.ink, fontFamily: 'Inter_600SemiBold', fontSize: 20, lineHeight: 27 },
  short: { color: c.muted, fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 20 },
  priceBlock: { gap: 2, marginTop: 6 },
  priceRow: { alignItems: 'baseline', columnGap: 10, flexDirection: 'row', flexWrap: 'wrap' },
  price: { color: c.ink, fontFamily: 'Inter_700Bold', fontSize: 24 },
  mrp: { color: '#9CA3AF', fontFamily: 'Inter_400Regular', fontSize: 15, textDecorationLine: 'line-through' },
  off: { color: c.save, fontFamily: 'Inter_600SemiBold', fontSize: 15 },
  taxes: { color: c.muted, fontFamily: 'Inter_400Regular', fontSize: 12 },
  offerPill: { alignSelf: 'flex-start', backgroundColor: c.saveBg, borderRadius: 8, marginTop: 4, paddingHorizontal: 10, paddingVertical: 6 },
  offerPillText: { color: c.save, fontFamily: 'Inter_500Medium', fontSize: 14 },
  bold: { fontFamily: 'Inter_700Bold' },
  soldOut: { color: c.urgent, fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  section: { marginTop: 28 },
  fold: { borderBottomColor: '#F0F0F0', borderBottomWidth: 1, marginHorizontal: PAGE_PADDING },
  foldHead: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 16 },
  foldTitle: { color: c.ink, fontFamily: 'Inter_700Bold', fontSize: 16 },
  foldBody: { gap: 8, paddingBottom: 18 },
  description: { color: '#3F3F3F', fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 22 },
  specRow: { flexDirection: 'row', gap: 12 },
  specLabel: { color: c.muted, fontFamily: 'Inter_400Regular', fontSize: 14, width: 96 },
  specValue: { color: c.ink, flex: 1, fontFamily: 'Inter_500Medium', fontSize: 14 },
  bar: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderTopColor: '#EFEFEF',
    borderTopWidth: 1,
    bottom: 0,
    flexDirection: 'row',
    gap: 14,
    left: 0,
    paddingHorizontal: PAGE_PADDING,
    paddingTop: 12,
    position: 'absolute',
    right: 0,
  },
  barPrice: { gap: 1 },
  barPriceText: { color: c.ink, fontFamily: 'Inter_700Bold', fontSize: 18 },
  buy: { alignItems: 'center', backgroundColor: c.accent, borderRadius: 12, flex: 1, height: 50, justifyContent: 'center' },
  buyDisabled: { opacity: 0.5 },
  buyText: { color: '#FFFFFF', fontFamily: 'Inter_700Bold', fontSize: 15 },
});
