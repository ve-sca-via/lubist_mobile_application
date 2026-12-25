import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SuggestedProducts } from '@/features/client/components/RelatedProductsSection';
import {
  Card,
  CheckoutSteps,
  CouponSection,
  PayBar,
  PriceDetails,
  ProductThumb,
  ScreenHeader,
  ShopButton,
  ShopState,
} from '@/features/client/components/shop/CheckoutBlocks';
import { lineProblem, useProductTotals } from '@/features/client/components/shop/productTotals';
import type { ClientStackParamList } from '@/navigation/navigation.types';
import {
  formatPrice,
  useCartCoupon,
  useClearProductCart,
  useProductCart,
  useRemoveProductCartItem,
  useUpdateProductCartItem,
  type ProductCartItem,
  type ProductCartResponse,
} from '@/services/api/hooks/useProductsAPI';
import { usePendingIds } from '@/shared/hooks/usePendingIds';
import { useAuth } from '@/store/AuthContext';
import { shopColors as c } from '@/theme/palette';

type Navigation = NativeStackNavigationProp<ClientStackParamList>;

export function CartScreen() {
  const navigation = useNavigation<Navigation>();
  const { isAuthenticated, user } = useAuth();
  const cart = useProductCart();

  const body = () => {
    if (!isAuthenticated || user?.guest) {
      return (
        <ShopState
          action="Sign in"
          icon="bag-outline"
          onAction={() => navigation.navigate('Profile')}
          title="Sign in to see your cart"
        />
      );
    }
    if (cart.isLoading) return <ActivityIndicator color={c.accent} size="large" style={styles.loader} />;
    if (!cart.data) {
      return (
        <ShopState
          action="Try again"
          icon="cloud-offline-outline"
          onAction={() => void cart.refetch()}
          title="We couldn't load your cart"
        />
      );
    }
    if (cart.data.items.length === 0) {
      return (
        <ShopState
          action="Shop products"
          icon="bag-outline"
          onAction={() => navigation.navigate('ProductCatalog', {})}
          text="Find something you'll love in the shop."
          title="Your cart is empty"
        />
      );
    }
    return <FilledCart cart={cart.data} />;
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <ScreenHeader onBack={() => navigation.goBack()} title="Cart" />
      <View style={styles.page}>{body()}</View>
    </SafeAreaView>
  );
}

function FilledCart({ cart }: { cart: ProductCartResponse }) {
  const navigation = useNavigation<Navigation>();
  const [coupon, setCoupon] = useCartCoupon();
  const totals = useProductTotals(cart, coupon);
  const updateItem = useUpdateProductCartItem();
  const removeItem = useRemoveProductCartItem();
  const clearCart = useClearProductCart();
  const pending = usePendingIds();

  const run = (itemId: string, request: Promise<unknown>) => {
    pending.add(itemId);
    request
      .catch((error: any) => Alert.alert("Couldn't update your cart", error?.message || 'Please try again.'))
      .finally(() => pending.remove(itemId));
  };

  const confirmClear = () =>
    Alert.alert('Clear cart?', 'This removes every item from your cart.', [
      { text: 'Keep items', style: 'cancel' },
      {
        text: 'Clear cart',
        style: 'destructive',
        onPress: () =>
          clearCart.mutate(undefined, {
            onError: (error) => Alert.alert("Couldn't clear your cart", error.message || 'Please try again.'),
          }),
      },
    ]);

  return (
    <>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <CheckoutSteps current={0} />
        <Card
          action={
            <Pressable disabled={clearCart.isPending} hitSlop={10} onPress={confirmClear}>
              <Text style={styles.clear}>Clear cart</Text>
            </Pressable>
          }
          title={`Your cart (${cart.item_count} ${cart.item_count === 1 ? 'item' : 'items'})`}
        >
          {cart.items.map((item, index) => (
            <CartLine
              busy={pending.ids.has(item.id)}
              first={index === 0}
              item={item}
              key={item.id}
              onOpen={() =>
                navigation.push('ProductDetail', { productId: item.product_id, productName: item.name ?? undefined })
              }
              onQuantity={(quantity) => run(item.id, updateItem.mutateAsync({ itemId: item.id, quantity }))}
              onRemove={() => run(item.id, removeItem.mutateAsync(item.id))}
            />
          ))}
        </Card>

        <CouponSection code={coupon} onChange={setCoupon} preview={totals.preview} subtotal={totals.subtotal} />
        <PriceDetails {...totals.priceDetails} />
        {totals.blocked ? (
          <Text accessibilityRole="alert" style={styles.blocked}>
            Some items can’t be ordered as they are. Remove them or lower the quantity to continue.
          </Text>
        ) : null}
        <SuggestedProducts productIds={cart.items.map((item) => item.product_id)} />
      </ScrollView>

      <PayBar saved={totals.saved} total={totals.total}>
        <ShopButton
          disabled={totals.blocked}
          label="Checkout"
          onPress={() => navigation.navigate('ProductCheckout')}
        />
      </PayBar>
    </>
  );
}

function CartLine({
  item,
  first,
  busy,
  onOpen,
  onQuantity,
  onRemove,
}: {
  item: ProductCartItem;
  first: boolean;
  /** True while this line's own change is in flight. */
  busy: boolean;
  onOpen: () => void;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
}) {
  const name = item.name ?? 'Product';
  const stock = item.stock_quantity ?? 0;
  const active = item.is_active !== false;
  const buyable = active && stock > 0;
  const problem = lineProblem(item);
  const percentOff = item.mrp ? Math.round(((item.mrp - item.price) / item.mrp) * 100) : 0;
  const last = item.quantity <= 1;
  const atLimit = item.quantity >= stock;

  return (
    <View style={[styles.line, !first && styles.lineDivider]}>
      <Pressable accessibilityLabel={name} disabled={!active} onPress={onOpen}>
        <ProductThumb faded={!buyable} name={name} size={92} uri={item.image_url} />
      </Pressable>
      <View style={styles.lineBody}>
        <View style={styles.lineHead}>
          <Pressable disabled={!active} onPress={onOpen} style={styles.flex}>
            {item.brand ? (
              <Text numberOfLines={1} style={styles.brand}>
                {item.brand.toUpperCase()}
              </Text>
            ) : null}
            <Text numberOfLines={2} style={styles.name}>
              {name}
            </Text>
          </Pressable>
          <Pressable
            accessibilityLabel={`Remove ${name}`}
            disabled={busy}
            hitSlop={12}
            onPress={onRemove}
            style={busy && styles.faded}
          >
            <Ionicons color={c.muted} name="close" size={18} />
          </Pressable>
        </View>
        {item.is_b2b_price ? <Text style={styles.b2b}>B2B price</Text> : null}
        {problem ? <Text style={styles.problem}>{problem}</Text> : null}

        {buyable ? (
          <View style={styles.lineFoot}>
            <View style={styles.priceRow}>
              <Text style={styles.price}>{formatPrice(item.total)}</Text>
              {item.mrp ? <Text style={styles.mrp}>{formatPrice(item.mrp * item.quantity)}</Text> : null}
              {percentOff > 0 ? <Text style={styles.off}>{percentOff}% off</Text> : null}
            </View>
            <View style={[styles.stepper, busy && styles.faded]}>
              <Pressable
                accessibilityLabel={last ? `Remove ${name} from cart` : `One less ${name}`}
                disabled={busy}
                onPress={() => (last ? onRemove() : onQuantity(Math.min(item.quantity - 1, stock)))}
                style={styles.step}
              >
                <Ionicons color={c.ink} name={last ? 'trash-outline' : 'remove'} size={16} />
              </Pressable>
              <Text style={styles.count}>{item.quantity}</Text>
              <Pressable
                accessibilityLabel={`One more ${name}`}
                disabled={busy || atLimit}
                onPress={() => onQuantity(item.quantity + 1)}
                style={[styles.step, atLimit && styles.faded]}
              >
                <Ionicons color={c.ink} name="add" size={16} />
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: c.page, flex: 1 },
  page: { backgroundColor: c.tile, flex: 1 },
  loader: { marginTop: 80 },
  content: { gap: 12, padding: 12, paddingBottom: 24 },
  flex: { flex: 1 },
  faded: { opacity: 0.4 },
  clear: { color: c.muted, fontFamily: 'Inter_500Medium', fontSize: 13 },
  blocked: { color: c.urgent, fontFamily: 'Inter_500Medium', fontSize: 13, paddingHorizontal: 4 },
  line: { flexDirection: 'row', gap: 12 },
  lineDivider: { borderTopColor: '#F0F0F0', borderTopWidth: 1, marginTop: 16, paddingTop: 16 },
  lineBody: { flex: 1 },
  lineHead: { flexDirection: 'row', gap: 8 },
  brand: { color: c.muted, fontFamily: 'Inter_500Medium', fontSize: 11, letterSpacing: 0.5 },
  name: { color: c.ink, fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 19 },
  b2b: {
    alignSelf: 'flex-start',
    backgroundColor: c.b2b,
    borderRadius: 999,
    color: '#FFFFFF',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 10,
    marginTop: 4,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  problem: { color: c.urgent, fontFamily: 'Inter_600SemiBold', fontSize: 12, marginTop: 4 },
  lineFoot: { gap: 8, marginTop: 6 },
  priceRow: { alignItems: 'baseline', columnGap: 6, flexDirection: 'row', flexWrap: 'wrap' },
  price: { color: c.ink, fontFamily: 'Inter_700Bold', fontSize: 16 },
  mrp: { color: '#6B7280', fontFamily: 'Inter_400Regular', fontSize: 12, textDecorationLine: 'line-through' },
  off: { color: c.save, fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  stepper: { alignItems: 'center', alignSelf: 'flex-start', backgroundColor: c.chip, borderRadius: 8, flexDirection: 'row' },
  step: { alignItems: 'center', height: 40, justifyContent: 'center', width: 40 },
  count: { color: c.ink, fontFamily: 'Inter_700Bold', fontSize: 14, minWidth: 22, textAlign: 'center' },
});
