import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { memo, useCallback, useMemo } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  type ListRenderItem,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { ClientStackParamList } from '@/navigation/navigation.types';
import { useAuth } from '@/store/AuthContext';
import { resolveImageUrl } from '@/services/api/imageUrl';
import {
  useInbox,
  useMarkAllRead,
  useMarkOpened,
  type InboxItem,
} from '@/services/api/hooks/useNotificationsAPI';
import { openNotificationAction } from '@/services/notifications/notificationActions';
import { registerForPush, usePushState } from '@/services/notifications/pushService';

const colors = {
  bg: '#FFFAF5',
  white: '#FFFFFF',
  gold: '#F89E07',
  heading: '#221A11',
  text: '#534433',
  muted: '#78716C',
  tan: '#F0E0D1',
  cardCream: '#FFF1E6',
  unreadBg: '#FFF6EC',
  pillBorder: 'rgba(217, 195, 173, 0.3)',
};

type Navigation = NativeStackNavigationProp<ClientStackParamList, 'Notifications'>;

/** "now", "5m", "3h", "2d", then a date. Local time. */
function timeAgo(iso: string): string {
  const then = new Date(iso);
  const seconds = Math.max(0, (Date.now() - then.getTime()) / 1000);
  if (seconds < 60) return 'now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  if (seconds < 7 * 86400) return `${Math.floor(seconds / 86400)}d`;
  return then.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

const ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  campaign: 'pricetag-outline',
  // Transactional types from backend app/services/customer_notifications.py.
  booking_confirmed: 'checkmark-circle-outline',
  booking_cancelled: 'close-circle-outline',
  booking_reminder: 'alarm-outline',
  order_shipped: 'cube-outline',
  order_delivered: 'checkmark-done-outline',
  order_cancelled: 'close-circle-outline',
  order_refunded: 'wallet-outline',
};

const NotificationRow = memo(function NotificationRow({
  item,
  onPress,
}: {
  item: InboxItem;
  onPress: (item: InboxItem) => void;
}) {
  const unread = !item.read_at;
  const image = resolveImageUrl(item.image_url ?? null);
  const icon = ICONS[item.type] ?? (item.kind === 'transactional' ? 'calendar-outline' : 'notifications-outline');

  return (
    <Pressable
      accessibilityHint="Opens the notification"
      accessibilityLabel={`${unread ? 'Unread. ' : ''}${item.title}. ${item.body}`}
      onPress={() => onPress(item)}
      style={[styles.row, unread && styles.rowUnread]}
    >
      <View style={styles.rowIcon}>
        <Ionicons color={colors.gold} name={icon} size={20} />
      </View>
      <View style={styles.rowBody}>
        <View style={styles.rowTop}>
          <Text numberOfLines={1} style={[styles.rowTitle, unread && styles.rowTitleUnread]}>
            {item.title}
          </Text>
          <Text style={styles.rowTime}>{timeAgo(item.created_at)}</Text>
        </View>
        <Text numberOfLines={3} style={styles.rowText}>
          {item.body}
        </Text>
        {image ? <Image resizeMode="cover" source={{ uri: image }} style={styles.rowImage} /> : null}
      </View>
      {unread ? <View style={styles.unreadDot} /> : null}
    </Pressable>
  );
});

function PushOffBanner() {
  const push = usePushState();
  if (push.kind !== 'off' && push.kind !== 'denied') return null;
  return (
    <View style={styles.pushBanner}>
      <Ionicons color={colors.gold} name="notifications-off-outline" size={20} />
      <Text style={styles.pushBannerText}>
        Turn on notifications to hear about your bookings and offers straight away.
      </Text>
      <Pressable onPress={() => registerForPush({ prompt: true })} style={styles.pushBannerBtn}>
        <Text style={styles.pushBannerBtnText}>Turn on</Text>
      </Pressable>
    </View>
  );
}

export function NotificationsScreen() {
  const navigation = useNavigation<Navigation>();
  const { isAuthenticated, user } = useAuth();
  const signedIn = isAuthenticated && !user?.guest;

  const inbox = useInbox(signedIn);
  const markOpened = useMarkOpened();
  const markAllRead = useMarkAllRead();

  const items = useMemo(() => inbox.data?.pages.flatMap((page) => page.items) ?? [], [inbox.data]);
  const unreadCount = inbox.data?.pages[0]?.unread_count ?? 0;

  const openItem = useCallback(
    (item: InboxItem) => {
      if (!item.opened_at) markOpened.mutate(item.id);
      // Notifications with nowhere to go (or an unknown target) just stay here.
      if (item.action?.type && item.action.type !== 'home') openNotificationAction(item.action);
    },
    [markOpened],
  );

  const renderItem = useCallback<ListRenderItem<InboxItem>>(
    ({ item }) => <NotificationRow item={item} onPress={openItem} />,
    [openItem],
  );

  const renderState = () => {
    if (!signedIn) {
      return (
        <View style={styles.state}>
          <Text style={styles.stateTitle}>Sign in to see your notifications</Text>
        </View>
      );
    }
    if (inbox.isLoading) {
      return (
        <View style={styles.state}>
          <ActivityIndicator color={colors.gold} size="large" />
        </View>
      );
    }
    if (inbox.isError) {
      return (
        <View style={styles.state}>
          <Text style={styles.stateSubtitle}>
            {(inbox.error as Error | null)?.message || "Couldn't load your notifications."}
          </Text>
          <Pressable onPress={() => inbox.refetch()} style={styles.stateBtn}>
            <Text style={styles.stateBtnText}>Retry</Text>
          </Pressable>
        </View>
      );
    }
    return (
      <View style={styles.state}>
        <View style={styles.stateIcon}>
          <Ionicons color={colors.gold} name="notifications-outline" size={26} />
        </View>
        <Text style={styles.stateTitle}>No notifications yet</Text>
        <Text style={styles.stateSubtitle}>Booking updates and offers will show up here.</Text>
      </View>
    );
  };

  const showList = signedIn && !inbox.isLoading && !inbox.isError;

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <View style={styles.header}>
        <Pressable accessibilityLabel="Back" onPress={() => navigation.goBack()} style={styles.headerSide}>
          <Ionicons color={colors.heading} name="arrow-back" size={22} />
        </Pressable>
        <Text style={styles.headerTitle}>Notifications</Text>
        <View style={[styles.headerSide, styles.headerRight]}>
          {unreadCount > 0 ? (
            <Pressable
              disabled={markAllRead.isPending}
              hitSlop={8}
              onPress={() => markAllRead.mutate()}
            >
              <Text style={styles.markAll}>Mark all read</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {signedIn ? <PushOffBanner /> : null}

      {showList ? (
        <FlatList
          contentContainerStyle={items.length === 0 ? styles.emptyContent : styles.listContent}
          data={items}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={renderState}
          ListFooterComponent={
            inbox.isFetchingNextPage ? <ActivityIndicator color={colors.gold} style={styles.footer} /> : null
          }
          onEndReached={() => {
            if (inbox.hasNextPage && !inbox.isFetchingNextPage) inbox.fetchNextPage();
          }}
          onEndReachedThreshold={0.5}
          refreshControl={
            <RefreshControl
              colors={[colors.gold]}
              onRefresh={() => inbox.refetch()}
              refreshing={inbox.isRefetching && !inbox.isFetchingNextPage}
              tintColor={colors.gold}
            />
          }
          renderItem={renderItem}
          showsVerticalScrollIndicator={false}
        />
      ) : (
        renderState()
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: colors.bg, flex: 1 },
  header: {
    alignItems: 'center',
    backgroundColor: colors.white,
    elevation: 3,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
    shadowColor: 'rgba(248, 158, 7, 0.08)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 20,
  },
  headerSide: { height: 28, justifyContent: 'center', width: 96 },
  headerRight: { alignItems: 'flex-end' },
  headerTitle: { color: colors.heading, fontFamily: 'Montserrat_600SemiBold', fontSize: 20, letterSpacing: -0.2 },
  markAll: { color: colors.gold, fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  pushBanner: {
    alignItems: 'center',
    backgroundColor: colors.cardCream,
    borderColor: colors.pillBorder,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    marginHorizontal: 16,
    marginTop: 14,
    padding: 12,
  },
  pushBannerText: { color: colors.text, flex: 1, fontFamily: 'Inter_400Regular', fontSize: 13 },
  pushBannerBtn: { backgroundColor: colors.gold, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 8 },
  pushBannerBtnText: { color: colors.white, fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  listContent: { gap: 10, paddingBottom: 48, paddingHorizontal: 16, paddingTop: 14 },
  emptyContent: { flexGrow: 1 },
  footer: { paddingVertical: 16 },
  row: {
    backgroundColor: colors.white,
    borderColor: colors.pillBorder,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 12,
    padding: 14,
  },
  rowUnread: { backgroundColor: colors.unreadBg, borderColor: 'rgba(248, 158, 7, 0.25)' },
  rowIcon: {
    alignItems: 'center',
    backgroundColor: '#FDEDDF',
    borderRadius: 12,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  rowBody: { flex: 1, gap: 4 },
  rowTop: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  rowTitle: { color: colors.heading, flex: 1, fontFamily: 'Inter_500Medium', fontSize: 14 },
  rowTitleUnread: { fontFamily: 'Inter_600SemiBold' },
  rowTime: { color: colors.muted, fontFamily: 'Inter_400Regular', fontSize: 12 },
  rowText: { color: colors.text, fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 19 },
  rowImage: { borderRadius: 10, height: 140, marginTop: 6, width: '100%' },
  unreadDot: { backgroundColor: colors.gold, borderRadius: 4, height: 8, marginTop: 6, width: 8 },
  state: { alignItems: 'center', gap: 12, paddingHorizontal: 32, paddingTop: 96 },
  stateIcon: {
    alignItems: 'center',
    backgroundColor: '#FDEDDF',
    borderRadius: 20,
    height: 64,
    justifyContent: 'center',
    width: 64,
  },
  stateTitle: { color: colors.heading, fontFamily: 'Poppins_700Bold', fontSize: 18, textAlign: 'center' },
  stateSubtitle: { color: colors.text, fontFamily: 'Inter_400Regular', fontSize: 14, textAlign: 'center' },
  stateBtn: { backgroundColor: colors.gold, borderRadius: 24, paddingHorizontal: 24, paddingVertical: 12 },
  stateBtnText: { color: colors.white, fontFamily: 'Inter_600SemiBold', fontSize: 14 },
});
