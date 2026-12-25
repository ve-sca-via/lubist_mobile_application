import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import type { PincodeLookup } from '@/services/api/hooks/useLocationAPI';
import { shopColors as c } from '@/theme/palette';

import type { AddressErrors, AddressForm } from './address';
import { Card } from './CheckoutBlocks';
import { AddressText } from './OrderBlocks';

/** Pick a recent address or type a new one. `selected` is its index, or "new". */
export function AddressStep({
  saved,
  selected,
  onSelect,
  form,
  errors,
  onChange,
  pincode,
}: {
  saved: AddressForm[];
  selected: number | 'new';
  onSelect: (selected: number | 'new') => void;
  form: AddressForm;
  errors: AddressErrors;
  onChange: (changes: Partial<AddressForm>) => void;
  pincode: PincodeLookup | undefined;
}) {
  const option = (value: number | 'new', label: ReactNode) => (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected === value }}
      key={value}
      onPress={() => onSelect(value)}
      style={[styles.option, selected === value && styles.optionSelected]}
    >
      <Ionicons
        color={selected === value ? c.accent : '#9CA3AF'}
        name={selected === value ? 'radio-button-on' : 'radio-button-off'}
        size={20}
      />
      {label}
    </Pressable>
  );

  return (
    <Card title="Delivery address">
      {saved.length > 0 ? (
        <View accessibilityRole="radiogroup" style={[styles.options, selected === 'new' && styles.optionsOpen]}>
          {saved.map((address, index) => option(index, <AddressText address={address} />))}
          {option('new', <Text style={styles.newAddress}>Deliver to a new address</Text>)}
        </View>
      ) : null}
      {selected === 'new' ? (
        <AddressFields errors={errors} form={form} onChange={onChange} pincode={pincode} />
      ) : null}
    </Card>
  );
}

function AddressFields({
  form,
  errors,
  onChange,
  pincode,
}: {
  form: AddressForm;
  errors: AddressErrors;
  onChange: (changes: Partial<AddressForm>) => void;
  pincode: PincodeLookup | undefined;
}) {
  // Once per pincode the buyer types, so they can still correct the city after.
  const awaitingFill = useRef(false);
  useEffect(() => {
    if (!awaitingFill.current || !pincode?.valid) return;
    awaitingFill.current = false;
    onChange({
      ...(pincode.city ? { city: pincode.city } : {}),
      ...(pincode.state ? { state: pincode.state } : {}),
    });
  }, [pincode, onChange]);

  const field = (key: keyof AddressForm, label: string, props: TextInputProps, hint?: string) => {
    const error = errors[key];
    return (
      <View style={[styles.field, (key === 'postal_code' || key === 'city') && styles.half]}>
        <Text style={styles.label}>{label}</Text>
        <TextInput
          accessibilityLabel={label}
          onChangeText={(value) => onChange({ [key]: value })}
          style={[styles.input, !!error && styles.inputError]}
          value={form[key]}
          {...props}
        />
        {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
    );
  };

  return (
    <View style={styles.fields}>
      {field('full_name', 'Full name', { autoCapitalize: 'words', autoComplete: 'name' })}
      {field(
        'phone',
        'Mobile number',
        { autoComplete: 'tel', keyboardType: 'phone-pad', onChangeText: (value) => onChange({ phone: value.replace(/\D/g, '') }) },
        'The courier calls this number',
      )}
      <View style={styles.pair}>
        {field(
          'postal_code',
          'Pincode',
          {
            autoComplete: 'postal-code',
            keyboardType: 'number-pad',
            maxLength: 6,
            onChangeText: (value) => {
              awaitingFill.current = true;
              onChange({ postal_code: value.replace(/\D/g, '') });
            },
          },
          pincode?.valid === false ? "This pincode doesn't exist" : undefined,
        )}
        {field('city', 'City', { autoCapitalize: 'words' })}
      </View>
      {field('state', 'State', { autoCapitalize: 'words' })}
      {field('street', 'House number, street and area', { autoComplete: 'street-address', multiline: true })}
    </View>
  );
}

const styles = StyleSheet.create({
  options: { gap: 10 },
  optionsOpen: { marginBottom: 20 },
  option: {
    alignItems: 'flex-start',
    backgroundColor: c.tile,
    borderRadius: 12,
    flexDirection: 'row',
    gap: 12,
    padding: 14,
  },
  optionSelected: { backgroundColor: c.cream },
  newAddress: { color: c.ink, fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  fields: { gap: 14 },
  pair: { flexDirection: 'row', gap: 12 },
  field: { gap: 6 },
  half: { flex: 1 },
  label: { color: c.ink, fontFamily: 'Inter_500Medium', fontSize: 13 },
  input: {
    borderColor: '#D1D5DB',
    borderRadius: 12,
    borderWidth: 1,
    color: c.ink,
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  inputError: { borderColor: c.urgent },
  error: { color: c.urgent, fontFamily: 'Inter_500Medium', fontSize: 12 },
  hint: { color: c.muted, fontFamily: 'Inter_400Regular', fontSize: 12 },
});
