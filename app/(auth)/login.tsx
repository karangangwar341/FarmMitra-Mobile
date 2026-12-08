import React, { useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { useLedgerStore } from '../../lib/store';
import { theme } from '../../lib/theme';

/**
 * Legacy login route kept strictly as a non-blocking redirect so the app
 * never traps the user behind a mandatory login screen.
 */
export default function LoginRedirect() {
  const router = useRouter();
  const { isOnboarded, isInitialized } = useLedgerStore();

  useEffect(() => {
    if (!isInitialized) return;
    if (!isOnboarded) {
      router.replace('/(onboarding)');
    } else {
      router.replace('/(tabs)');
    }
  }, [isInitialized, isOnboarded]);

  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: theme.colors.bg }}>
      <ActivityIndicator size="large" color={theme.colors.primary} />
    </View>
  );
}
