---
title: Releasing the customer app (OTA, builds, Play Store)
area: mobile
type: runbook
status: current
updated: 2026-11-29
read_when: Shipping any customer-app change — deciding OTA vs new build, building for Play, bumping versions, testing on the preview lane, rolling back, or shipping the one-time vendor-module removal (Partner app must be live first).
related:
  - lubist_mobile_application/docs/API_CONTRACT.md
  - backend/docs/CLIENT_APPS_AND_VERSIONING.md
  - backend/docs/MANUAL_QA_CHECKLIST.md
  - lubist_vendor_application/README.md
tags: [mobile, runbook, current, release]
---

# Releasing the customer app

Two services: **Expo / EAS** builds the app, holds the signing keystore and ships OTA
updates. **Google Play** reviews and distributes builds. OTA skips Play entirely.

```
  Expo/EAS ──.aab──► Google Play ──► phones
     └──────────── OTA (JS only) ──────┘
```

## Which do I need?

| I changed… | Do | Users reinstall? |
|---|---|---|
| JS/TS, screens, styles, copy, API calls, images, bug fixes | `npm run ota` | No — applied on the next app launch |
| A native package (`npx expo install …`), a permission, icon/splash, `app.json` plugins, Expo SDK, `expo.version` | `npm run build:store` → upload to Play | Yes, via a Play update |
| Backend only | deploy the backend — OTA doesn't cover it | — |

Rule of thumb: if `expo install` touched a package or you edited native config in
`app.json`, it's a new build. Otherwise OTA.

## Identity & config (fixed — don't change)

| | |
|---|---|
| Package | `com.lubist.mobile` |
| EAS project | owner `vescavias-team`, slug `lubist-mobile-application`, id `622b3d86-7342-4fb8-adfd-08ddc7d7430e` |
| Keystore | EAS-managed. **Never lose it** — Play ties the app to it forever. Back up with `eas credentials`. Log the CLI into the account that owns the project (`eas whoami`) |
| Version code | `appVersionSource: "local"` — `android.versionCode` lives in `app.json` and `autoIncrement` bumps it on store builds. **Commit the bump.** Play rejects any code ≤ the last one it saw |
| OTA compatibility | `runtimeVersion` policy `appVersion` → runtime = `expo.version` (`1.0.0` on Play; `1.1.0` from the push-notifications release) |

## Build profiles & lanes (`eas.json`)

| Profile | Channel | Backend (baked in at build time) | Output | Use |
|---|---|---|---|---|
| `development` | development | local / LAN | dev client | day-to-day coding |
| `preview` | preview | **staging** (Railway) | APK | QA on your own phone |
| `production` | production | **prod** (DigitalOcean) | APK | direct-install testers |
| `production-store` | production | **prod** | **AAB** | Google Play |

The backend URL can't be changed by OTA — that needs a new build.
**Play installs listen on the `production` channel, so `npm run ota` reaches every real
user at once.** Test on the preview lane first.

## Everyday: ship a JS change

```bash
npm run typecheck
git commit …                                               # EAS ties the update to the commit
eas update --branch preview --message "testing X"          # 1. on your preview build
npm run ota                                                # 2. = eas update --branch production
```

Don't bump `expo.version` for an OTA — a new version is a new runtime, and OTAs published
for `1.0.0` will not reach a `1.0.1` build.

**Rollback:** republish the last good update to `production`, or
`eas channel:edit production --branch <known-good-branch>`. Instant.

## Native change: new Play build

1. If this release should show a new version to users, bump `expo.version` in `app.json`.
   (This starts a new OTA runtime — every later OTA only reaches the new build.)
2. `npm run build:store` → download the `.aab` from the EAS artifact link.
3. Play Console → **Internal testing** → create release → upload → install via the opt-in
   link and check on a real device against prod: login/OTP, location + nearby salons,
   booking, Razorpay, images.
4. **Production** → promote the same build (no rebuild) → release notes → rollout.
5. If old builds must stop working (breaking API change), raise
   `customer_app_android_min_version` in `system_config` **after** the new build is live —
   see [CLIENT_APPS_AND_VERSIONING.md](../../backend/docs/CLIENT_APPS_AND_VERSIONING.md).

## One-time: the push-notifications release (1.1.0)

This release adds `expo-notifications` (native), so it is a Play update, and it starts the
`1.1.0` runtime.

**Before the build**
1. Firebase: a **Lubist** project with the Android app `com.lubist.mobile` → download
   `google-services.json` to the repo root and **commit it** (client config, not a secret).
   The build fails without it (`app.json` → `android.googleServicesFile`).
2. In that project, Service accounts → generate a key → upload it to EAS:
   expo.dev → `lubist-mobile-application` → Credentials → Android → FCM V1 (or
   `eas credentials`). This file **is** a secret; `.gitignore` blocks the usual names.
3. Backend with migration `20261128000000` deployed to the lane you test against.

**Test on preview first:** `npm run build:preview`, install, sign in, make a booking (the
permission dialog appears on the confirmation screen), then send a test campaign to your
account from the admin panel / `POST /notifications/admin/campaigns/{id}/test`. Check
app open, backgrounded and killed; the tap lands on the target and the bell clears.

**OTA during the switch-over:** after this merges, `npm run ota` publishes for `1.1.0`
only. Users still on `1.0.0` receive nothing until they update from Play. A fix that must
reach them is published from a `1.0.0` checkout (the last commit before this release),
and must not include the push code — the native module isn't in their build.

## Vendor accounts: the Lubist Partner interim redirect

The customer app has no vendor dashboard. A vendor who signs in here (or gets the
backend's 403 `USE_PARTNER_APP`) is signed out and shown the "wrong app" screen
(`shared/components/AppGate.tsx`, copy and link in `src/app/config/clientApp.ts`).

Lubist Partner (`com.lubist.partner`) is **not on Google Play yet**, so
`PARTNER_APP_NOT_PUBLISHED = true` in `clientApp.ts` makes that screen say the app is
coming soon and its **OPEN VENDOR LOGIN** button open `<webBaseUrl>/login/vendor`
instead of the Play listing (which would 404).

**Once the Partner app is public on Play Production:**

1. Set `PARTNER_APP_NOT_PUBLISHED = false` and `npm run ota` - the button becomes
   **GET LUBIST PARTNER** and opens the Play listing. No new build needed.
2. Set the Partner app's store link in the admin panel and tell vendors
   (WhatsApp / email) to install it.
3. Then the backend side, in the order of the rollout runbook in
   [CLIENT_APPS_AND_VERSIONING.md](../../backend/docs/CLIENT_APPS_AND_VERSIONING.md)
   (section 3, steps 4-6): minimum version, then `enforce_partner_app_for_vendors`, then
   strict mode. Only **strict mode** (`require_client_app_header_for_vendors`) stops a
   vendor on an old build that never received the OTA - old builds send no
   `X-Client-App` header, so the plain enforce flag can't tell them apart. Never before
   the Partner app is public.

## Play Console facts that bite

- **Personal developer accounts** need **closed testing with ≥ 12 testers for 14
  continuous days** before Production access. Internal testing doesn't count. Uploading
  new builds during the 14 days doesn't reset the clock; promote, don't rebuild.
- Reviewers can't receive Indian OTPs — **App content → App access** must have
  **email + password** test credentials for a **confirmed** account.
- **Delete-account URL** (Data safety): `https://www.lubist.com/delete-account` (public web
  page). In-app path: Profile → Delete Account. Both call `DELETE /api/v1/auth/me`.
- *App integrity* has two unrelated buttons: **upload key reset** (aligns Play with a new
  EAS keystore) and the **app-signing key upgrade** (Google's own rollout). Don't confuse them.
- iOS isn't shipped. If it ever is: OTA is for fixes, not for features that skip review.

## Dashboards

**expo.dev** → project `lubist-mobile-application`: Builds, Updates (OTA history),
Credentials (keystore), Channels/Branches.
**Play Console**: testing tracks, store listing, App content (privacy, data safety, app access).

```bash
eas whoami · eas build:list · eas update:list --branch production · eas credentials
```

<!-- BEGIN RELATED: generated by backend/scripts/build_docs_hub.py from the header's `related:` -->

---

**Related:** [Customer app — API contract, client headers, force-update](API_CONTRACT.md) · [Client apps & versioning (force-update, Partner split)](../../backend/docs/CLIENT_APPS_AND_VERSIONING.md) · [Manual QA checklist](../../backend/docs/MANUAL_QA_CHECKLIST.md) · [Lubist Partner (vendor app) — README](../../lubist_vendor_application/README.md)

**Referenced by:** [Lubist customer app — README](../README.md)

[↑ All docs](../../backend/docs/DOCS_HUB.md)

<!-- END RELATED -->
