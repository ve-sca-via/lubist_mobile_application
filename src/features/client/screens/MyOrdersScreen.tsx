import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { memo, useCallback } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { formatOrderDate, orderStatus } from '@/features/client/components/orderDisplay';
import { ProductThumb, ScreenHeader, ShopState } from '@/features/client/components/shop/CheckoutBlocks';
import { StatusBadge } from '@/features/client/components/shop/OrderBlocks';
import type { ClientStackParamList } from '@/navigation/navigation.types';
import { formatPrice, useMyProductOrders, type MyProductOrder } from '@/services/api/hooks/useProductsAPI';
import { useAuth } from '@/store/AuthContext';
import { shopColors as c } from '@/theme/palette';

const MAX_THUMBS = 4;

const OrderRow = memo(function OrderRow({
  order,
  onPress,
}: {
  order: MyProductOrder;
  onPress: (order: MyProductOrder) => void;
}) {
  const items = order.items ?? [];
  const hidden = items.length - MAX_THUMBS;
  return (
    <Pressable onPress={() => onPress(order)} style={styles.card}>
      <View style={styles.cardTop}>
        <StatusBadge {...orderStatus(order)} />
        <Text style={styles.date}>{formatOrderDate(order.created_at)}</Text>
      </View>
      <View style={styles.thumbs}>
        {items.slice(0, MAX_THUMBS).map((item) => (
          <ProductThumb key={item.id} name={item.product_name} size={58} uri={item.image_url} />
        ))}
        {hidden > 0 ? <Text style={styles.more}>+{hidden}</Text> : null}
        <View style={styles.chevron}>
          <Ionicons color={c.muted} name="chevron-forward" size={20} />
        </View>
      </View>
      <Text numberOfLines={1} style={styles.names}>
        {items.map((item) => item.product_name).join(', ')}
      </Text>
      <Text style={styles.amount}>{formatPrice(order.total_amount)}</Text>
    </Pressable>
  );
});

const orderKey = (order: MyProductOrder) => order.id;

export function MyOrdersScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ClientStackParamList, 'MyOrders'>>();
  const { isAuthenticated, user } = useAuth();
  const signedIn = isAuthenticated && !user?.guest;
  const { data: orders, isLoading, refetch, isRefetching } = useMyProductOrders(signedIn);

  const openOrder = useCallback(
    (order: MyProductOrder) =>
      navigation.navigate('OrderDetail', { orderId: order.id, orderNumber: order.order_number }),
    [navigation],
  );

  const body = () => {
    if (!signedIn) {
      return (
        <ShopState
          action="Sign in"
          icon="receipt-outline"
          onAction={() => navigation.navigate('Profile')}
          title="Sign in to see your orders"
        />
      );
    }
    if (isLoading) return <ActivityIndicator color={c.accent} size="large" style={styles.loader} />;
    if (!orders) {
      return (
        <ShopState
          action="Try again"
          icon="cloud-offline-outline"
          onAction={() => void refetch()}
          title="We couldn't load your orders"
        />
      );
    }
    return (
      <FlatList
        contentContainerStyle={styles.list}
        data={orders}
        keyExtractor={orderKey}
        ListEmptyComponent={
          <ShopState
            action="Shop products"
            icon="bag-outline"
            onAction={() => navigation.navigate('ProductCatalog', {})}
            text="Your product orders will show up here."
            title="No orders yet"
          />
        }
        refreshControl={
          <RefreshControl colors={[c.accent]} onRefresh={refetch} refreshing={isRefetching} tintColor={c.accent} />
        }
        renderItem={({ item }) => <OrderRow onPress={openOrder} order={item} />}
        showsVerticalScrollIndicator={false}
      />
    );
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <ScreenHeader onBack={() => navigation.goBack()} title="My orders" />
      <View style={styles.page}>{body()}</View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: c.page, flex: 1 },
  page: { backgroundColor: c.tile, flex: 1 },
  loader: { marginTop: 80 },
  list: { gap: 12, padding: 12, paddingBottom: 40 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16 },
  cardTop: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  date: { color: c.muted, fontFamily: 'Inter_400Regular', fontSize: 12 },
  thumbs: { alignItems: 'center', flexDirection: 'row', gap: 8, marginTop: 12 },
  more: { color: c.muted, fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  chevron: { alignItems: 'flex-end', flex: 1 },
  names: { color: c.ink, fontFamily: 'Inter_400Regular', fontSize: 14, marginTop: 12 },
  amount: { color: c.ink, fontFamily: 'Inter_700Bold', fontSize: 14, marginTop: 2 },
});
