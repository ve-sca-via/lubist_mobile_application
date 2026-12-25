import { CommonActions, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RazorpayCheckout, type RazorpaySuccess } from '@/features/client/components/RazorpayCheckout';
import {
  addressErrors,
  mobileDigits,
  recentAddresses,
  type AddressErrors,
  type AddressForm,
} from '@/features/client/components/shop/address';
import { AddressStep } from '@/features/client/components/shop/AddressStep';
import {
  Card,
  CheckoutSteps,
  CouponSection,
  PayBar,
  PriceDetails,
  ProductLine,
  ScreenHeader,
  ShopButton,
  ShopState,
} from '@/features/client/components/shop/CheckoutBlocks';
import { orderLines, purchasableItems, useProductTotals } from '@/features/client/components/shop/productTotals';
import type { ClientStackParamList } from '@/navigation/navigation.types';
import type { RazorpayOrder } from '@/services/api/hooks/useBookingAPI';
import { usePincodeLookup } from '@/services/api/hooks/useLocationAPI';
import {
  formatPrice,
  useCartCoupon,
  useClearProductCart,
  useCreateProductOrder,
  useDevVerifyProductOrder,
  useMyProductOrders,
  useProductCart,
  useVerifyProductOrder,
  type ProductCartResponse,
  type ProductOrderCreateResponse,
  type VerifyProductOrderResponse,
} from '@/services/api/hooks/useProductsAPI';
import { useKeyboardShown } from '@/shared/hooks/useKeyboardShown';
import { useAuth } from '@/store/AuthContext';
import { shopColors as c } from '@/theme/palette';

type Navigation = NativeStackNavigationProp<ClientStackParamList>;

/** Address, a last look at the order, and payment on one page. */
export function ProductCheckoutScreen() {
  const navigation = useNavigation<Navigation>();
  const { user } = useAuth();
  const cart = useProductCart();
  const orders = useMyProductOrders();
  const keyboardShown = useKeyboardShown();

  const body = () => {
    if (cart.isLoading || orders.isLoading) {
      return <ActivityIndicator color={c.accent} size="large" style={styles.loader} />;
    }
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
    return (
      <Checkout
        cart={cart.data}
        // Past orders only offer shortcuts, so failing to load them changes nothing else.
        saved={recentAddresses(orders.data ?? [], user?.full_name ?? '')}
      />
    );
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <ScreenHeader onBack={() => navigation.goBack()} title="Checkout" />
      <KeyboardAvoidingView behavior="padding" enabled={keyboardShown} style={styles.page}>
        {body()}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Checkout({ cart, saved }: { cart: ProductCartResponse; saved: AddressForm[] }) {
  const navigation = useNavigation<Navigation>();
  const { user } = useAuth();
  const [coupon, setCoupon] = useCartCoupon();
  const totals = useProductTotals(cart, coupon);

  const createOrder = useCreateProductOrder();
  const verifyOrder = useVerifyProductOrder();
  const devVerifyOrder = useDevVerifyProductOrder();
  const clearCart = useClearProductCart();

  const scrollRef = useRef<ScrollView>(null);
  // Chosen once: an order placed meanwhile must not move the selection.
  const [addresses] = useState(saved);
  const [selected, setSelected] = useState<number | 'new'>(saved.length > 0 ? 0 : 'new');
  const [form, setForm] = useState<AddressForm>(() => ({
    full_name: user?.full_name ?? '',
    phone: mobileDigits(user?.phone),
    postal_code: user?.pincode ?? '',
    city: user?.city ?? '',
    state: user?.state ?? '',
    street: [user?.address_line1, user?.address_line2].filter(Boolean).join(', '),
  }));
  const [errors, setErrors] = useState<AddressErrors>({});
  const pincode = usePincodeLookup(form.postal_code).data;

  const [payOrder, setPayOrder] = useState<RazorpayOrder | null>(null);
  const [contact, setContact] = useState<AddressForm | null>(null);
  const [notCompleted, setNotCompleted] = useState<string | null>(null);

  // Set from "charged" until the order is confirmed: the screen can't be left,
  // and Razorpay reporting a dismissal behind it isn't a cancellation.
  const [paid, setPaid] = useState<RazorpaySuccess | null>(null);
  const holdScreen = useRef(false);
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (event) => {
        if (holdScreen.current) event.preventDefault();
      }),
    [navigation],
  );

  const busy = createOrder.isPending || devVerifyOrder.isPending || !!payOrder || !!paid;
  // Paying while the coupon is still being priced would charge the full amount.
  const pricing = !!coupon && totals.preview.isFetching;

  const finishOrder = (result: VerifyProductOrderResponse) => {
    holdScreen.current = false;
    // The backend doesn't clear the product cart on payment. A failure here must
    // not hide the confirmation: the order already succeeded.
    clearCart.mutate();
    setCoupon(null);
    // Back from the confirmation must not land on a finished cart or checkout.
    navigation.dispatch((state) => {
      const routes = [
        ...state.routes.filter((route) => route.name !== 'Cart' && route.name !== 'ProductCheckout'),
        { name: 'OrderPlaced', params: { orderId: result.order_id } },
      ];
      return CommonActions.reset({ ...state, routes, index: routes.length - 1 } as typeof state);
    });
  };

  /** Turn a successful payment into a confirmed order. Retryable as-is. */
  const confirmPayment = (payment: RazorpaySuccess) => {
    holdScreen.current = true;
    setPaid(payment);
    setPayOrder(null);
    verifyOrder.mutate(payment, { onSuccess: finishOrder });
  };

  const openPayment = (created: ProductOrderCreateResponse) => {
    if (created.dev_mode) {
      devVerifyOrder.mutate(created.order.id, {
        onSuccess: finishOrder,
        onError: (error) => Alert.alert("Couldn't place your order", error.message || 'Please try again.'),
      });
      return;
    }
    setPayOrder({
      order_id: created.razorpay_order_id,
      amount: created.amount,
      amount_paise: created.amount_paise,
      currency: created.currency,
      key_id: created.key_id,
    });
  };

  const pay = () => {
    let address = selected === 'new' ? null : addresses[selected];
    if (!address) {
      address = Object.fromEntries(
        Object.entries(form).map(([key, value]) => [key, value.trim()]),
      ) as unknown as AddressForm;
      const found = addressErrors(address);
      // `valid: null` means the lookup is down, which never blocks.
      if (!found.postal_code && pincode?.valid === false) found.postal_code = "This pincode doesn't exist";
      setErrors(found);
      if (Object.keys(found).length > 0) {
        scrollRef.current?.scrollTo({ y: 0 });
        return;
      }
    }

    setNotCompleted(null);
    setContact(address);
    createOrder.mutate(
      {
        shipping_address: { ...address, country: 'India' },
        items: orderLines(totals.items),
        coupon_code: totals.couponCode,
      },
      {
        onSuccess: (created) => {
          if (!created.coupon_reason) {
            openPayment(created);
            return;
          }
          // The coupon ran out between the preview and now, so the price went up.
          Alert.alert(
            'Coupon not applied',
            `${created.coupon_reason}\n\nYou'll be charged ${formatPrice(created.amount)}.`,
            [
              { text: 'Cancel', style: 'cancel', onPress: () => void totals.preview.refetch() },
              { text: 'Continue', onPress: () => openPayment(created) },
            ],
          );
        },
        onError: (error) => Alert.alert("Couldn't place your order", error.message || 'Please try again.'),
      },
    );
  };

  const paymentStopped = (reason: string) => {
    if (holdScreen.current) return;
    setPayOrder(null);
    setNotCompleted(reason);
    scrollRef.current?.scrollTo({ y: 0 });
  };

  if (paid) {
    return (
      <ConfirmingPayment
        failed={verifyOrder.isError}
        onOrders={() => {
          holdScreen.current = false;
          navigation.replace('MyOrders');
        }}
        onRetry={() => confirmPayment(paid)}
        paymentId={paid.razorpay_payment_id}
      />
    );
  }
  if (purchasableItems(cart).length === 0) {
    return (
      <ShopState
        action="Shop products"
        icon="bag-outline"
        onAction={() => navigation.navigate('ProductCatalog', {})}
        text="Add products to your cart first."
        title="Nothing to check out"
      />
    );
  }

  return (
    <>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
      >
        <CheckoutSteps current={1} />

        {notCompleted ? (
          <View accessibilityRole="alert" style={styles.notice}>
            <Text style={styles.noticeTitle}>Payment not completed</Text>
            <Text style={styles.noticeText}>{notCompleted}</Text>
          </View>
        ) : null}
        {totals.blocked ? (
          <Pressable accessibilityRole="alert" onPress={() => navigation.goBack()} style={styles.notice}>
            <Text style={styles.noticeText}>
              Some items are out of stock or low on stock.{' '}
              <Text style={styles.noticeTitle}>Update your cart</Text> to continue.
            </Text>
          </Pressable>
        ) : null}

        <AddressStep
          errors={errors}
          form={form}
          onChange={(changes) => {
            setForm((current) => ({ ...current, ...changes }));
            setErrors((current) => {
              const next = { ...current };
              for (const key of Object.keys(changes)) delete next[key as keyof AddressForm];
              return next;
            });
          }}
          onSelect={setSelected}
          pincode={pincode}
          saved={addresses}
          selected={selected}
        />

        <Card
          action={
            <Pressable hitSlop={12} onPress={() => navigation.goBack()}>
              <Text style={styles.edit}>Edit</Text>
            </Pressable>
          }
          title="Your order"
        >
          <View style={styles.items}>
            {totals.items.map((item) => (
              <ProductLine
                key={item.id}
                name={item.name ?? 'Product'}
                quantity={item.quantity}
                total={item.total}
                uri={item.image_url}
              />
            ))}
          </View>
        </Card>

        <CouponSection code={coupon} onChange={setCoupon} preview={totals.preview} subtotal={totals.subtotal} />
        <PriceDetails {...totals.priceDetails} />
        <Text style={styles.secure}>You’ll pay on Razorpay’s secure payment window.</Text>
      </ScrollView>

      <PayBar saved={totals.saved} total={totals.total}>
        <ShopButton
          busy={busy}
          disabled={totals.blocked || pricing}
          icon="lock-closed"
          label={`Pay ${formatPrice(totals.total)}`}
          onPress={pay}
        />
      </PayBar>

      <RazorpayCheckout
        description="Product Order"
        onDismiss={() =>
          paymentStopped(
            'Your cart and address are still here. If money left your account, check My orders before paying again.',
          )
        }
        onError={paymentStopped}
        onSuccess={confirmPayment}
        order={payOrder}
        prefill={{ name: contact?.full_name, email: user?.email, contact: contact?.phone }}
        visible={!!payOrder}
      />
    </>
  );
}

/** Between the charge and the confirmed order. The webhook also confirms it if this never does. */
function ConfirmingPayment({
  failed,
  paymentId,
  onRetry,
  onOrders,
}: {
  failed: boolean;
  paymentId: string;
  onRetry: () => void;
  onOrders: () => void;
}) {
  if (!failed) {
    return (
      <View style={styles.confirming}>
        <ActivityIndicator color={c.accent} size="large" />
        <Text style={styles.confirmingTitle}>Confirming your payment</Text>
        <Text style={styles.confirmingText}>
          Payment received. Please stay on this screen while we place your order.
        </Text>
      </View>
    );
  }
  return (
    <View style={styles.confirming}>
      <Text style={styles.confirmingTitle}>We got your payment</Text>
      <Text style={styles.confirmingText}>
        But we couldn’t finish your order yet. You won’t be charged again: tap Confirm order to try once more.
      </Text>
      <Text selectable style={styles.confirmingText}>
        Payment ID: {paymentId}
      </Text>
      <View style={styles.confirmingActions}>
        <ShopButton label="Confirm order" onPress={onRetry} />
        <ShopButton label="Check my orders" onPress={onOrders} secondary />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: c.page, flex: 1 },
  page: { backgroundColor: c.tile, flex: 1 },
  loader: { marginTop: 80 },
  content: { gap: 12, padding: 12, paddingBottom: 24 },
  notice: { backgroundColor: '#FFFBEB', borderRadius: 16, gap: 2, padding: 16 },
  noticeTitle: { color: c.ink, fontFamily: 'Inter_700Bold', fontSize: 14 },
  noticeText: { color: c.ink, fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 20 },
  edit: { color: c.accent, fontFamily: 'Inter_700Bold', fontSize: 13 },
  items: { gap: 12 },
  secure: { color: c.muted, fontFamily: 'Inter_400Regular', fontSize: 12, textAlign: 'center' },
  confirming: { alignItems: 'center', flex: 1, gap: 12, justifyContent: 'center', padding: 32 },
  confirmingTitle: { color: c.ink, fontFamily: 'Inter_700Bold', fontSize: 20, textAlign: 'center' },
  confirmingText: { color: c.muted, fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 21, textAlign: 'center' },
  confirmingActions: { alignSelf: 'stretch', gap: 10, marginTop: 8 },
});
