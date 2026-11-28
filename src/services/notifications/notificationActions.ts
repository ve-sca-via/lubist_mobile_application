import { Linking } from 'react-native';

import { navigationRef } from '@/navigation/navigationRef';
import type { NotificationAction } from '@/services/api/hooks/useNotificationsAPI';

/**
 * Open the screen a notification points at. Used for push taps and for inbox rows,
 * so both behave the same. Action types mirror the backend's NotificationAction
 * (app/schemas/request/notification.py); an unknown type - from a backend newer
 * than this build - opens the inbox so the tap still lands somewhere sensible.
 *
 * Returns false when navigation isn't possible yet (container not ready, or the
 * customer stack isn't mounted because nobody is signed in).
 */
export function openNotificationAction(action: NotificationAction | null | undefined): boolean {
  if (action?.type === 'url') {
    if (action.url && /^https:\/\//i.test(action.url)) Linking.openURL(action.url).catch(() => {});
    return true;
  }
  if (!navigationRef.isReady()) return false;
  const root = navigationRef.getRootState();
  if (!root?.routeNames.includes('Client')) return false;

  // The ref is typed only to the root stack; nested params are passed through.
  const go = (screen: string, params?: object) => (navigationRef as any).navigate('Client', { screen, params });
  const tab = (screen: string, params?: object) => go('Tabs', { screen, params });

  switch (action?.type) {
    case 'home':
      tab('Home');
      break;
    case 'offers':
      go('Offers');
      break;
    case 'salon':
      if (!action.id) return openInbox();
      go('SalonDetails', { salon: { id: action.id, name: '', location: '', rating: '' } });
      break;
    case 'product':
      if (!action.id) return openInbox();
      go('ProductDetail', { productId: action.id });
      break;
    case 'booking':
      tab('Bookings');
      break;
    case 'order':
      if (!action.id) return openInbox();
      go('OrderDetail', { orderId: action.id });
      break;
    case 'search':
      tab('Discover', action.query ? { initialQuery: action.query } : undefined);
      break;
    default:
      return openInbox();
  }
  return true;
}

function openInbox(): boolean {
  (navigationRef as any).navigate('Client', { screen: 'Notifications' });
  return true;
}
