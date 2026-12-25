import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { orderStatus, orderStatusNote } from '@/features/client/components/orderDisplay';
import { SuggestedProducts } from '@/features/client/components/RelatedProductsSection';
import { CheckoutSteps, ShopButton, ShopState } from '@/features/client/components/shop/CheckoutBlocks';
import { OrderSummary } from '@/features/client/components/shop/OrderBlocks';
import type { ClientStackParamList } from '@/navigation/navigation.types';
import { useProductOrder } from '@/services/api/hooks/useProductsAPI';
import { shopColors as c } from '@/theme/palette';

/** Reads the order itself, so it never claims an unpaid order was placed. */
export function OrderPlacedScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ClientStackParamList>>();
  const { orderId } = useRoute<RouteProp<ClientStackParamList, 'OrderPlaced'>>().params;
  const { data: order, isLoading } = useProductOrder(orderId);

  if (!order) {
    return (
      <SafeAreaView style={styles.page}>
        {isLoading ? (
          <ActivityIndicator color={c.accent} size="large" style={styles.loader} />
        ) : (
          <ShopState
            action="My orders"
            icon="receipt-outline"
            onAction={() => navigation.replace('MyOrders')}
            text="If you've just paid, your order is safe. You'll find it in My orders."
            title="We couldn't open this order"
          />
        )}
      </SafeAreaView>
    );
  }

  const note = orderStatusNote(order);
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.page}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {note ? null : <CheckoutSteps current={2} />}

        <View style={styles.hero}>
          {note ? (
            <Ionicons color={c.urgent} name="alert-circle-outline" size={60} />
          ) : (
            <View style={styles.tick}>
              <Ionicons color="#FFFFFF" name="checkmark" size={38} />
            </View>
          )}
          <Text accessibilityRole="header" style={styles.title}>
            {note ? orderStatus(order).label : 'Thank you, your order is placed!'}
          </Text>
          <Text style={styles.text}>{note ?? "We'll update this order as soon as it ships."}</Text>
          <Text selectable style={styles.number}>
            {order.order_number}
          </Text>
          <View style={styles.actions}>
            <ShopButton
              label={note ? 'View order' : 'Track order'}
              onPress={() => navigation.navigate('OrderDetail', { orderId, orderNumber: order.order_number })}
            />
            <ShopButton
              label="Continue shopping"
              onPress={() => navigation.navigate('ProductCatalog', {})}
              secondary
            />
          </View>
        </View>

        <OrderSummary
          onProduct={(item) =>
            navigation.push('ProductDetail', { productId: item.product_id, productName: item.product_name })
          }
          order={order}
        />
        <SuggestedProducts productIds={order.items.map((item) => item.product_id)} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: c.tile, flex: 1 },
  loader: { marginTop: 120 },
  content: { gap: 12, padding: 12, paddingBottom: 40 },
  hero: { alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 16, paddingHorizontal: 16, paddingVertical: 28 },
  tick: {
    alignItems: 'center',
    backgroundColor: c.save,
    borderRadius: 32,
    height: 64,
    justifyContent: 'center',
    width: 64,
  },
  title: { color: c.ink, fontFamily: 'Montserrat_700Bold', fontSize: 22, marginTop: 16, textAlign: 'center' },
  text: { color: c.muted, fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 20, marginTop: 6, textAlign: 'center' },
  number: { color: c.ink, fontFamily: 'Inter_600SemiBold', fontSize: 13, marginTop: 12 },
  actions: { alignSelf: 'stretch', gap: 10, marginTop: 20 },
});
