import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';

/**
 * Whether the keyboard is up. Pass it as `enabled` to KeyboardAvoidingView: with
 * Android's edge-to-edge layout it otherwise keeps some padding after closing.
 */
export function useKeyboardShown() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setShown(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setShown(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return shown;
}
