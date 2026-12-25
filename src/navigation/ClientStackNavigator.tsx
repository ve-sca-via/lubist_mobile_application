import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { ClientNavigator } from '@/navigation/ClientNavigator';
import { SalonDetailsScreen } from '@/features/client/screens/SalonDetailsScreen';
import { SalonServicesScreen } from '@/features/client/screens/SalonServicesScreen';
import { SelectTimeScreen } from '@/features/client/screens/SelectTimeScreen';
import { CheckoutScreen } from '@/features/client/screens/CheckoutScreen';
import { BookingConfirmedScreen } from '@/features/client/screens/BookingConfirmedScreen';
import { ProductCatalogScreen } from '@/features/client/screens/ProductCatalogScreen';
import { ProductDetailScreen } from '@/features/client/screens/ProductDetailScreen';
import { CartScreen } from '@/features/client/screens/CartScreen';
import { ProductCheckoutScreen } from '@/features/client/screens/ProductCheckoutScreen';
import { OrderPlacedScreen } from '@/features/client/screens/OrderPlacedScreen';
import { ServiceCartScreen } from '@/features/client/screens/ServiceCartScreen';
import { ClientAccountScreen } from '@/features/client/screens/ClientAccountScreen';
import { ProfileScreen } from '@/features/client/screens/ProfileScreen';
import { MyReviewsScreen } from '@/features/client/screens/MyReviewsScreen';
import { ClientOffersScreen } from '@/features/client/screens/ClientOffersScreen';
import { WebPageScreen } from '@/features/client/screens/WebPageScreen';
import { NotificationsScreen } from '@/features/client/screens/NotificationsScreen';
import { usePushNotifications } from '@/services/notifications/usePushNotifications';
import { useAuth } from '@/store/AuthContext';
import { MyOrdersScreen } from '@/features/client/screens/MyOrdersScreen';
import { OrderDetailScreen } from '@/features/client/screens/OrderDetailScreen';

import { ClientStackParamList } from './navigation.types';

const Stack = createNativeStackNavigator<ClientStackParamList>();

export function ClientStackNavigator() {
  // Push registration + tap handling for the signed-in customer.
  const { user } = useAuth();
  usePushNotifications(!!user && !user.guest);

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen component={ClientNavigator} name="Tabs" />
      <Stack.Screen component={ClientAccountScreen} name="Saved" />
      <Stack.Screen component={ProfileScreen} name="Profile" />
      <Stack.Screen component={SalonDetailsScreen} name="SalonDetails" />
      <Stack.Screen component={SalonServicesScreen} name="SalonServices" />
      <Stack.Screen component={SelectTimeScreen} name="SelectTime" />
      <Stack.Screen component={CheckoutScreen} name="Checkout" />
      <Stack.Screen component={BookingConfirmedScreen} name="BookingConfirmed" />
      <Stack.Screen component={ProductCatalogScreen} name="ProductCatalog" />
      <Stack.Screen component={ProductDetailScreen} name="ProductDetail" />
      <Stack.Screen component={CartScreen} name="Cart" />
      <Stack.Screen component={ProductCheckoutScreen} name="ProductCheckout" />
      <Stack.Screen component={OrderPlacedScreen} name="OrderPlaced" />
      <Stack.Screen component={ServiceCartScreen} name="ServiceCart" />
      <Stack.Screen component={MyReviewsScreen} name="MyReviews" />
      <Stack.Screen component={MyOrdersScreen} name="MyOrders" />
      <Stack.Screen component={OrderDetailScreen} name="OrderDetail" />
      <Stack.Screen component={ClientOffersScreen} name="Offers" />
      <Stack.Screen component={WebPageScreen} name="WebPage" />
      <Stack.Screen component={NotificationsScreen} name="Notifications" />
    </Stack.Navigator>
  );
}
