import { createNavigationContainerRef } from '@react-navigation/native';

import type { RootStackParamList } from './navigation.types';

/** Lets code outside a screen (notification taps) navigate. Passed to NavigationContainer. */
export const navigationRef = createNavigationContainerRef<RootStackParamList>();
