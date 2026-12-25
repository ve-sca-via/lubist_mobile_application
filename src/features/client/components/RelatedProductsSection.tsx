import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { useRelatedProducts } from '@/services/api/hooks/useProductsAPI';

import type { CardCart } from './shop/ProductCard';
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

const styles = StyleSheet.create({
  section: { marginTop: 28 },
});
