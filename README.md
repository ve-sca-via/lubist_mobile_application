---
title: Lubist customer app — README
area: mobile
type: guide
status: current
updated: 2026-11-29
read_when: Setting up or running the customer mobile app, finding your way around its code, or finding the mobile docs.
related:
  - lubist_mobile_application/docs/RELEASING.md
  - lubist_mobile_application/docs/API_CONTRACT.md
  - lubist_vendor_application/README.md
  - backend/docs/API_PARITY.md
tags: [mobile, guide, current, setup]
---

# Lubist — customer app

The customer app for Lubist on Google Play (`com.lubist.mobile`): find salons, book
services, apply coupons, pay, manage bookings, save salons and products.

- **Stack:** Expo SDK 54, React Native, TypeScript, React Navigation, TanStack Query
- **Backend:** the shared FastAPI backend (`g:\vescavia\Projects\backend`)
- **Vendors are not here.** Salon owners use the separate **Lubist Partner** app
  (`lubist_vendor_application`); regular buyers use the website. Both are refused at this
  app's login.

## Running it

```bash
npm install
npm start            # 'a' for Android, or scan the QR in Expo Go
npm run typecheck
```

`.env` points the app at a backend (`EXPO_PUBLIC_API_URL`); copy `.env.example`. Store and
preview builds get their backend URL from `eas.json`, baked in at build time.

## Code map

```
src/
  app/          providers, config (env)
  navigation/   RootNavigator → Auth / Client stacks (+ placeholder Admin, RM home screens)
  features/     auth/, client/ (all customer screens), careers/, admin/, rm/
  services/
    api/        client.ts, hooks/ (one TanStack hook file per resource),
                generated/schema.d.ts (from the backend contract — never edit), types.ts
    appGate/    force-update + wrong-app redirect gate
    location/   storage/
    notifications/  pushService.ts (permission, channels, token register),
                usePushNotifications.ts (tap handling), notificationActions.ts (tap → screen)
  shared/  store/  theme/  assets/
```

## Push notifications

Admin campaigns and booking/order updates arrive through Expo Push (FCM), and every one
is also in the in-app inbox (home bell → `NotificationsScreen`). Backend side and the
payload format: [NOTIFICATIONS_FEATURE_PLAN.md](../backend/docs/NOTIFICATIONS_FEATURE_PLAN.md).

- **Permission is never asked on launch.** The system dialog appears after the first
  booking (`promptAfterBooking`) or from the inbox banner / Profile → Notifications.
  Sign-in only registers the phone if permission was already granted.
- **Android channels:** `offers` (campaigns) and `bookings` (booking/order updates), so a
  customer can mute promotions in Android settings and keep booking updates.
- **Tap targets** (`data.action.type`): home, offers, salon, product, booking, order,
  search, url. An unknown type opens the inbox. Add a new type here *and* in the backend's
  `NotificationAction`.
- **Guests** get no push, no bell and no settings (no account to attach them to).
- Sign-out removes the phone's token before clearing the session (capped at 3 s).
- Push only works in a real build on a real phone — not Expo Go, not an emulator.

## Performance rules

Customers use budget Android phones; keep it light. Same rules as the Partner app:

- **Import per item:** `import Ionicons from '@expo/vector-icons/Ionicons'` and
  `@expo-google-fonts/<family>/<weight>`. The package roots bundle every icon set and
  every weight (assets were 27 MB, now 6.9 MB). Bundled images: size them for how
  they're shown (3x the dp size), JPEG unless they need transparency.
- **Long lists are FlatLists** with memoized rows and stable callbacks; never `.map()`
  a salon/product/booking list inside a ScrollView. Timers (carousels, coupon strips)
  live in the smallest component that needs them.
- **Query defaults** (`AppProviders.tsx`): 30 s `staleTime`, refetch on return to the
  foreground, one retry. The cache is cleared on sign-in / sign-out / session expiry.
  Screens that must stay fresh refetch on focus when stale (Bookings tab).
- **Cart changes** share a mutation key: the cart refetches once after the last
  overlapping add/remove, and a failed add removes only its own optimistic line.
- **Never fail silently:** a rolled-back optimistic update must say why (Alert with the
  server's message). A salon that isn't taking bookings is shown as such up front
  (`isSalonBookable` in `useSalonsAPI.ts`, same rule as the web).
- Calendar dates: `src/shared/utils/date.ts`, never `toISOString().slice(0, 10)` (UTC).

Measure with `npx expo export --platform android` (JS bundle + `assets/` size).

## API types

```bash
npm run api:types    # regenerate src/services/api/generated/schema.d.ts from backend/openapi/openapi.json
npm run api:check    # CI-style: fail if the generated file is stale
```

Details, client headers and force-update: [docs/API_CONTRACT.md](docs/API_CONTRACT.md).
Which endpoints this app calls vs the others: `backend/docs/API_PARITY.md`.

## Shipping

JS-only change → `npm run ota`. Native change → new Play Store build.
Everything else: [docs/RELEASING.md](docs/RELEASING.md).

<!-- BEGIN RELATED: generated by backend/scripts/build_docs_hub.py from the header's `related:` -->

---

**Related:** [Releasing the customer app (OTA, builds, Play Store)](docs/RELEASING.md) · [Customer app — API contract, client headers, force-update](docs/API_CONTRACT.md) · [Lubist Partner (vendor app) — README](../lubist_vendor_application/README.md) · [API parity report (generated)](../backend/docs/API_PARITY.md)

[↑ All docs](../backend/docs/DOCS_HUB.md)

<!-- END RELATED -->
