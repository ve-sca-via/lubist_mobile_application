import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  formatPrice,
  useProductCount,
  useProductFacets,
  type ProductFilters,
  type ProductSort,
} from '@/services/api/hooks/useProductsAPI';
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue';
import { useKeyboardShown } from '@/shared/hooks/useKeyboardShown';
import { useReduceMotion } from '@/shared/hooks/useReduceMotion';
import { shopColors as c } from '@/theme/palette';

export const SORTS: Record<ProductSort, string> = {
  relevance: 'Relevance',
  newest: 'Newest',
  price_asc: 'Price: low to high',
  price_desc: 'Price: high to low',
  discount: 'Biggest discount',
};

/** Narrowing beyond the category: what the Filter button counts and "Clear" resets. */
export function appliedCount(f: ProductFilters): number {
  return (
    (f.brands?.length ?? 0) +
    (f.minPrice != null || f.maxPrice != null ? 1 : 0) +
    (f.inStock ? 1 : 0) +
    (f.featured ? 1 : 0)
  );
}

export function Sheet({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const keyboardShown = useKeyboardShown();
  const rise = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;
    rise.setValue(reduceMotion ? 1 : 0);
    Animated.timing(rise, { toValue: 1, duration: 250, useNativeDriver: true }).start();
  }, [visible, reduceMotion, rise]);

  const translateY = rise.interpolate({ inputRange: [0, 1], outputRange: [60, 0] });

  return (
    <Modal animationType="fade" onRequestClose={onClose} statusBarTranslucent transparent visible={visible}>
      {/* Lifts the sheet over the keyboard, which would hide the price boxes. */}
      <KeyboardAvoidingView behavior="padding" enabled={keyboardShown} style={styles.root}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={styles.backdrop} />
        <Animated.View
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12), transform: [{ translateY }] }]}
        >
          <View style={styles.handle} />
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <Pressable accessibilityLabel="Close" hitSlop={10} onPress={onClose}>
              <Ionicons color={c.ink} name="close" size={22} />
            </Pressable>
          </View>
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function SortSheet({
  visible,
  value,
  onClose,
  onChange,
}: {
  visible: boolean;
  value: ProductSort;
  onClose: () => void;
  onChange: (sort: ProductSort) => void;
}) {
  return (
    <Sheet onClose={onClose} title="Sort by" visible={visible}>
      {(Object.keys(SORTS) as ProductSort[]).map((sort) => (
        <Pressable
          accessibilityRole="radio"
          accessibilityState={{ checked: sort === value }}
          key={sort}
          onPress={() => {
            onChange(sort);
            onClose();
          }}
          style={styles.option}
        >
          <Text style={[styles.optionText, sort === value && styles.optionActive]}>{SORTS[sort]}</Text>
          <Ionicons
            color={sort === value ? c.ink : '#C4C4C4'}
            name={sort === value ? 'radio-button-on' : 'radio-button-off'}
            size={20}
          />
        </Pressable>
      ))}
    </Sheet>
  );
}

interface Draft {
  brands: string[];
  min: string;
  max: string;
  inStock: boolean;
  featured: boolean;
}

const draftOf = (f: ProductFilters): Draft => ({
  brands: f.brands ?? [],
  min: f.minPrice?.toString() ?? '',
  max: f.maxPrice?.toString() ?? '',
  inStock: !!f.inStock,
  featured: !!f.featured,
});

function applyDraft(filters: ProductFilters, draft: Draft): ProductFilters {
  const amount = (text: string) => (text === '' ? undefined : Number(text));
  let minPrice = amount(draft.min);
  let maxPrice = amount(draft.max);
  if (minPrice != null && maxPrice != null && minPrice > maxPrice) [minPrice, maxPrice] = [maxPrice, minPrice];
  return { ...filters, brands: draft.brands, minPrice, maxPrice, inStock: draft.inStock, featured: draft.featured };
}

/** Collects changes, showing how many products they leave, and applies them on "Show N". */
export function FilterSheet({
  visible,
  filters,
  onClose,
  onApply,
}: {
  visible: boolean;
  filters: ProductFilters;
  onClose: () => void;
  onApply: (filters: ProductFilters) => void;
}) {
  const [draft, setDraft] = useState(() => draftOf(filters));
  useEffect(() => {
    if (visible) setDraft(draftOf(filters));
    // Re-read the applied filters each time the sheet opens, not while it's open.
  }, [visible]);

  const next = useMemo(() => applyDraft(filters, draft), [filters, draft]);
  const counted = useDebouncedValue(next);
  const { data: facets } = useProductFacets(filters, visible);
  const { data: total } = useProductCount(counted, visible);

  const toggleBrand = (name: string) =>
    setDraft((d) => ({
      ...d,
      brands: d.brands.includes(name) ? d.brands.filter((b) => b !== name) : [...d.brands, name],
    }));

  const brands = facets?.brands ?? [];
  const range =
    facets?.price_min != null && facets.price_max != null
      ? `${formatPrice(Math.floor(facets.price_min))} – ${formatPrice(Math.ceil(facets.price_max))}`
      : null;

  return (
    <Sheet
      onClose={onClose}
      title="Filter"
      visible={visible}
    >
      <ScrollView contentContainerStyle={styles.filterBody} keyboardShouldPersistTaps="handled">
        {brands.length > 1 ? (
          <View>
            <Text style={styles.groupTitle}>Brand</Text>
            {brands.map((brand) => {
              const checked = draft.brands.includes(brand.name);
              return (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked }}
                  key={brand.name}
                  onPress={() => toggleBrand(brand.name)}
                  style={styles.brandRow}
                >
                  <Ionicons color={checked ? c.ink : '#C4C4C4'} name={checked ? 'checkbox' : 'square-outline'} size={20} />
                  <Text style={styles.brandName}>{brand.name}</Text>
                  <Text style={styles.brandCount}>{brand.count}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <View>
          <Text style={styles.groupTitle}>Price</Text>
          <View style={styles.priceInputs}>
            {(['min', 'max'] as const).map((key) => (
              <TextInput
                accessibilityLabel={key === 'min' ? 'Minimum price' : 'Maximum price'}
                key={key}
                keyboardType="number-pad"
                onChangeText={(text) => setDraft((d) => ({ ...d, [key]: text.replace(/\D/g, '') }))}
                placeholder={key === 'min' ? 'Min ₹' : 'Max ₹'}
                placeholderTextColor="#9CA3AF"
                style={styles.priceInput}
                value={draft[key]}
              />
            ))}
          </View>
          {range ? <Text style={styles.hint}>Prices here run {range}</Text> : null}
        </View>

        <View style={styles.toggles}>
          {([
            ['inStock', 'In stock only'],
            ['featured', 'Featured'],
          ] as const).map(([key, label]) => (
            <View key={key} style={styles.toggleRow}>
              <Text style={styles.toggleLabel}>{label}</Text>
              <Switch
                accessibilityLabel={label}
                onValueChange={(value) => setDraft((d) => ({ ...d, [key]: value }))}
                thumbColor="#FFFFFF"
                trackColor={{ false: '#D4D4D4', true: c.ink }}
                value={draft[key]}
              />
            </View>
          ))}
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <Pressable
          onPress={() => setDraft({ brands: [], min: '', max: '', inStock: false, featured: false })}
          style={[styles.footerButton, styles.clear]}
        >
          <Text style={styles.clearText}>Clear</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            onApply(next);
            onClose();
          }}
          style={[styles.footerButton, styles.show]}
        >
          <Text style={styles.showText}>
            {total == null ? 'Show products' : `Show ${total} ${total === 1 ? 'product' : 'products'}`}
          </Text>
        </Pressable>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '85%',
    paddingHorizontal: 20,
  },
  handle: {
    alignSelf: 'center',
    backgroundColor: '#E5E5E5',
    borderRadius: 2,
    height: 4,
    marginTop: 8,
    width: 40,
  },
  sheetHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  sheetTitle: { color: c.ink, fontFamily: 'Inter_700Bold', fontSize: 17 },
  option: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 48,
  },
  optionText: { color: c.ink, fontFamily: 'Inter_400Regular', fontSize: 15 },
  optionActive: { fontFamily: 'Inter_700Bold' },
  filterBody: { gap: 24, paddingBottom: 16 },
  groupTitle: { color: c.ink, fontFamily: 'Inter_700Bold', fontSize: 14, marginBottom: 8 },
  brandRow: { alignItems: 'center', flexDirection: 'row', gap: 12, minHeight: 40 },
  brandName: { color: c.ink, flex: 1, fontFamily: 'Inter_400Regular', fontSize: 14 },
  brandCount: { color: c.muted, fontFamily: 'Inter_400Regular', fontSize: 12, fontVariant: ['tabular-nums'] },
  priceInputs: { flexDirection: 'row', gap: 8 },
  priceInput: {
    borderColor: c.line,
    borderRadius: 8,
    borderWidth: 1,
    color: c.ink,
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    height: 42,
    paddingHorizontal: 12,
  },
  hint: { color: c.muted, fontFamily: 'Inter_400Regular', fontSize: 12, marginTop: 6 },
  toggles: { gap: 8 },
  toggleRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', minHeight: 40 },
  toggleLabel: { color: c.ink, fontFamily: 'Inter_400Regular', fontSize: 14 },
  footer: {
    borderTopColor: '#F0F0F0',
    borderTopWidth: 1,
    flexDirection: 'row',
    gap: 12,
    paddingTop: 12,
  },
  footerButton: { alignItems: 'center', borderRadius: 12, height: 46, justifyContent: 'center' },
  clear: { backgroundColor: c.chip, flex: 1 },
  clearText: { color: c.ink, fontFamily: 'Inter_700Bold', fontSize: 14 },
  show: { backgroundColor: c.ink, flex: 2 },
  showText: { color: '#FFFFFF', fontFamily: 'Inter_700Bold', fontSize: 14 },
});
