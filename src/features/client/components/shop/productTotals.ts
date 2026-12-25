import {
  useProductCouponPreview,
  type ProductCartItem,
  type ProductCartResponse,
} from '@/services/api/hooks/useProductsAPI';

/** Lines that can be bought. Deactivated products stay in the cart but are never charged. */
export const purchasableItems = (cart: ProductCartResponse) =>
  cart.items.filter((item) => item.is_active !== false);

/** Why this line would make the backend refuse the order, or null when it is fine. */
export function lineProblem(item: ProductCartItem): string | null {
  const stock = item.stock_quantity ?? 0;
  if (item.is_active === false) return 'No longer available';
  if (stock <= 0) return 'Out of stock';
  if (item.quantity > stock) return `Only ${stock} left`;
  return null;
}

export const orderLines = (items: ProductCartItem[]) =>
  items.map(({ product_id, quantity }) => ({ product_id, quantity }));

/**
 * What the cart costs with a coupon, for the cart and the checkout. The discount
 * and total are always the backend's; only the MRP saving is summed here.
 */
export function useProductTotals(cart: ProductCartResponse, coupon: string | null) {
  const items = purchasableItems(cart);
  const preview = useProductCouponPreview(coupon, orderLines(items));

  const applied = coupon && preview.data?.valid ? preview.data : null;
  const subtotal = cart.total_amount;
  const couponDiscount = applied?.breakdown?.discount_amount ?? 0;
  const total = applied?.breakdown?.total_amount ?? subtotal;
  const mrp = items.reduce((sum, item) => sum + (item.mrp ?? item.price) * item.quantity, 0);

  return {
    items,
    preview,
    subtotal,
    total,
    saved: mrp - subtotal + couponDiscount,
    blocked: items.length === 0 || items.some((item) => lineProblem(item) !== null),
    /** The code to send with the order, once the backend has accepted it. */
    couponCode: applied?.coupon_code ?? null,
    priceDetails: { mrp, subtotal, couponCode: coupon, couponDiscount, total },
  };
}
