import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { useRelatedProducts } from '@/services/api/hooks/useProductsAPI';

import { useCardCart, type CardCart } from './shop/ProductCard';
import { ProductRow, SectionHeader } from './shop/ShopBlocks';

/**
 * "Related products" at the bottom of the product page: the backend's
 * /products/{id}/related (same category first, then backfilled), in the shop's
 * card row. Renders nothing while loading or when nothing is related, so the
 * page never shows a lonely heading.
 */
export const RelatedProductsSection = memo(function RelatedProductsSection({
  productId,
  cart,
}: {
  productId?: string;
  cart: CardCart;
}) {
  const { data } = useRelatedProducts(productId);
  const products = data?.products ?? [];
  if (products.length === 0) return null;

  return (
    <View style={styles.section}>
      <SectionHeader title="Related products" />
      <ProductRow cart={cart} products={products} />
    </View>
  );
});

/** The same products as a card for the cart and confirmation, without what was already picked. */
export function SuggestedProducts({ productIds }: { productIds: string[] }) {
  const cart = useCardCart();
  const { data } = useRelatedProducts(productIds[0]);
  const products = (data?.products ?? []).filter((product) => !productIds.includes(product.id));
  if (products.length === 0) return null;

  return (
    <View style={styles.card}>
      <SectionHeader title="You may also like" />
      <ProductRow cart={cart} products={products} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, overflow: 'hidden', paddingVertical: 16 },
  section: { marginTop: 28 },
});
