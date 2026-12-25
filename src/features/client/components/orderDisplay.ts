import type { ProductOrder } from '@/services/api/hooks/useProductsAPI';

type StatusFields = Pick<ProductOrder, 'status' | 'payment_status'>;

const GREEN = { bg: '#DCFCE7', fg: '#166534' };
const NEUTRAL = { bg: '#F2F2F2', fg: '#6B6B6B' };

/** The buyer's word for each state, with its badge colours (same as the web). */
const STATUS: Record<ProductOrder['status'], { label: string; bg: string; fg: string }> = {
  pending: { label: 'Payment pending', bg: '#FEF3C7', fg: '#92400E' },
  paid: { label: 'Confirmed', ...GREEN },
  shipped: { label: 'Shipped', bg: '#DBEAFE', fg: '#1E40AF' },
  delivered: { label: 'Delivered', ...GREEN },
  cancelled: { label: 'Cancelled', bg: '#FEE2E2', fg: '#991B1B' },
};

export function orderStatus(order: StatusFields) {
  if (order.status === 'cancelled' && order.payment_status === 'refunded') {
    return { label: 'Refunded', ...NEUTRAL };
  }
  return STATUS[order.status];
}

/** Extra line for the states a tracker can't explain, or null. */
export function orderStatusNote(order: StatusFields): string | null {
  if (order.status === 'pending') {
    return "We haven't received a payment for this order. If money left your account, this page updates by itself once the bank confirms it.";
  }
  if (order.status !== 'cancelled') return null;
  if (order.payment_status === 'refunded') {
    return 'This order was cancelled and refunded to your original payment method.';
  }
  if (order.payment_status === 'completed') {
    return 'This order was cancelled. Your payment will be refunded to the original payment method.';
  }
  return 'This order was cancelled. You were not charged.';
}

/** Confirmed → Shipped → Delivered. Empty for orders that aren't on that path. */
export function trackerSteps(order: ProductOrder) {
  if (order.status === 'pending' || order.status === 'cancelled') return [];
  const delivered = order.status === 'delivered';
  return [
    { label: 'Order confirmed', at: order.created_at, done: true },
    { label: 'Shipped', at: order.shipped_at, done: delivered || order.status === 'shipped' },
    { label: 'Delivered', at: order.delivered_at, done: delivered },
  ];
}

/** "4 Mar 2026" from an ISO timestamp, in the device's local time zone. */
export function formatOrderDate(iso?: string | null) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
