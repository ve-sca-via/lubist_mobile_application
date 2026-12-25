import Ionicons from '@expo/vector-icons/Ionicons';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import type { MyProductOrder, ProductOrderItem } from '@/services/api/hooks/useProductsAPI';
import { shopColors as c } from '@/theme/palette';

import { formatOrderDate, trackerSteps } from '../orderDisplay';
import { readAddress, type AddressForm } from './address';
import { Card, PriceDetails, ProductLine } from './CheckoutBlocks';

/** Everything about a placed order below its heading: the confirmation and the order's own page. */
export function OrderSummary({
  order,
  onProduct,
}: {
  order: MyProductOrder;
  onProduct: (item: ProductOrderItem) => void;
}) {
  const items = order.items ?? [];
  return (
    <>
      <OrderTracker order={order} />
      <Card title={items.length === 1 ? 'Item' : `Items (${items.length})`}>
        <View style={styles.items}>
          {items.map((item) => (
            <ProductLine
              key={item.id}
              name={item.product_name}
              onPress={() => onProduct(item)}
              quantity={item.quantity}
              total={item.total_price}
              uri={item.image_url}
            />
          ))}
        </View>
      </Card>
      {order.shipping_address ? (
        <Card title="Delivery address">
          <View style={styles.address}>
            <Ionicons color={c.accent} name="location-outline" size={20} />
            <AddressText address={readAddress(order.shipping_address)} />
          </View>
        </Card>
      ) : null}
      <PriceDetails
        couponCode={order.coupon_code}
        couponDiscount={order.discount_total ?? 0}
        subtotal={order.subtotal ?? order.total_amount}
        total={order.total_amount}
        totalLabel={order.payment_status === 'pending' ? 'Amount' : 'Paid'}
      />
    </>
  );
}

export function StatusBadge({ label, bg, fg }: { label: string; bg: string; fg: string }) {
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.badgeText, { color: fg }]}>{label}</Text>
    </View>
  );
}

export function AddressText({ address }: { address: AddressForm }) {
  return (
    <View style={styles.flex}>
      {address.full_name ? <Text style={styles.name}>{address.full_name}</Text> : null}
      <Text style={styles.text}>{address.street}</Text>
      <Text style={styles.text}>
        {address.city}, {address.state} {address.postal_code}
      </Text>
      <Text style={styles.text}>Phone: {address.phone}</Text>
    </View>
  );
}

function OrderTracker({ order }: { order: MyProductOrder }) {
  const steps = trackerSteps(order);
  if (steps.length === 0) return null;
  const { courier_name: courier, tracking_number: number, tracking_url: url } = order;

  return (
    <Card title="Order status">
      {steps.map((step, index) => (
        <View
          accessibilityLabel={`${step.label}: ${step.done ? formatOrderDate(step.at) || 'done' : 'not yet'}`}
          accessible
          key={step.label}
          style={styles.step}
        >
          <View style={styles.rail}>
            <View style={[styles.dot, step.done && styles.done]}>
              {step.done ? <Ionicons color="#FFFFFF" name="checkmark" size={14} /> : null}
            </View>
            {index < steps.length - 1 ? (
              <View style={[styles.railLine, steps[index + 1].done && styles.done]} />
            ) : null}
          </View>
          <View style={styles.stepBody}>
            <Text style={[styles.stepLabel, step.done && styles.name]}>{step.label}</Text>
            {step.done && step.at ? <Text style={styles.date}>{formatOrderDate(step.at)}</Text> : null}
          </View>
        </View>
      ))}
      {courier || number || url ? (
        <View style={styles.shipment}>
          <Ionicons color={c.ink} name="cube-outline" size={20} />
          <View style={styles.flex}>
            <Text style={styles.name}>{courier || 'Courier'}</Text>
            {number ? (
              <Text selectable style={styles.date}>
                {number}
              </Text>
            ) : null}
          </View>
          {url && /^https?:\/\//i.test(url) ? (
            <Pressable accessibilityRole="link" hitSlop={12} onPress={() => void Linking.openURL(url)}>
              <Text style={styles.track}>Track</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  items: { gap: 14 },
  address: { flexDirection: 'row', gap: 10 },
  name: { color: c.ink, fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  text: { color: c.muted, fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 21 },
  step: { flexDirection: 'row', gap: 12 },
  rail: { alignItems: 'center' },
  dot: {
    alignItems: 'center',
    backgroundColor: '#E5E7EB',
    borderRadius: 12,
    height: 24,
    justifyContent: 'center',
    width: 24,
  },
  done: { backgroundColor: c.save },
  railLine: { backgroundColor: '#E5E7EB', flex: 1, minHeight: 20, width: 2 },
  stepBody: { paddingBottom: 14, paddingTop: 2 },
  stepLabel: { color: c.muted, fontFamily: 'Inter_400Regular', fontSize: 14 },
  date: { color: c.muted, fontFamily: 'Inter_400Regular', fontSize: 12, marginTop: 1 },
  shipment: {
    alignItems: 'center',
    backgroundColor: c.tile,
    borderRadius: 12,
    flexDirection: 'row',
    gap: 12,
    padding: 12,
  },
  track: { color: c.accent, fontFamily: 'Inter_700Bold', fontSize: 14 },
});
