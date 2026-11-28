import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Switch, Text, View, type StyleProp, type TextStyle } from 'react-native';

import {
  useNotificationPreferences,
  useUpdateNotificationPreferences,
} from '@/services/api/hooks/useNotificationsAPI';
import { registerForPush, usePushState, type PushState } from '@/services/notifications/pushService';
import { useAuth } from '@/store/AuthContext';

const colors = {
  white: '#FFFFFF',
  gold: '#F89E07',
  heading: '#221A11',
  text: '#534433',
  muted: '#867461',
  border: '#E7D7C9',
  track: '#E7D7C9',
};

function pushLabel(state: PushState): { text: string; action?: string } {
  switch (state.kind) {
    case 'on':
      return { text: 'On for this phone' };
    case 'off':
      return { text: 'Off', action: 'Turn on' };
    case 'denied':
      return { text: 'Blocked in phone settings', action: state.canAskAgain ? 'Turn on' : 'Open settings' };
    case 'unavailable':
      return { text: state.reason };
    case 'error':
      return { text: "Couldn't turn on", action: 'Try again' };
    default:
      return { text: 'Checking…' };
  }
}

/**
 * Profile -> Notifications: whether this phone receives pushes at all (OS
 * permission), and the "Offers & promotions" opt-out stored on the account.
 * Booking and order notifications aren't affected by the opt-out. Renders
 * nothing for guests (no account to store the preference on).
 */
export function NotificationSettings({ labelStyle }: { labelStyle?: StyleProp<TextStyle> }) {
  const { user } = useAuth();
  const signedIn = !!user && !user.guest;
  const push = usePushState();
  const prefs = useNotificationPreferences(signedIn);
  const update = useUpdateNotificationPreferences();
  if (!signedIn) return null;

  const label = pushLabel(push);
  const optIn = update.isPending ? update.variables : prefs.data?.marketing_push_opt_in;

  return (
    <View style={styles.group}>
      <Text style={labelStyle}>Notifications</Text>
      <View style={styles.row}>
        <View style={styles.left}>
          <Ionicons color={colors.gold} name="notifications-outline" size={18} />
          <View style={styles.textCol}>
            <Text style={styles.title}>Push notifications</Text>
            <Text style={styles.subtitle}>{label.text}</Text>
          </View>
        </View>
        {label.action ? (
          <Pressable hitSlop={8} onPress={() => registerForPush({ prompt: true })}>
            <Text style={styles.action}>{label.action}</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.row}>
        <View style={styles.left}>
          <Ionicons color={colors.gold} name="pricetag-outline" size={18} />
          <View style={styles.textCol}>
            <Text style={styles.title}>Offers & promotions</Text>
            <Text style={styles.subtitle}>Deals and news. Booking updates always arrive.</Text>
          </View>
        </View>
        <Switch
          accessibilityLabel="Offers and promotions notifications"
          disabled={prefs.isLoading || prefs.isError}
          onValueChange={(value) => update.mutate(value)}
          thumbColor={colors.white}
          trackColor={{ false: colors.track, true: colors.gold }}
          value={optIn ?? true}
        />
      </View>
      {update.isError ? <Text style={styles.error}>Couldn't save. Try again.</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 10 },
  row: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  left: { alignItems: 'center', flex: 1, flexDirection: 'row', gap: 8 },
  textCol: { flex: 1, gap: 2 },
  title: { color: colors.heading, fontFamily: 'Inter_600SemiBold', fontSize: 15 },
  subtitle: { color: colors.muted, fontFamily: 'Inter_400Regular', fontSize: 12 },
  action: { color: colors.gold, fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  error: { color: '#B42318', fontFamily: 'Inter_400Regular', fontSize: 12 },
});
