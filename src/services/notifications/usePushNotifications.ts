import { useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { apiPost } from '@/services/api/client';
import { INBOX_KEY, UNREAD_KEY, type NotificationAction } from '@/services/api/hooks/useNotificationsAPI';

import { openNotificationAction } from './notificationActions';
import { getPushState, registerForPush } from './pushService';

/** What the backend puts in a push's `data` (notification_service._push_data). */
type PushData = {
  type?: string;
  inbox_id?: string | null;
  campaign_id?: string | null;
  action?: NotificationAction;
};

// A response can be delivered twice (live listener + getLastNotificationResponseAsync
// after a remount on sign-in), so remember which taps were handled.
const handledTaps = new Set<string>();

function routeWhenReady(action: NotificationAction | undefined, attempt = 0) {
  if (openNotificationAction(action)) return;
  // Killed-state launch: the navigation container isn't ready yet.
  if (attempt < 20) setTimeout(() => routeWhenReady(action, attempt + 1), 250);
}

/**
 * Mounted in ClientStackNavigator; active only for a signed-in (non-guest) customer:
 * - registers the phone if permission is already granted (never prompts here),
 *   and re-checks when the app returns from Android settings;
 * - refreshes the inbox and bell badge when a push arrives;
 * - on tap, records the open and goes to the notification's target.
 */
export function usePushNotifications(enabled: boolean) {
  const queryClient = useQueryClient();

  useEffect(() => {
    // Guests have no session: registering or marking opens would 401.
    if (Platform.OS === 'web' || !enabled) return;

    registerForPush({ prompt: false });

    const refreshInbox = () => {
      queryClient.invalidateQueries({ queryKey: INBOX_KEY });
      queryClient.invalidateQueries({ queryKey: UNREAD_KEY });
    };

    const handleTap = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const id = response.notification.request.identifier;
      if (handledTaps.has(id)) return;
      handledTaps.add(id);

      const data = (response.notification.request.content.data ?? {}) as PushData;
      if (data.inbox_id) {
        apiPost(`/api/v1/notifications/inbox/${data.inbox_id}/opened`, {})
          .catch(() => {})
          .finally(refreshInbox);
      } else {
        refreshInbox();
      }
      routeWhenReady(data.action);
    };

    const received = Notifications.addNotificationReceivedListener(refreshInbox);
    const tapped = Notifications.addNotificationResponseReceivedListener(handleTap);
    Notifications.getLastNotificationResponseAsync().then(handleTap).catch(() => {});

    // Back from Android settings with notifications switched on: register now.
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        if (getPushState().kind !== 'on') registerForPush({ prompt: false });
        refreshInbox();
      }
    });

    return () => {
      received.remove();
      tapped.remove();
      appState.remove();
    };
  }, [enabled, queryClient]);
}
