export type BannerTarget =
  | { type: 'url'; url: string }
  | { type: 'offers' }
  | { type: 'salon'; id: string }
  | { type: 'product'; id?: string; slug?: string }
  | { type: 'catalog'; category?: string; search?: string; brand?: string }
  | { type: 'discover'; query?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Parse a banner `link_url` into a navigation target: http(s) links open in
 * the browser, anything else is an in-app destination.
 *
 * Admins enter these free-form in the banner form, so we accept a few tolerant
 * shapes (case-insensitive), with either `:` or `/` separators and an optional
 * `scheme://` or `host/` prefix:
 *   offers                        → Offers screen
 *   salon:<id>   | salons/<id>    → Salon details
 *   product:<id> | products/<id or slug> → Product details
 *   /products?category=…&brand=…&q=… → Product catalog, as the web shop links
 *   catalog/<category>            → Product catalog for a category
 *   search/<term> | discover[/<term>] → Discover (optionally pre-filled)
 * Returns null for anything unrecognised (the tap is then a no-op).
 */
export function parseBannerLink(raw: string): BannerTarget | null {
  if (/^https?:\/\//i.test(raw)) return { type: 'url', url: raw };
  // Drop a leading scheme (lubist://) and any host so "lubist.app/offers" and
  // "/offers" and "offers" all normalise to the same path.
  let path = raw.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
  if (path.includes('/') && !path.startsWith('/')) {
    // Strip a bare host prefix like "lubist.app/offers" but keep "salon/123".
    const [head, ...rest] = path.split('/');
    if (head.includes('.')) path = rest.join('/');
  }
  const query = new URLSearchParams(path.split('#')[0].split('?')[1] ?? '');
  path = path.replace(/^\/+/, '').replace(/[?#].*$/, '').trim();
  if (!path) return null;

  const [rawKey, ...rawParts] = path.split(/[:/]/).filter(Boolean);
  const key = rawKey.toLowerCase();
  const arg = decode(rawParts.join('/').trim());

  switch (key) {
    case 'offers':
    case 'offer':
    case 'coupons':
      return { type: 'offers' };
    case 'salon':
    case 'salons':
      return arg ? { type: 'salon', id: arg } : null;
    case 'product':
    case 'products':
      if (arg) return UUID.test(arg) ? { type: 'product', id: arg } : { type: 'product', slug: arg };
      return {
        type: 'catalog',
        category: query.get('category') ?? undefined,
        search: query.get('q') ?? query.get('search') ?? undefined,
        brand: query.get('brand') ?? undefined,
      };
    case 'catalog':
    case 'shop':
      return arg ? { type: 'catalog', category: arg } : null;
    case 'search':
    case 'discover':
    case 'salons-list':
      return { type: 'discover', query: arg || undefined };
    default:
      return null;
  }
}

// Admins paste links copied from the browser ("catalog/Hair%20Care").
function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
