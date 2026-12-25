import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ActivityIndicator, Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { formatOrderDate, orderStatus, orderStatusNote } from '@/features/client/components/orderDisplay';
import { ScreenHeader, ShopState } from '@/features/client/components/shop/CheckoutBlocks';
import { OrderSummary, StatusBadge } from '@/features/client/components/shop/OrderBlocks';
import type { ClientStackParamList } from '@/navigation/navigation.types';
import { useProductOrder } from '@/services/api/hooks/useProductsAPI';
import { shopColors as c } from '@/theme/palette';

const SUPPORT_EMAIL = 'support@lubist.com';

export function OrderDetailScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ClientStackParamList, 'OrderDetail'>>();
  const { params } = useRoute<RouteProp<ClientStackParamList, 'OrderDetail'>>();
  const { data: order, isLoading, refetch, isRefetching } = useProductOrder(params.orderId);
  const note = order ? orderStatusNote(order) : null;

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <ScreenHeader onBack={() => navigation.goBack()} title="Order details" />
      <View style={styles.page}>
        {isLoading ? <ActivityIndicator color={c.accent} size="large" style={styles.loader} /> : null}
        {!isLoading && !order ? (
          <ShopState
            action="Try again"
            icon="cloud-offline-outline"
            onAction={() => void refetch()}
            title="We couldn't load this order"
          />
        ) : null}
        {order ? (
          <ScrollView
            contentContainerStyle={styles.content}
            refreshControl={
              <RefreshControl colors={[c.accent]} onRefresh={refetch} refreshing={isRefetching} tintColor={c.accent} />
            }
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.head}>
              <View style={styles.headRow}>
                <Text selectable style={styles.number}>
                  {order.order_number}
                </Text>
                <StatusBadge {...orderStatus(order)} />
              </View>
              <Text style={styles.muted}>Placed on {formatOrderDate(order.created_at)}</Text>
            </View>
            {note ? (
              <View style={styles.note}>
                <Text style={styles.noteText}>{note}</Text>
              </View>
            ) : null}

            <OrderSummary
              onProduct={(item) =>
                navigation.push('ProductDetail', { productId: item.product_id, productName: item.product_name })
              }
              order={order}
            />

            <Text style={[styles.muted, styles.help]}>
              Need help with this order?{' '}
              <Text
                accessibilityRole="link"
                onPress={() =>
                  // Rejects when the phone has no mail app; the address is then all we can offer.
                  Linking.openURL(
                    `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Order ${order.order_number}`)}`,
                  ).catch(() => {})
                }
                style={styles.link}
              >
                {SUPPORT_EMAIL}
              </Text>
            </Text>
          </ScrollView>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: c.page, flex: 1 },
  page: { backgroundColor: c.tile, flex: 1 },
  loader: { marginTop: 80 },
  content: { gap: 12, padding: 12, paddingBottom: 40 },
  head: { gap: 4, paddingHorizontal: 4, paddingVertical: 4 },
  headRow: { alignItems: 'center', columnGap: 10, flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 },
  number: { color: c.ink, fontFamily: 'Inter_700Bold', fontSize: 16 },
  muted: { color: c.muted, fontFamily: 'Inter_400Regular', fontSize: 13 },
  note: { backgroundColor: '#FFFBEB', borderRadius: 16, padding: 16 },
  noteText: { color: c.ink, fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 20 },
  help: { paddingHorizontal: 4 },
  link: { color: c.ink, fontFamily: 'Inter_600SemiBold', textDecorationLine: 'underline' },
});
