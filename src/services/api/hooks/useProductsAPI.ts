import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { apiDelete, apiGet, apiPost, apiPut } from '../client';
import { resolveImageUrl } from '../imageUrl';
import type { ApiRequestBody, ApiResponse, Schema, WithFields } from '../types';

// ==========================================
// TYPES (generated from the backend contract)
// ==========================================

export type Product = Schema<'Product'>;
export type ShopHome = Schema<'ShopHomeResponse'>;
export type ShopBanner = Schema<'ShopBanner'>;
export type ShopOffer = Schema<'ShopOffer'>;
export type ShopCollection = Schema<'ShopCollection'>;
export type ShopCategory = Schema<'ProductCategory'>;
export type ProductFacets = Schema<'ProductFacetsResponse'>;

type ProductListResponse = Schema<'ProductListResponse'>;
type ProductResponse = WithFields<Schema<'ProductResponse'>, { product: Product }>;

// `/products/categories` has no declared response model.
interface ProductCategoriesResponse {
  success: boolean;
  categories: string[];
}

interface ListProductsParams {
  category?: string;
  isFeatured?: boolean;
  search?: string;
  limit?: number;
  offset?: number;
  enabled?: boolean;
}

export type ProductSort = 'relevance' | 'newest' | 'price_asc' | 'price_desc' | 'discount';

/** The shop listing's filters; each maps to a `GET /products` query param. */
export interface ProductFilters {
  category?: string;
  search?: string;
  sort?: ProductSort;
  brands?: string[];
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  featured?: boolean;
}

function filterParams(f: ProductFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (f.category) params.set('category', f.category);
  if (f.search?.trim()) params.set('search', f.search.trim());
  if (f.sort && f.sort !== 'relevance') params.set('sort', f.sort);
  f.brands?.forEach((brand) => params.append('brand', brand));
  if (f.minPrice != null) params.set('min_price', String(f.minPrice));
  if (f.maxPrice != null) params.set('max_price', String(f.maxPrice));
  if (f.inStock) params.set('in_stock', 'true');
  if (f.featured) params.set('is_featured', 'true');
  return params;
}

// ==========================================
// PRICE / IMAGE HELPERS
// ==========================================

/**
 * The price actually charged for a product (discount_price when present, else
 * price). For B2B roles the backend already swaps discount_price for the B2B
 * value, so this stays correct without role logic on the client.
 */
export function effectivePrice(product: Product): number {
  return product.discount_price ?? product.price ?? 0;
}

/** Original price to strike through — only meaningful when a discount applies. */
export function originalPrice(product: Product): number | null {
  return product.discount_price != null && product.discount_price < product.price
    ? product.price
    : null;
}

/**
 * Percent saved against MRP, from the prices themselves: the stored
 * `discount_percentage` can be blank, and for B2B roles it describes the retail
 * discount, not the price shown.
 */
export function savingPercent(product: Product): number | null {
  const original = originalPrice(product);
  return original ? Math.round(((original - effectivePrice(product)) / original) * 100) : null;
}

/** "25% OFF" label, or null when there's no discount. */
export function discountLabel(product: Product): string | null {
  const pct = savingPercent(product);
  return pct ? `${pct}% OFF` : null;
}

export const isInStock = (product: Product) => (product.stock_quantity ?? 0) > 0;

/** Format a rupee amount the way the catalog mocks did (₹986, ₹1,850). */
export function formatPrice(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

/** First product image, rewritten for the dev LAN host. Null when none. */
export function productImageUri(product: Product): string | null {
  const first = product.image_urls?.[0];
  return resolveImageUrl(first ?? null);
}

// ==========================================
// HOOKS
// ==========================================

/** List/search products with optional category, featured, and text filters. */
export function useProducts({
  category,
  isFeatured,
  search,
  limit = 50,
  offset = 0,
  enabled = true,
}: ListProductsParams = {}) {
  return useQuery({
    queryKey: ['products', category ?? null, isFeatured ?? null, search ?? null, limit, offset],
    enabled,
    queryFn: async () => {
      const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
      if (category) params.set('category', category);
      if (isFeatured != null) params.set('is_featured', String(isFeatured));
      if (search?.trim()) params.set('search', search.trim());
      return await apiGet<ProductListResponse>(`/api/v1/products?${params.toString()}`);
    },
  });
}

const SHOP_PAGE_SIZE = 20;

/** The shop listing, a page at a time, for an infinite grid. */
export function useProductPages(filters: ProductFilters) {
  return useInfiniteQuery({
    queryKey: ['productPages', filters],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const params = filterParams(filters);
      params.set('limit', String(SHOP_PAGE_SIZE));
      params.set('offset', String(pageParam));
      return await apiGet<ProductListResponse>(`/api/v1/products?${params.toString()}`);
    },
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, page) => n + page.products.length, 0);
      return last.products.length === SHOP_PAGE_SIZE && loaded < (last.total ?? Infinity)
        ? loaded
        : undefined;
    },
  });
}

/** Brand and category counts and the price range, for the filter sheet. */
export function useProductFacets(filters: ProductFilters, enabled = true) {
  return useQuery({
    queryKey: ['productFacets', filters],
    enabled,
    placeholderData: keepPreviousData,
    queryFn: async () =>
      await apiGet<ProductFacets>(`/api/v1/products/facets?${filterParams(filters).toString()}`),
  });
}

/** How many products match, for the filter sheet's "Show N products". */
export function useProductCount(filters: ProductFilters, enabled = true) {
  return useQuery({
    queryKey: ['productCount', filters],
    enabled,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const params = filterParams(filters);
      params.set('limit', '1');
      const res = await apiGet<ProductListResponse>(`/api/v1/products?${params.toString()}`);
      return res.total ?? 0;
    },
  });
}

/**
 * Everything the admin merchandises on the shop: banners, offers, category
 * tiles and collections. Sent with the user's token, so B2B buyers get their
 * prices, offers and B2B-only blocks.
 */
export function useShopHome() {
  return useQuery({
    queryKey: ['shopHome'],
    queryFn: async () => await apiGet<ShopHome>('/api/v1/shop/home'),
  });
}

/** Featured products for the "Trending now" carousel. */
export function useFeaturedProducts(limit = 10) {
  return useProducts({ isFeatured: true, limit });
}

/** Distinct product categories for filter chips / "shop by category". */
export function useProductCategories() {
  return useQuery({
    queryKey: ['productCategories'],
    queryFn: async () =>
      await apiGet<ProductCategoriesResponse>('/api/v1/products/categories'),
  });
}

/** Single product by UUID. */
export function useProduct(productId?: string) {
  return useQuery({
    queryKey: ['product', productId ?? null],
    enabled: !!productId,
    queryFn: async () => await apiGet<ProductResponse>(`/api/v1/products/${productId}`),
  });
}

/** Single product by SEO-friendly slug. */
export function useProductBySlug(slug?: string) {
  return useQuery({
    queryKey: ['productSlug', slug ?? null],
    enabled: !!slug,
    queryFn: async () => await apiGet<ProductResponse>(`/api/v1/products/slug/${slug}`),
  });
}

/**
 * Products related to the one being viewed, for the "Related Products" section
 * at the bottom of the detail screen. Backend ranks same-category first, then
 * backfills (see /products/{id}/related). Returns the same Product shape as the
 * catalog, with B2B pricing already applied for B2B roles.
 */
export function useRelatedProducts(productId?: string, limit = 10) {
  return useQuery({
    queryKey: ['relatedProducts', productId ?? null, limit],
    enabled: !!productId,
    queryFn: async () =>
      await apiGet<ProductListResponse>(`/api/v1/products/${productId}/related?limit=${limit}`),
  });
}

// ==========================================
// PRODUCT CART (mapped from backend customers.py /product-cart/*)
// All routes require a bearer token; these screens are only reachable when
// logged in as a customer, so the queries can stay enabled.
// ==========================================

/** A processed product-cart line item (backend already computes price/total). */
export type ProductCartItem = Schema<'ProductCartItem'>;

export type ProductCartResponse = Schema<'ProductCartResponse'>;

const PRODUCT_CART_KEY = ['productCart'];

/** Full product cart with computed line totals and grand total. */
export function useProductCart() {
  return useQuery({
    queryKey: PRODUCT_CART_KEY,
    queryFn: async () => await apiGet<ProductCartResponse>('/api/v1/customers/product-cart'),
  });
}

/** Add a product to the cart (or increment its quantity). */
export function useAddToProductCart() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: Schema<'ProductCartItemAdd'>) =>
      await apiPost<Schema<'ProductCartOperationResponse'>>('/api/v1/customers/product-cart', {
        quantity: 1,
        ...data,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: PRODUCT_CART_KEY }),
  });
}

/** Set a cart line's quantity (backend removes the line when quantity <= 0). */
export function useUpdateProductCartItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ itemId, quantity }: { itemId: string; quantity: number }) =>
      await apiPut<Schema<'ProductCartOperationResponse'>>(`/api/v1/customers/product-cart/${itemId}`, {
        quantity,
      } satisfies Schema<'ProductCartItemUpdate'>),
    onSuccess: () => qc.invalidateQueries({ queryKey: PRODUCT_CART_KEY }),
  });
}

/** Remove a single line from the cart. */
export function useRemoveProductCartItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (itemId: string) =>
      await apiDelete(`/api/v1/customers/product-cart/${itemId}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: PRODUCT_CART_KEY }),
  });
}

/** Empty the entire product cart. */
export function useClearProductCart() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => await apiDelete('/api/v1/customers/product-cart/clear/all'),
    onSuccess: () => qc.invalidateQueries({ queryKey: PRODUCT_CART_KEY }),
  });
}

// ==========================================
// PRODUCT ORDERS (mapped from backend product_orders.py /product-orders/*)
// Create builds a Razorpay order from the cart; verify marks it paid. When the
// backend runs without real Razorpay keys it returns dev_mode=true with a fake
// order id — the client then calls dev-verify instead of opening the pay sheet.
// ==========================================

/**
 * Delivery details sent to the backend as `shipping_address`. The backend
 * stores it as untyped JSON, so this shape is a convention, not a contract -
 * but it is the convention the web checkout writes and the admin panel's
 * Product Orders page reads (`street`, `city`, `state`, `postal_code`,
 * `country`, `phone`). Orders placed with other keys show up in admin with a
 * blank address. `full_name` is an extra the web doesn't collect; admin
 * ignores it, but it keeps the recipient's name on the order row.
 */
export interface ShippingAddress {
  full_name?: string;
  street: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  phone: string;
}

/**
 * `CreateOrderRequest`. The backend prices the order server-side; the only
 * discount input it accepts is `coupon_code` (it ignores any client amount).
 */
export type CreateProductOrderPayload = WithFields<
  Schema<'CreateOrderRequest'>,
  { shipping_address: ShippingAddress }
>;

/** A `product_order_items` row. Hand-written: `/my-orders` and `/{id}` declare no response model. */
export interface ProductOrderItem {
  id: string;
  order_id: string;
  product_id: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  image_url: string | null;
}

export type ProductOrderStatus = 'pending' | 'paid' | 'shipped' | 'delivered' | 'cancelled';

/**
 * A `product_orders` row. Hand-written for the same reason as
 * `ProductOrderItem` (source of truth: `product_order_service.py` and the
 * table shape; mirrors the web's `types/order.ts`).
 */
export interface ProductOrder {
  id: string;
  user_id: string;
  order_number: string;
  status: string;
  subtotal: number | null;
  discount_total: number | null;
  coupon_id: string | null;
  coupon_code: string | null;
  total_amount: number;
  // Older app builds wrote other keys (full_name/address_line/pincode), so read defensively.
  shipping_address: (Partial<ShippingAddress> & Record<string, unknown>) | null;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  payment_status: string | null;
  created_at: string;
  updated_at: string | null;
}

/** `GET /product-orders/my-orders` (a bare array of these) and `GET /product-orders/{id}`. */
export type MyProductOrder = ProductOrder & { items: ProductOrderItem[] };

export interface ProductOrderCreateResponse {
  order: ProductOrder;
  razorpay_order_id: string;
  amount: number; // rupees
  amount_paise: number; // smallest unit — what the Razorpay checkout expects
  currency: string;
  key_id: string;
  /**
   * Set when a `coupon_code` was sent but could not be applied at create time
   * (expired / deactivated / usage limit hit since it was validated). The
   * order is still created, at full price - the customer should be told why.
   */
  coupon_reason?: string | null;
  dev_mode: boolean;
}

/** POST /product-orders/verify and /dev-verify/{id}. Hand-written: no response model. */
export interface VerifyProductOrderResponse {
  success: boolean;
  order_id: string;
  order_number: string;
}

export const PRODUCT_ORDERS_KEY = ['productOrders'];

/** Create a product order + Razorpay order from the current cart contents. */
export function useCreateProductOrder() {
  return useMutation({
    mutationFn: async (payload: CreateProductOrderPayload) =>
      // `discount_total: 0` used to be sent here; the contract has no such field
      // (the server computes discounts), so it was silently dropped. Removed.
      await apiPost<ProductOrderCreateResponse>('/api/v1/product-orders/create', payload),
  });
}

/** Verify a Razorpay payment and mark the order paid, then refresh the cart and orders. */
export function useVerifyProductOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: Schema<'VerifyPaymentRequest'>) =>
      await apiPost<VerifyProductOrderResponse>('/api/v1/product-orders/verify', payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: PRODUCT_CART_KEY });
      qc.invalidateQueries({ queryKey: PRODUCT_ORDERS_KEY });
    },
  });
}

/** DEV ONLY: mark an order paid without real Razorpay (backend simulation mode). */
export function useDevVerifyProductOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (orderId: string) =>
      await apiPost<VerifyProductOrderResponse>(`/api/v1/product-orders/dev-verify/${orderId}`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: PRODUCT_CART_KEY });
      qc.invalidateQueries({ queryKey: PRODUCT_ORDERS_KEY });
    },
  });
}

/**
 * The signed-in user's product orders, newest first. Includes unpaid
 * `pending` ones, same as the web's /account/orders. The backend answers a
 * bare array, not `{ success, data }`.
 */
export function useMyProductOrders(enabled = true) {
  return useQuery({
    queryKey: PRODUCT_ORDERS_KEY,
    enabled,
    queryFn: async () => await apiGet<MyProductOrder[]>('/api/v1/product-orders/my-orders'),
  });
}

/**
 * One product order, scoped server-side to the signed-in user (404 otherwise).
 * Seeded from the `/my-orders` cache so opening an order from the list renders
 * instantly; refetched in the background once that seed is stale.
 */
export function useProductOrder(orderId?: string) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: [...PRODUCT_ORDERS_KEY, 'detail', orderId ?? null],
    enabled: !!orderId,
    queryFn: async () =>
      await apiGet<MyProductOrder>(`/api/v1/product-orders/${encodeURIComponent(orderId ?? '')}`),
    initialData: () =>
      qc.getQueryData<MyProductOrder[]>(PRODUCT_ORDERS_KEY)?.find((o) => o.id === orderId),
    initialDataUpdatedAt: () => qc.getQueryState(PRODUCT_ORDERS_KEY)?.dataUpdatedAt,
  });
}

// ------------------------------------------
// Product-checkout coupons. Platform-wide only: products have no vendor-owned
// catalog to scope a coupon to. No convenience fee and no salon-sale best-of
// here, unlike the service cart's coupon flow.
// ------------------------------------------

export type ProductCouponValidationResult = Schema<'ProductCouponValidationResult'>;
export type AvailableProductCoupon = Schema<'AvailableCouponResponse'>;

/** The "available offers" list on the product checkout. Requires sign-in. */
export function useAvailableProductCoupons(enabled = true) {
  return useQuery({
    queryKey: ['availableProductCoupons'],
    enabled,
    queryFn: async () =>
      await apiGet<ApiResponse<'/api/v1/product-orders/available-coupons', 'get'>>(
        '/api/v1/product-orders/available-coupons',
      ),
  });
}

/**
 * Preview a coupon against the would-be order. Does not redeem it. A rejected
 * code is NOT a thrown error: the backend answers 200 `{ valid: false, reason }`.
 */
export function useValidateProductCoupon() {
  return useMutation({
    mutationFn: async (body: ApiRequestBody<'/api/v1/product-orders/validate-coupon', 'post'>) =>
      await apiPost<ProductCouponValidationResult>('/api/v1/product-orders/validate-coupon', body),
  });
}

// ==========================================
// PRODUCT FAVORITES (mapped from backend customers.py /favorites/products)
// Powers the "Saved" tab's products segment. All routes require a bearer
// token, so the query is gated by `enabled` on screens reachable while logged
// out (Saved tab, product detail for guests).
// ==========================================

/** Backend returns full product rows under `favorites`, mirroring salon favorites. */
export type ProductFavoritesResponse = WithFields<Schema<'FavoritesResponse'>, { favorites: Product[] }>;

export const PRODUCT_FAVORITES_KEY = ['productFavorites'];

/** The customer's saved products (active products only). */
export function useFavoriteProducts(enabled = true) {
  return useQuery({
    queryKey: PRODUCT_FAVORITES_KEY,
    enabled,
    queryFn: async () =>
      await apiGet<ProductFavoritesResponse>('/api/v1/customers/favorites/products'),
  });
}

/** Add a product to the saved list. */
export function useAddFavoriteProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (productId: string) =>
      await apiPost<Schema<'FavoriteOperationResponse'>>('/api/v1/customers/favorites/products', {
        product_id: productId,
      } satisfies Schema<'ProductFavoriteCreate'>),
    onSuccess: () => qc.invalidateQueries({ queryKey: PRODUCT_FAVORITES_KEY }),
  });
}

/** Remove a product from the saved list. */
export function useRemoveFavoriteProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (productId: string) =>
      await apiDelete(`/api/v1/customers/favorites/products/${productId}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: PRODUCT_FAVORITES_KEY }),
  });
}
