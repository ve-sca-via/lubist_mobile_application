import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { resolveImageUrl } from '@/services/api/imageUrl';
import {
  formatPrice,
  useAvailableProductCoupons,
  type useProductCouponPreview,
} from '@/services/api/hooks/useProductsAPI';
import { shopColors as c } from '@/theme/palette';

import { Sheet } from './ShopSheets';

/** Blocks shared by the cart, checkout, confirmation and order screens. */

export function ScreenHeader({ title, onBack }: { title: string; onBack?: () => void }) {
  return (
    <View style={styles.header}>
      {onBack ? (
        <Pressable accessibilityLabel="Go back" hitSlop={10} onPress={onBack}>
          <Ionicons color={c.ink} name="arrow-back" size={24} />
        </Pressable>
      ) : null}
      <Text numberOfLines={1} style={styles.headerTitle}>
        {title}
      </Text>
    </View>
  );
}

const STEPS = ['Cart', 'Address & payment', 'Confirmed'];

/** Where the buyer is between the cart and the confirmation. */
export function CheckoutSteps({ current }: { current: 0 | 1 | 2 }) {
  return (
    <View accessibilityLabel={`Step ${current + 1} of 3: ${STEPS[current]}`} accessible style={styles.steps}>
      {STEPS.map((step, index) => {
        const done = index < current || current === 2;
        return (
          <View key={step} style={styles.step}>
            {index > 0 ? <View style={styles.stepLine} /> : null}
            <View style={[styles.stepDot, index === current && styles.stepDotCurrent, done && styles.stepDotDone]}>
              {done ? (
                <Ionicons color="#FFFFFF" name="checkmark" size={12} />
              ) : (
                <Text style={[styles.stepNumber, index === current && styles.stepNumberCurrent]}>{index + 1}</Text>
              )}
            </View>
            <Text style={[styles.stepText, index <= current && styles.stepTextReached]}>{step}</Text>
          </View>
        );
      })}
    </View>
  );
}

export function Card({ title, action, children }: { title?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <View style={styles.card}>
      {title ? (
        <View style={styles.cardHead}>
          <Text style={styles.cardTitle}>{title}</Text>
          {action}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function ProductThumb({
  uri: source,
  name,
  size,
  faded,
}: {
  uri?: string | null;
  name: string;
  size: number;
  faded?: boolean;
}) {
  const uri = resolveImageUrl(source ?? null);
  return (
    <View style={[styles.thumb, { height: size, width: size }, faded && styles.faded]}>
      {uri ? (
        <Image resizeMode="contain" source={{ uri }} style={styles.thumbImage} />
      ) : (
        <Text style={styles.thumbInitial}>{name.charAt(0)}</Text>
      )}
    </View>
  );
}

/** One product of an order: the checkout's "Your order" and the order pages. */
export function ProductLine({
  uri,
  name,
  quantity,
  total,
  onPress,
}: {
  uri?: string | null;
  name: string;
  quantity: number;
  total: number;
  onPress?: () => void;
}) {
  return (
    <Pressable disabled={!onPress} onPress={onPress} style={styles.line}>
      <ProductThumb name={name} size={60} uri={uri} />
      <View style={styles.flex}>
        <Text numberOfLines={2} style={styles.lineName}>
          {name}
        </Text>
        <Text style={styles.lineQty}>Qty {quantity}</Text>
      </View>
      <Text style={styles.lineTotal}>{formatPrice(total)}</Text>
    </Pressable>
  );
}

export function PriceDetails({
  mrp,
  subtotal,
  couponCode,
  couponDiscount,
  total,
  totalLabel = 'To pay',
}: {
  /** Omitted for placed orders: they store what was charged, not the MRP. */
  mrp?: number;
  subtotal: number;
  couponCode?: string | null;
  couponDiscount: number;
  total: number;
  totalLabel?: string;
}) {
  const productDiscount = mrp == null ? 0 : mrp - subtotal;
  const saved = productDiscount + couponDiscount;
  const row = (label: string, value: string, saving = false) => (
    <View style={styles.priceRow}>
      <Text style={styles.priceLabel}>{label}</Text>
      <Text style={[styles.priceValue, saving && styles.priceSaving]}>{value}</Text>
    </View>
  );

  return (
    <Card title="Price details">
      <View style={styles.priceRows}>
        {productDiscount > 0 ? (
          <>
            {row('Total MRP', formatPrice(subtotal + productDiscount))}
            {row('Discount on MRP', `−${formatPrice(productDiscount)}`, true)}
          </>
        ) : (
          row('Subtotal', formatPrice(subtotal))
        )}
        {couponDiscount > 0
          ? row(couponCode ? `Coupon (${couponCode})` : 'Coupon', `−${formatPrice(couponDiscount)}`, true)
          : null}
        {row('Delivery', 'Free', true)}
        <View style={[styles.priceRow, styles.totalRow]}>
          <Text style={styles.total}>{totalLabel}</Text>
          <Text style={styles.total}>{formatPrice(total)}</Text>
        </View>
      </View>
      {saved > 0 ? (
        <View style={styles.savedPill}>
          <Text style={styles.savedPillText}>You save {formatPrice(saved)} on this order</Text>
        </View>
      ) : null}
    </Card>
  );
}

/** The amount and the main button, always within thumb reach. */
export function PayBar({ total, saved, children }: { total: number; saved: number; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.payBar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      <View>
        <Text style={styles.payTotal}>{formatPrice(total)}</Text>
        {saved > 0 ? <Text style={styles.paySaved}>{formatPrice(saved)} saved</Text> : null}
      </View>
      <View style={styles.flex}>{children}</View>
    </View>
  );
}

export function ShopButton({
  label,
  icon,
  secondary,
  busy,
  disabled,
  onPress,
}: {
  label: string;
  icon?: 'lock-closed';
  secondary?: boolean;
  busy?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const off = busy || disabled;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy, disabled: off }}
      disabled={off}
      onPress={onPress}
      style={[styles.button, secondary && styles.buttonSecondary, off && styles.faded]}
    >
      {busy ? (
        <ActivityIndicator color="#FFFFFF" />
      ) : (
        <>
          {icon ? <Ionicons color="#FFFFFF" name={icon} size={16} /> : null}
          <Text style={[styles.buttonText, secondary && styles.buttonTextSecondary]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

/** Full-screen message with one way forward: empty, failed or signed out. */
export function ShopState({
  icon,
  title,
  text,
  action,
  onAction,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  text?: string;
  action: string;
  onAction: () => void;
}) {
  return (
    <View style={styles.state}>
      <View style={styles.stateIcon}>
        <Ionicons color={c.accent} name={icon} size={28} />
      </View>
      <Text style={styles.stateTitle}>{title}</Text>
      {text ? <Text style={styles.stateText}>{text}</Text> : null}
      <View style={styles.stateAction}>
        <ShopButton label={action} onPress={onAction} />
      </View>
    </View>
  );
}

/** Apply, see or remove the coupon. The parent owns the code; the backend prices it. */
export function CouponSection({
  code,
  preview,
  subtotal,
  onChange,
}: {
  code: string | null;
  preview: ReturnType<typeof useProductCouponPreview>;
  subtotal: number;
  onChange: (code: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const available = useAvailableProductCoupons();
  const count = available.data?.length ?? 0;
  const typed = input.trim().toUpperCase();

  if (code && preview.data?.valid) {
    return (
      <View style={[styles.coupon, styles.couponApplied]}>
        <Ionicons color={c.save} name="pricetag" size={22} />
        <View style={styles.flex}>
          <Text style={styles.couponTitle}>{code} applied</Text>
          <Text style={styles.couponNote}>
            {formatPrice(preview.data.breakdown?.discount_amount ?? 0)} off this order
          </Text>
        </View>
        <Pressable hitSlop={12} onPress={() => onChange(null)}>
          <Text style={styles.couponRemove}>Remove</Text>
        </Pressable>
      </View>
    );
  }

  const checking = !!code && preview.isFetching;
  const problem =
    !code || checking
      ? null
      : preview.isError
        ? preview.error.message || "We couldn't check this coupon. Please try again."
        : preview.data?.reason;

  const apply = (next: string) => {
    if (!next) return;
    // The same code again changes nothing in the query key, so ask again.
    if (next === code) void preview.refetch();
    else onChange(next);
    setInput('');
    setOpen(false);
  };

  return (
    <View>
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={styles.coupon}>
        <Ionicons color={c.accent} name="pricetag-outline" size={22} />
        <View style={styles.flex}>
          <Text style={styles.couponTitle}>{checking ? `Checking ${code}…` : 'Apply coupon'}</Text>
          {count > 0 && !checking ? (
            <Text style={styles.couponNote}>
              {count} {count === 1 ? 'offer' : 'offers'} available
            </Text>
          ) : null}
        </View>
        <Ionicons color={c.muted} name="chevron-forward" size={20} />
      </Pressable>

      {problem ? (
        <View accessibilityRole="alert" style={styles.couponProblem}>
          <Ionicons color={c.urgent} name="alert-circle-outline" size={16} />
          <Text style={styles.couponProblemText}>
            {code}: {problem}
          </Text>
          <Pressable accessibilityLabel={`Clear ${code}`} hitSlop={12} onPress={() => onChange(null)}>
            <Ionicons color={c.urgent} name="close" size={18} />
          </Pressable>
        </View>
      ) : null}

      <Sheet onClose={() => setOpen(false)} title="Coupons" visible={open}>
        <View style={styles.couponInputRow}>
          <TextInput
            accessibilityLabel="Coupon code"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={40}
            onChangeText={setInput}
            onSubmitEditing={() => apply(typed)}
            placeholder="Enter coupon code"
            placeholderTextColor="#9CA3AF"
            returnKeyType="done"
            style={styles.couponInput}
            value={input}
          />
          <Pressable disabled={!typed} hitSlop={8} onPress={() => apply(typed)}>
            <Text style={[styles.couponApply, !typed && styles.faded]}>Apply</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.couponList} keyboardShouldPersistTaps="handled">
          {available.data?.map((coupon) => {
            const shortfall = (coupon.min_order_amount ?? 0) - subtotal;
            const note = coupon.subtitle || coupon.title;
            return (
              <View key={coupon.id} style={styles.couponCard}>
                <View style={styles.flex}>
                  <Text style={styles.couponSummary}>{coupon.summary}</Text>
                  {note ? <Text style={styles.couponSubtitle}>{note}</Text> : null}
                  <View style={styles.couponCode}>
                    <Text style={styles.couponCodeText}>{coupon.code}</Text>
                  </View>
                </View>
                {shortfall > 0 ? (
                  <Text style={styles.couponShort}>Add {formatPrice(shortfall)} more to use</Text>
                ) : (
                  <Pressable
                    accessibilityLabel={`Apply ${coupon.code}`}
                    hitSlop={12}
                    onPress={() => apply(coupon.code)}
                  >
                    <Text style={styles.couponApply}>Apply</Text>
                  </Pressable>
                )}
              </View>
            );
          })}
        </ScrollView>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  faded: { opacity: 0.5 },
  header: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    gap: 16,
    minHeight: 52,
    paddingHorizontal: 16,
  },
  headerTitle: { color: c.ink, flex: 1, fontFamily: 'Inter_700Bold', fontSize: 18 },
  steps: { alignItems: 'center', flexDirection: 'row', justifyContent: 'center', paddingVertical: 4 },
  step: { alignItems: 'center', flexDirection: 'row' },
  stepLine: { backgroundColor: '#D1D5DB', height: 1, marginHorizontal: 7, width: 14 },
  stepDot: {
    alignItems: 'center',
    backgroundColor: '#E5E7EB',
    borderRadius: 10,
    height: 20,
    justifyContent: 'center',
    marginRight: 5,
    width: 20,
  },
  stepDotCurrent: { backgroundColor: c.ink },
  stepDotDone: { backgroundColor: c.save },
  stepNumber: { color: c.muted, fontFamily: 'Inter_700Bold', fontSize: 11 },
  stepNumberCurrent: { color: '#FFFFFF' },
  stepText: { color: c.muted, fontFamily: 'Inter_500Medium', fontSize: 12 },
  stepTextReached: { color: c.ink },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16 },
  cardHead: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  cardTitle: { color: c.ink, fontFamily: 'Inter_700Bold', fontSize: 16 },
  thumb: {
    alignItems: 'center',
    backgroundColor: c.tile,
    borderRadius: 12,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImage: { height: '84%', width: '84%' },
  thumbInitial: { color: '#D1D5DB', fontFamily: 'Montserrat_600SemiBold', fontSize: 24 },
  line: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  lineName: { color: c.ink, fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 19 },
  lineQty: { color: c.muted, fontFamily: 'Inter_400Regular', fontSize: 12, marginTop: 2 },
  lineTotal: { color: c.ink, fontFamily: 'Inter_700Bold', fontSize: 14 },
  priceRows: { gap: 10 },
  priceRow: { flexDirection: 'row', gap: 12, justifyContent: 'space-between' },
  priceLabel: { color: c.muted, flexShrink: 1, fontFamily: 'Inter_400Regular', fontSize: 14 },
  priceValue: { color: c.ink, fontFamily: 'Inter_400Regular', fontSize: 14 },
  priceSaving: { color: c.save, fontFamily: 'Inter_500Medium' },
  totalRow: { borderTopColor: c.line, borderTopWidth: 1, paddingTop: 12 },
  total: { color: c.ink, fontFamily: 'Inter_700Bold', fontSize: 16 },
  savedPill: { backgroundColor: c.saveBg, borderRadius: 8, marginTop: 12, padding: 8 },
  savedPillText: { color: c.save, fontFamily: 'Inter_600SemiBold', fontSize: 13, textAlign: 'center' },
  payBar: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderTopColor: '#EFEFEF',
    borderTopWidth: 1,
    flexDirection: 'row',
    gap: 16,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  payTotal: { color: c.ink, fontFamily: 'Inter_700Bold', fontSize: 18 },
  paySaved: { color: c.save, fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  button: {
    alignItems: 'center',
    backgroundColor: c.accent,
    borderRadius: 12,
    flexDirection: 'row',
    gap: 8,
    height: 50,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  buttonSecondary: { backgroundColor: c.chip },
  buttonText: { color: '#FFFFFF', fontFamily: 'Inter_700Bold', fontSize: 15 },
  buttonTextSecondary: { color: c.ink },
  state: { alignItems: 'center', gap: 8, paddingHorizontal: 32, paddingTop: 96 },
  stateIcon: {
    alignItems: 'center',
    backgroundColor: c.accentTint,
    borderRadius: 32,
    height: 64,
    justifyContent: 'center',
    marginBottom: 8,
    width: 64,
  },
  stateTitle: { color: c.ink, fontFamily: 'Inter_700Bold', fontSize: 18, textAlign: 'center' },
  stateText: { color: c.muted, fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  stateAction: { alignSelf: 'stretch', marginTop: 12 },
  coupon: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    flexDirection: 'row',
    gap: 12,
    padding: 16,
  },
  couponApplied: { backgroundColor: c.saveBg },
  couponTitle: { color: c.ink, fontFamily: 'Inter_700Bold', fontSize: 14 },
  couponNote: { color: c.save, fontFamily: 'Inter_400Regular', fontSize: 13, marginTop: 1 },
  couponRemove: { color: c.muted, fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  couponProblem: { alignItems: 'center', flexDirection: 'row', gap: 6, paddingHorizontal: 4, paddingTop: 8 },
  couponProblemText: { color: c.urgent, flex: 1, fontFamily: 'Inter_400Regular', fontSize: 13 },
  couponInputRow: {
    alignItems: 'center',
    borderColor: '#D1D5DB',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    height: 48,
    paddingHorizontal: 14,
  },
  couponInput: { color: c.ink, flex: 1, fontFamily: 'Inter_400Regular', fontSize: 15, height: 46 },
  couponApply: { color: c.accent, fontFamily: 'Inter_700Bold', fontSize: 14 },
  couponList: { gap: 10, paddingBottom: 12, paddingTop: 14 },
  couponCard: {
    alignItems: 'center',
    backgroundColor: c.cream,
    borderRadius: 16,
    flexDirection: 'row',
    gap: 12,
    padding: 14,
  },
  couponSummary: { color: c.ink, fontFamily: 'Inter_700Bold', fontSize: 15 },
  couponSubtitle: { color: c.muted, fontFamily: 'Inter_400Regular', fontSize: 12, marginTop: 1 },
  couponCode: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderRadius: 6,
    marginTop: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  couponCodeText: { color: c.ink, fontFamily: 'Inter_700Bold', fontSize: 12, letterSpacing: 0.6 },
  couponShort: { color: c.muted, fontFamily: 'Inter_500Medium', fontSize: 12, textAlign: 'right', width: 96 },
});
