import Ionicons from '@expo/vector-icons/Ionicons';
import { StackActions, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { memo, useCallback, useMemo, useRef } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import type { ClientStackParamList } from '@/navigation/navigation.types';
import {
  Product,
  effectivePrice,
  formatPrice,
  isInStock,
  originalPrice,
  productImageUri,
  savingPercent,
  useAddToProductCart,
  useProductCart,
  useUpdateProductCartItem,
} from '@/services/api/hooks/useProductsAPI';
import { usePendingIds } from '@/shared/hooks/usePendingIds';
import { useAuth } from '@/store/AuthContext';
import { shopColors as c } from '@/theme/palette';

type Navigation = NativeStackNavigationProp<ClientStackParamList>;

export interface CardCart {
  lines: ReadonlyMap<string, { quantity: number }>;
  busy: ReadonlySet<string>;
  open: (product: Product) => void;
  add: (product: Product) => void;
  decrease: (product: Product) => void;
}

/**
 * What every product card needs from the cart: how many of each product it
 * holds, and stable add / decrease / open callbacks, so memoized cards only
 * re-render when their own count changes. Guests are sent to sign in, as the
 * favourite button does.
 */
export function useCardCart(): CardCart {
  const navigation = useNavigation<Navigation>();
  const { isAuthenticated, user } = useAuth();
  const signedIn = isAuthenticated && !user?.guest;
  const cart = useProductCart();
  const { mutateAsync: addItem } = useAddToProductCart();
  const { mutateAsync: updateItem } = useUpdateProductCartItem();
  const pending = usePendingIds();
  const { add: markBusy, remove: clearBusy } = pending;

  const items = cart.data?.items;
  const lines = useMemo(
    () => new Map((items ?? []).map((item) => [item.product_id, item])),
    [items],
  );
  // Read through a ref so `decrease` stays stable and a cart refetch only
  // re-renders the cards whose count changed.
  const linesRef = useRef(lines);
  linesRef.current = lines;

  const run = useCallback(
    (product: Product, request: () => Promise<unknown>) => {
      if (!signedIn) {
        navigation.navigate('Profile');
        return;
      }
      markBusy(product.id);
      // A failed add leaves the count unchanged, which is the feedback.
      request()
        .catch(() => {})
        .finally(() => clearBusy(product.id));
    },
    [signedIn, navigation, markBusy, clearBusy],
  );

  const add = useCallback(
    (product: Product) => run(product, () => addItem({ product_id: product.id })),
    [run, addItem],
  );
  const decrease = useCallback(
    (product: Product) => {
      const line = linesRef.current.get(product.id);
      if (line) run(product, () => updateItem({ itemId: line.id, quantity: line.quantity - 1 }));
    },
    [run, updateItem],
  );
  const open = useCallback(
    (product: Product) =>
      // A push, not navigate, so related products stack; dispatched so it also
      // works from the Shopping tab, whose own navigator has no push.
      navigation.dispatch(
        StackActions.push('ProductDetail', { productId: product.id, productName: product.brand ?? product.name }),
      ),
    [navigation],
  );

  return useMemo(
    () => ({ lines, busy: pending.ids, open, add, decrease }),
    [lines, pending.ids, open, add, decrease],
  );
}

/**
 * One product, everywhere: the shop grid, collection rows and related
 * products. "Get it for" is the backend's `best_offer`, priced by
 * PricingService for this caller, so it is exactly what checkout charges.
 */
export const ProductCard = memo(function ProductCard({
  product,
  width,
  quantity,
  busy,
  onOpen,
  onAdd,
  onDecrease,
}: {
  product: Product;
  /** Row cards have a fixed width; grid cards fill their column. */
  width?: number;
  quantity: number;
  busy: boolean;
  onOpen: (product: Product) => void;
  onAdd: (product: Product) => void;
  onDecrease: (product: Product) => void;
}) {
  const uri = productImageUri(product);
  const original = originalPrice(product);
  const saving = savingPercent(product);
  const inStock = isInStock(product);
  const badge = product.badge_label || (product.is_b2b_price ? 'B2B price' : null);
  const offer = product.best_offer;
  const canAdd = !busy && inStock;

  return (
    <Pressable
      onPress={() => onOpen(product)}
      style={({ pressed }) => [width ? { width } : styles.fill, pressed && styles.pressed]}
    >
      <View style={styles.tile}>
        {uri ? (
          <Image
            resizeMode="contain"
            source={{ uri }}
            style={[styles.image, !inStock && styles.faded]}
          />
        ) : (
          <Text style={styles.initial}>{product.name.charAt(0)}</Text>
        )}
        {badge ? (
          <Text style={[styles.badge, !product.badge_label && styles.badgeB2b]}>{badge}</Text>
        ) : null}
        {!inStock ? <Text style={styles.soldOut}>Out of stock</Text> : null}
      </View>

      <Text numberOfLines={1} style={styles.brand}>
        {(product.brand || product.category).toUpperCase()}
      </Text>
      <Text numberOfLines={2} style={styles.name}>
        {product.name}
      </Text>
      <View style={styles.priceRow}>
        <Text style={styles.price}>{formatPrice(effectivePrice(product))}</Text>
        {original ? <Text style={styles.mrp}>{formatPrice(original)}</Text> : null}
        {saving ? <Text style={styles.off}>{saving}% off</Text> : null}
      </View>
      {offer ? (
        <Text style={styles.offer}>
          Get it for {formatPrice(offer.final_price)} with {offer.code}
        </Text>
      ) : null}

      <View style={styles.actions}>
        {/* The buttons ignore taps rather than use `disabled`: a disabled
            Pressable hands the touch to the card, which opens the product. */}
        {quantity > 0 ? (
          <View style={styles.stepper}>
            <Pressable
              accessibilityLabel={`One less ${product.name}`}
              accessibilityState={{ disabled: busy }}
              hitSlop={6}
              onPress={() => !busy && onDecrease(product)}
              style={styles.stepperButton}
            >
              <Ionicons color={c.accent} name="remove" size={16} />
            </Pressable>
            <Text style={styles.stepperCount}>{quantity}</Text>
            <Pressable
              accessibilityLabel={`One more ${product.name}`}
              accessibilityState={{ disabled: !canAdd }}
              hitSlop={6}
              onPress={() => canAdd && onAdd(product)}
              style={styles.stepperButton}
            >
              <Ionicons color={c.accent} name="add" size={16} />
            </Pressable>
          </View>
        ) : (
          <Pressable
            accessibilityLabel={`Add ${product.name} to cart`}
            accessibilityState={{ disabled: !canAdd }}
            onPress={() => canAdd && onAdd(product)}
            style={[styles.add, !canAdd && styles.addDisabled]}
          >
            <Text style={styles.addText}>{inStock ? 'Add' : 'Sold out'}</Text>
          </Pressable>
        )}
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pressed: { transform: [{ scale: 0.97 }] },
  tile: {
    alignItems: 'center',
    aspectRatio: 1,
    backgroundColor: c.tile,
    borderRadius: 12,
    justifyContent: 'center',
    overflow: 'hidden',
    width: '100%',
  },
  image: { height: '84%', width: '84%' },
  faded: { opacity: 0.5 },
  initial: { color: '#D1D5DB', fontFamily: 'Montserrat_600SemiBold', fontSize: 36 },
  badge: {
    backgroundColor: c.ink,
    borderRadius: 999,
    color: '#FFFFFF',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 10,
    left: 8,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 2,
    position: 'absolute',
    top: 8,
  },
  badgeB2b: { backgroundColor: c.b2b },
  soldOut: {
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    bottom: 8,
    color: c.ink,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 10,
    left: 8,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 2,
    position: 'absolute',
  },
  brand: {
    color: c.muted,
    fontFamily: 'Inter_500Medium',
    fontSize: 10,
    letterSpacing: 0.6,
    marginTop: 8,
  },
  name: { color: c.ink, fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 18, marginTop: 2 },
  priceRow: { alignItems: 'baseline', columnGap: 6, flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 },
  price: { color: c.ink, fontFamily: 'Inter_700Bold', fontSize: 16 },
  mrp: { color: '#9CA3AF', fontFamily: 'Inter_400Regular', fontSize: 12, textDecorationLine: 'line-through' },
  off: { color: c.save, fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  offer: {
    backgroundColor: c.saveBg,
    borderRadius: 6,
    color: c.save,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
    lineHeight: 15,
    marginTop: 4,
    overflow: 'hidden',
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  actions: { marginTop: 'auto', paddingTop: 8 },
  add: {
    alignItems: 'center',
    backgroundColor: c.accentTint,
    borderRadius: 8,
    height: 34,
    justifyContent: 'center',
  },
  addDisabled: { opacity: 0.5 },
  addText: { color: c.accent, fontFamily: 'Inter_700Bold', fontSize: 13 },
  stepper: {
    alignItems: 'center',
    backgroundColor: c.accentTint,
    borderRadius: 8,
    flexDirection: 'row',
    height: 34,
    justifyContent: 'space-between',
  },
  stepperButton: { alignItems: 'center', height: 34, justifyContent: 'center', width: 38 },
  stepperCount: { color: c.ink, fontFamily: 'Inter_700Bold', fontSize: 14 },
});
