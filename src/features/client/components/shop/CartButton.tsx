import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { ClientStackParamList } from '@/navigation/navigation.types';
import { useProductCart } from '@/services/api/hooks/useProductsAPI';
import { shopColors as c } from '@/theme/palette';

/** The shop's bag icon, with the cart's item count. */
export function CartButton() {
  const navigation = useNavigation<NativeStackNavigationProp<ClientStackParamList>>();
  const count = useProductCart().data?.item_count ?? 0;
  return (
    <Pressable accessibilityLabel="Cart" hitSlop={10} onPress={() => navigation.navigate('Cart')}>
      <Ionicons color={c.ink} name="bag-outline" size={24} />
      {count > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    backgroundColor: c.accent,
    borderColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 2,
    height: 20,
    justifyContent: 'center',
    minWidth: 20,
    paddingHorizontal: 3,
    position: 'absolute',
    right: -9,
    top: -8,
  },
  badgeText: { color: '#FFFFFF', fontFamily: 'Inter_700Bold', fontSize: 10 },
});
