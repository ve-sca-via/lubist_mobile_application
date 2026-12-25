// Mirrors the color scheme the customer-facing app screens define inline
// (see e.g. EmailLoginScreen, ClientHomeScreen) - this file is the one place
// the shared nav themes and placeholder screens pull colors from, so it has
// to stay in sync with that inline scheme rather than drift on its own.
export const palette = {
  background: '#FFFAF5',
  surface: '#FFFFFF',
  primary: '#F89E07',
  text: '#221A11',
  muted: '#78716C',
  border: '#E7D7C9',
};

/**
 * The shop's colours, the same values as the web shop's `--color-shop-*`.
 * `urgent` (orange-700) is for countdowns and flash deals: it passes AA on
 * white and on `cream`.
 */
export const shopColors = {
  page: '#FFFFFF',
  ink: '#1A1A1A',
  muted: '#6B6B6B',
  tile: '#F6F4F1',
  chip: '#F2F2F2',
  cream: '#FFF7EC',
  tear: '#FED7AA',
  accent: '#F89E07',
  accentTint: '#FEF3E2',
  save: '#0F7A3D',
  saveBg: '#E8F6EE',
  urgent: '#C2410C',
  b2b: '#2563EB',
  line: '#E6E6E6',
};
