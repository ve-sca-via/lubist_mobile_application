import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';

import { ShopView } from './ProductCatalogScreen';

/** The Shopping tab is the shop home; the floating tab bar sits over its bottom edge. */
export function ClientShoppingScreen() {
  return <ShopView bottomInset={useBottomTabBarHeight()} />;
}
