import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiGet, apiPost, apiPut } from '../client';
import type { Schema, WithFields } from '../types';

// ==========================================
// TYPES (mapped from backend/app/api/notifications.py)
// ==========================================

/**
 * Where a tap goes. The contract types `action` as a plain object; this is the
 * shape the backend's NotificationAction validates. Unknown `type`s (from a
 * newer backend) are routed to the inbox - see notificationActions.ts.
 */
export type NotificationAction = {
  type: string;
  id?: string | null;
  url?: string | null;
  query?: string | null;
};

export type InboxItem = WithFields<Schema<'InboxItem'>, { action: NotificationAction }>;
type InboxListResponse = WithFields<Schema<'InboxListResponse'>, { items: InboxItem[] }>;

export const INBOX_KEY = ['notificationsInbox'] as const;
export const UNREAD_KEY = ['notificationsUnread'] as const;
const PREFS_KEY = ['notificationPreferences'] as const;
const PAGE_SIZE = 20;

// ==========================================
// INBOX
// ==========================================

/** The signed-in user's notifications, newest first, paged by the `before` cursor. */
export function useInbox(enabled = true) {
  return useInfiniteQuery({
    queryKey: INBOX_KEY,
    enabled,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
      if (pageParam) params.set('before', pageParam);
      return await apiGet<InboxListResponse>(`/api/v1/notifications/inbox?${params.toString()}`);
    },
    getNextPageParam: (lastPage) => lastPage.next_before ?? undefined,
  });
}

/** Bell badge count. Cheap; refreshed on focus and whenever a push arrives. */
export function useUnreadCount(enabled = true) {
  return useQuery({
    queryKey: UNREAD_KEY,
    enabled,
    staleTime: 60_000,
    queryFn: async () =>
      (await apiGet<Schema<'UnreadCountResponse'>>('/api/v1/notifications/inbox/unread-count')).unread_count,
  });
}

function useInboxMutation<V>(fn: (v: V) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => {
      qc.invalidateQueries({ queryKey: INBOX_KEY });
      qc.invalidateQueries({ queryKey: UNREAD_KEY });
    },
  });
}

/** Tapped (in the list or as a push): marks it read too, and counts once. */
export function useMarkOpened() {
  return useInboxMutation((inboxId: string) =>
    apiPost<Schema<'InboxAckResponse'>>(`/api/v1/notifications/inbox/${inboxId}/opened`, {}),
  );
}

export function useMarkAllRead() {
  return useInboxMutation((_: void) =>
    apiPost<Schema<'InboxAckResponse'>>('/api/v1/notifications/inbox/read-all', {}),
  );
}

// ==========================================
// PREFERENCES
// ==========================================

/** The "Offers & promotions" switch. Booking and order notifications are unaffected. */
export function useNotificationPreferences(enabled = true) {
  return useQuery({
    queryKey: PREFS_KEY,
    enabled,
    queryFn: async () =>
      await apiGet<Schema<'NotificationPreferencesResponse'>>('/api/v1/notifications/preferences'),
  });
}

export function useUpdateNotificationPreferences() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (marketingOptIn: boolean) =>
      await apiPut<Schema<'NotificationPreferencesResponse'>>('/api/v1/notifications/preferences', {
        marketing_push_opt_in: marketingOptIn,
      } satisfies Schema<'NotificationPreferencesUpdate'>),
    onSuccess: (data) => qc.setQueryData(PREFS_KEY, data),
  });
}
