import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { Linking, Platform } from 'react-native';

import { apiDelete, apiPost } from '@/services/api/client';

/**
 * Android channels. Must match the backend's `channelId`s
 * (app/services/notification_service.py): campaigns go to `offers`, booking and
 * order updates to `bookings`. Separate channels let a customer mute promotions
 * in Android settings without losing booking updates.
 */
export const OFFERS_CHANNEL = 'offers';
export const BOOKINGS_CHANNEL = 'bookings';

const PUSH_TOKEN_KEY = 'lubist_push_token';

export type PushState =
  | { kind: 'idle' }
  | { kind: 'registering' }
  | { kind: 'on' }
  | { kind: 'off' } // permission not asked yet
  | { kind: 'denied'; canAskAgain: boolean }
  | { kind: 'unavailable'; reason: string }
  | { kind: 'error'; message: string };

let pushState: PushState = { kind: 'idle' };
const listeners = new Set<() => void>();
function setPushState(next: PushState) {
  pushState = next;
  listeners.forEach((l) => l());
}

export function getPushState(): PushState {
  return pushState;
}

/** Live push status, for the inbox "turn on" banner and the Profile settings row. */
export function usePushState(): PushState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => pushState,
  );
}

if (Platform.OS !== 'web') {
  // Show the banner even while the app is open (the inbox badge also updates).
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

async function ensureChannels() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(OFFERS_CHANNEL, {
    name: 'Offers & promotions',
    description: 'Deals and news from Lubist',
    importance: Notifications.AndroidImportance.DEFAULT,
    lightColor: '#F89E07',
    sound: 'default',
  });
  await Notifications.setNotificationChannelAsync(BOOKINGS_CHANNEL, {
    name: 'Bookings & orders',
    description: 'Confirmations, cancellations and order updates',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#F89E07',
    sound: 'default',
  });
}

/**
 * Register this phone for push with the signed-in account.
 *
 * `prompt: false` (on every sign-in / app start) registers only if permission is
 * already granted - it never shows the system dialog. `prompt: true` is for a
 * moment the customer understands (after a booking, the inbox "Turn on" button),
 * and opens Android settings when the dialog can no longer be shown.
 *
 * Returns the token, or null when push isn't on. Never throws: the app must work
 * without notifications.
 */
export async function registerForPush({ prompt }: { prompt: boolean }): Promise<string | null> {
  try {
    if (Platform.OS === 'web' || !Device.isDevice) {
      setPushState({ kind: 'unavailable', reason: 'Notifications need a real phone' });
      return null;
    }
    await ensureChannels(); // before the prompt: Android 13 shows the dialog once a channel exists

    let perm = await Notifications.getPermissionsAsync();
    if (perm.status !== 'granted' && prompt) {
      if (perm.canAskAgain) {
        perm = await Notifications.requestPermissionsAsync();
      } else {
        await Linking.openSettings();
        return null; // re-checked when the app comes back to the foreground
      }
    }
    if (perm.status !== 'granted') {
      setPushState(
        perm.status === 'undetermined'
          ? { kind: 'off' }
          : { kind: 'denied', canAskAgain: perm.canAskAgain },
      );
      return null;
    }

    setPushState({ kind: 'registering' });
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);

    await apiPost('/api/v1/notifications/devices', {
      expo_push_token: token,
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
      app: 'customer-app',
      device_id: Device.modelName ?? undefined,
    });
    await SecureStore.setItemAsync(PUSH_TOKEN_KEY, token);
    setPushState({ kind: 'on' });
    return token;
  } catch (err) {
    console.warn('Push registration failed', err);
    setPushState({ kind: 'error', message: err instanceof Error ? err.message : String(err) });
    return null;
  }
}

/**
 * Ask once, at a moment that makes sense (a booking just went through): shows the
 * system dialog only if the customer has never answered it. A "no" is final here -
 * after that only the inbox banner or Profile can bring it up again.
 */
export async function promptAfterBooking(): Promise<void> {
  try {
    if (Platform.OS === 'web' || !Device.isDevice) return;
    const perm = await Notifications.getPermissionsAsync();
    if (perm.status === 'undetermined') await registerForPush({ prompt: true });
  } catch {
    // never block the confirmation screen
  }
}

/** Remove this phone's token from the signed-in account. Call BEFORE the session is cleared. */
export async function unregisterForPush(): Promise<void> {
  try {
    const token = await SecureStore.getItemAsync(PUSH_TOKEN_KEY);
    if (!token) return;
    await apiDelete('/api/v1/notifications/devices', { expo_push_token: token });
    await SecureStore.deleteItemAsync(PUSH_TOKEN_KEY);
  } catch (err) {
    // Offline sign-out is fine: the token moves to whoever signs in next on this phone.
    console.warn('Push unregister failed', err);
  } finally {
    setPushState({ kind: 'idle' });
  }
}
