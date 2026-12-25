import type { MyProductOrder, ProductOrder } from '@/services/api/hooks/useProductsAPI';

export interface AddressForm {
  full_name: string;
  phone: string;
  postal_code: string;
  city: string;
  state: string;
  street: string;
}

export type AddressErrors = Partial<Record<keyof AddressForm, string>>;

const MAX_SAVED = 3;

/** Local digits: a full-length +91 is dropped, but not a number that starts with 91. */
export function mobileDigits(value: unknown): string {
  const digits = String(value ?? '').replace(/\D/g, '');
  return digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
}

/** The backend stores the address as free JSON and checks none of it, so this is the only check. */
export function addressErrors(address: AddressForm): AddressErrors {
  const errors: AddressErrors = {};
  if (!address.full_name) errors.full_name = "Enter the receiver's name";
  if (!/^[6-9]\d{9}$/.test(address.phone)) errors.phone = 'Enter a 10-digit mobile number starting with 6-9';
  if (!/^[1-9]\d{5}$/.test(address.postal_code)) errors.postal_code = 'Enter a 6-digit pincode';
  if (!address.city) errors.city = 'Enter the city';
  if (!address.state) errors.state = 'Enter the state';
  if (!address.street) errors.street = 'Enter the house number and street';
  return errors;
}

/** An order's address. Older app builds wrote `address_line` and `pincode`. */
export function readAddress(raw: ProductOrder['shipping_address']): AddressForm {
  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
  return {
    full_name: text(raw?.full_name),
    phone: mobileDigits(raw?.phone),
    postal_code: text(raw?.postal_code) || text(raw?.pincode),
    city: text(raw?.city),
    state: text(raw?.state),
    street: text(raw?.street) || text(raw?.address_line),
  };
}

/** The buyer's recent delivery addresses, newest first, from their own orders. */
export function recentAddresses(orders: MyProductOrder[], fallbackName: string): AddressForm[] {
  const seen = new Map<string, AddressForm>();
  for (const order of orders) {
    const address = readAddress(order.shipping_address);
    address.full_name ||= fallbackName;
    if (Object.keys(addressErrors(address)).length > 0) continue;
    const key = Object.values(address).join('|').toLowerCase();
    if (!seen.has(key)) seen.set(key, address);
  }
  return [...seen.values()].slice(0, MAX_SAVED);
}
