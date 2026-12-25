import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, useEffect, useRef, useState } from 'react';
import {
  Animated,
  // Core's clipboard: deprecated, but still native in RN 0.81. expo-clipboard
  // would need a store build, and the shop ships by OTA.
  Clipboard,
  FlatList,
  Image,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import { resolveImageUrl } from '@/services/api/imageUrl';
import {
  formatPrice,
  type Product,
  type ShopBanner,
  type ShopCategory,
  type ShopCollection,
  type ShopOffer,
} from '@/services/api/hooks/useProductsAPI';
import { pad2, splitDuration, useCountdown } from '@/shared/hooks/useCountdown';
import { useReduceMotion } from '@/shared/hooks/useReduceMotion';
import { shopColors as c } from '@/theme/palette';

import { ProductCard, type CardCart } from './ProductCard';

const AUTOPLAY_MS = 4500;
const BANNER_GAP = 10;
const COUNTDOWN_WINDOW_MS = 48 * 60 * 60 * 1000;
export const PAGE_PADDING = 16;

export function SectionHeader({
  title,
  subtitle,
  onViewAll,
}: {
  title: string;
  subtitle?: string | null;
  onViewAll?: () => void;
}) {
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.flexShrink}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      </View>
      {onViewAll ? (
        <Pressable hitSlop={8} onPress={onViewAll}>
          <Text style={styles.viewAll}>View all →</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * Admin banners at 2:1, 88% wide so the neighbours peek. Advances every 4.5s,
 * restarting the wait after each swipe; stops while dragged, when the screen
 * is not in front, and when the system asks for less motion.
 */
export function BannerCarousel({
  banners,
  active,
  onPress,
}: {
  banners: ShopBanner[];
  active: boolean;
  onPress: (banner: ShopBanner) => void;
}) {
  const { width } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const listRef = useRef<FlatList<ShopBanner>>(null);
  const [index, setIndex] = useState(0);
  const [dragging, setDragging] = useState(false);
  const single = banners.length === 1;
  const slide = single ? width - PAGE_PADDING * 2 : Math.round(width * 0.88);
  const step = slide + BANNER_GAP;

  useEffect(() => {
    if (single || !active || dragging || reduceMotion) return undefined;
    const timer = setTimeout(() => {
      const next = (index + 1) % banners.length;
      listRef.current?.scrollToOffset({ offset: next * step, animated: true });
      setIndex(next);
    }, AUTOPLAY_MS);
    return () => clearTimeout(timer);
  }, [index, single, active, dragging, reduceMotion, banners.length, step]);

  const settle = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    setDragging(false);
    setIndex(Math.round(e.nativeEvent.contentOffset.x / step));
  };

  if (banners.length === 0) return null;

  return (
    <View>
      <FlatList
        ref={listRef}
        data={banners}
        horizontal
        keyExtractor={bannerKey}
        showsHorizontalScrollIndicator={false}
        snapToInterval={step}
        decelerationRate="fast"
        disableIntervalMomentum
        contentContainerStyle={{ gap: BANNER_GAP, paddingHorizontal: (width - slide) / 2 }}
        onScrollBeginDrag={() => setDragging(true)}
        // Both: a slow release fires no momentum events, and autoplay would stay paused.
        onScrollEndDrag={settle}
        onMomentumScrollEnd={settle}
        renderItem={({ item }) => {
          const uri = resolveImageUrl(item.image_url);
          return (
            <Pressable
              accessibilityLabel={item.title ?? 'Shop banner'}
              disabled={!item.link_url}
              onPress={() => onPress(item)}
              style={[styles.banner, { width: slide }]}
            >
              {uri ? <Image source={{ uri }} style={styles.fillImage} /> : null}
            </Pressable>
          );
        }}
      />
      {single ? null : <Dots count={banners.length} index={index} />}
    </View>
  );
}

const bannerKey = (banner: ShopBanner) => banner.id;

export function Dots({ count, index }: { count: number; index: number }) {
  return (
    <View style={styles.dots}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={[styles.dot, i === index && styles.dotActive]} />
      ))}
    </View>
  );
}

/**
 * One advertised coupon: what it gives, its code with a copy button, and a
 * ticking countdown in its last 48 hours. Gone once it expires.
 */
export function OfferCard({ offer, shortfall }: { offer: ShopOffer; shortfall?: number }) {
  const left = useCountdown(offer.valid_until, COUNTDOWN_WINDOW_MS);
  const reduceMotion = useReduceMotion();
  const [copied, setCopied] = useState(false);
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  if (left === 0) return null;
  const { hours, minutes, seconds } = splitDuration(left ?? 0);

  const copy = () => {
    Clipboard.setString(offer.code);
    setCopied(true);
    if (reduceMotion) return;
    Animated.sequence([
      Animated.timing(pulse, { toValue: 1.08, duration: 75, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 1, duration: 75, useNativeDriver: true }),
    ]).start();
  };

  return (
    <View style={styles.offer}>
      <View style={styles.offerBody}>
        <Text numberOfLines={2} style={styles.offerSummary}>
          {offer.summary}
        </Text>
        {/* The backend writes the conditions ("On orders above ₹499 • First order only"). */}
        {offer.subtitle || offer.title ? (
          <Text numberOfLines={2} style={styles.offerText}>
            {offer.subtitle || offer.title}
          </Text>
        ) : null}
        {shortfall != null && shortfall > 0 ? (
          <Text style={styles.offerShortfall}>Add {formatPrice(shortfall)} more to use it</Text>
        ) : null}
        {left != null && left < COUNTDOWN_WINDOW_MS ? (
          <Text style={styles.offerEnds}>
            Ends in {pad2(hours)}h {pad2(minutes)}m {pad2(seconds)}s
          </Text>
        ) : null}
      </View>

      <View style={styles.tear}>
        <View style={[styles.notch, styles.notchTop]} />
        <View style={[styles.notch, styles.notchBottom]} />
      </View>

      <View style={styles.offerSide}>
        <Animated.Text style={[styles.code, { transform: [{ scale: pulse }] }]}>{offer.code}</Animated.Text>
        <Pressable accessibilityLabel={`Copy code ${offer.code}`} hitSlop={8} onPress={copy} style={styles.copy}>
          <Ionicons color={c.accent} name={copied ? 'checkmark' : 'copy-outline'} size={14} />
          <Text style={styles.copyText}>{copied ? 'Copied' : 'Copy'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function OfferRow({ offers, price }: { offers: ShopOffer[]; price?: number }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.rowContent}
    >
      {offers.map((offer) => (
        <OfferCard
          key={offer.code}
          offer={offer}
          shortfall={price != null && offer.min_order_amount ? offer.min_order_amount - price : undefined}
        />
      ))}
    </ScrollView>
  );
}

export function CategoryTiles({
  categories,
  onPress,
}: {
  categories: ShopCategory[];
  onPress: (name: string) => void;
}) {
  if (categories.length === 0) return null;
  return (
    <View>
      <SectionHeader title="Shop by category" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rowContent}>
        {categories.map((category) => {
          const uri = resolveImageUrl(category.image_url ?? null);
          return (
            <Pressable key={category.slug} onPress={() => onPress(category.name)} style={styles.categoryTile}>
              <View style={styles.categoryImage}>
                {uri ? <Image resizeMode="contain" source={{ uri }} style={styles.categoryPhoto} /> : null}
              </View>
              <Text numberOfLines={2} style={styles.categoryName}>
                {category.name}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** A horizontal row of cards about 44% of the screen wide, so the next one peeks. */
export const ProductRow = memo(function ProductRow({
  products,
  cart,
}: {
  products: Product[];
  cart: CardCart;
}) {
  const { width } = useWindowDimensions();
  const cardWidth = Math.round(width * 0.44);
  return (
    <FlatList
      data={products}
      horizontal
      keyExtractor={productKey}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.productRow}
      initialNumToRender={3}
      renderItem={({ item }) => (
        <ProductCard
          product={item}
          width={cardWidth}
          quantity={cart.lines.get(item.id)?.quantity ?? 0}
          busy={cart.busy.has(item.id)}
          onOpen={cart.open}
          onAdd={cart.add}
          onDecrease={cart.decrease}
        />
      )}
    />
  );
});

const productKey = (product: Product) => product.id;

/** "View all" only when the whole row is one category: a hand-picked mix has no listing. */
function rowCategory({ products }: ShopCollection): string | undefined {
  const category = products[0]?.category;
  return category && products.every((p) => p.category === category) ? category : undefined;
}

export function CollectionSection({
  collection,
  cart,
  onCategory,
}: {
  collection: ShopCollection;
  cart: CardCart;
  onCategory: (name: string) => void;
}) {
  if (collection.kind === 'flash_deal' && collection.ends_at) {
    return <FlashDeal collection={collection} cart={cart} endsAt={collection.ends_at} />;
  }
  const category = rowCategory(collection);
  return (
    <View>
      <SectionHeader
        title={collection.title}
        subtitle={collection.subtitle}
        onViewAll={category ? () => onCategory(category) : undefined}
      />
      <ProductRow products={collection.products} cart={cart} />
    </View>
  );
}

function FlashDeal({ collection, cart, endsAt }: { collection: ShopCollection; cart: CardCart; endsAt: string }) {
  const left = useCountdown(endsAt);
  if (left === 0) return null;
  const { hours, minutes, seconds } = splitDuration(left ?? 0);
  return (
    <View style={styles.flash}>
      <View style={styles.flashHeader}>
        <View style={styles.flashTitleRow}>
          <View style={styles.bolt}>
            <Ionicons color="#FFFFFF" name="flash" size={16} />
          </View>
          <View style={styles.flexShrink}>
            <Text style={styles.sectionTitle}>{collection.title}</Text>
            {collection.subtitle ? <Text style={styles.sectionSubtitle}>{collection.subtitle}</Text> : null}
          </View>
        </View>
        <View accessibilityLabel={`Ends in ${hours} hours ${minutes} minutes`} style={styles.boxes}>
          {[hours, minutes, seconds].map((unit, i) => (
            <View key={i} style={styles.boxUnit}>
              {i > 0 ? <Text style={styles.boxColon}>:</Text> : null}
              <Text style={styles.box}>{pad2(unit)}</Text>
            </View>
          ))}
        </View>
      </View>
      <ProductRow products={collection.products} cart={cart} />
    </View>
  );
}

const styles = StyleSheet.create({
  flexShrink: { flexShrink: 1 },
  sectionHeader: {
    alignItems: 'flex-end',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingHorizontal: PAGE_PADDING,
  },
  sectionTitle: { color: c.ink, fontFamily: 'Montserrat_700Bold', fontSize: 18 },
  sectionSubtitle: { color: c.muted, fontFamily: 'Inter_400Regular', fontSize: 13, marginTop: 2 },
  viewAll: { color: c.ink, fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  banner: { aspectRatio: 2, backgroundColor: c.tile, borderRadius: 16, overflow: 'hidden' },
  fillImage: { height: '100%', width: '100%' },
  dots: { flexDirection: 'row', gap: 6, justifyContent: 'center', marginTop: 10 },
  dot: { backgroundColor: '#D4D4D4', borderRadius: 3, height: 6, width: 6 },
  dotActive: { backgroundColor: c.ink, width: 16 },
  rowContent: { gap: 10, paddingHorizontal: PAGE_PADDING },
  productRow: { gap: 12, paddingHorizontal: PAGE_PADDING },
  offer: {
    backgroundColor: c.cream,
    borderRadius: 16,
    flexDirection: 'row',
    minHeight: 104,
    overflow: 'hidden',
    width: 268,
  },
  offerBody: { flex: 1, gap: 2, padding: 14, paddingRight: 12 },
  offerSummary: { color: c.ink, fontFamily: 'Inter_700Bold', fontSize: 15 },
  offerText: { color: c.muted, fontFamily: 'Inter_400Regular', fontSize: 12, lineHeight: 16 },
  offerShortfall: { color: c.ink, fontFamily: 'Inter_500Medium', fontSize: 12 },
  offerEnds: {
    color: c.urgent,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    marginTop: 'auto',
    paddingTop: 4,
  },
  tear: { borderColor: c.tear, borderLeftWidth: 2, borderStyle: 'dashed', width: 0 },
  notch: { backgroundColor: c.page, borderRadius: 8, height: 16, left: -9, position: 'absolute', width: 16 },
  notchTop: { top: -8 },
  notchBottom: { bottom: -8 },
  offerSide: { alignItems: 'center', gap: 8, justifyContent: 'center', padding: 12, width: 92 },
  code: {
    backgroundColor: '#FFFFFF',
    borderRadius: 6,
    color: c.ink,
    fontFamily: 'Inter_700Bold',
    fontSize: 12,
    letterSpacing: 0.6,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  copy: { alignItems: 'center', flexDirection: 'row', gap: 4 },
  copyText: { color: c.accent, fontFamily: 'Inter_700Bold', fontSize: 12 },
  categoryTile: { alignItems: 'center', gap: 6, width: 76 },
  categoryImage: {
    alignItems: 'center',
    backgroundColor: c.tile,
    borderRadius: 36,
    height: 72,
    justifyContent: 'center',
    overflow: 'hidden',
    width: 72,
  },
  categoryPhoto: { height: 56, width: 56 },
  categoryName: { color: c.ink, fontFamily: 'Inter_500Medium', fontSize: 12, textAlign: 'center' },
  flash: { backgroundColor: c.cream, paddingVertical: 20 },
  flashHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingHorizontal: PAGE_PADDING,
  },
  flashTitleRow: { alignItems: 'center', flexDirection: 'row', flexShrink: 1, gap: 8 },
  bolt: {
    alignItems: 'center',
    backgroundColor: c.accent,
    borderRadius: 16,
    height: 32,
    justifyContent: 'center',
    width: 32,
  },
  boxes: { flexDirection: 'row' },
  boxUnit: { alignItems: 'center', flexDirection: 'row' },
  boxColon: { color: c.urgent, fontFamily: 'Inter_700Bold', fontSize: 16, marginHorizontal: 3 },
  box: {
    backgroundColor: c.urgent,
    borderRadius: 6,
    color: '#FFFFFF',
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
    fontVariant: ['tabular-nums'],
    minWidth: 32,
    overflow: 'hidden',
    paddingVertical: 4,
    textAlign: 'center',
  },
});
