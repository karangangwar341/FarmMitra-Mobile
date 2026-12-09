import React, { useEffect, useState } from 'react';
import { Slot } from 'expo-router';
import * as Linking from 'expo-linking';
import { useLedgerStore } from '../lib/store';
import { StatusBar } from 'expo-status-bar';
import { View, ActivityIndicator, Text, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { theme } from '../lib/theme';
import PinLockScreen from '../components/PinLockScreen';
import UpdateModal from '../components/UpdateModal';
import VoiceEntryModal from '../components/VoiceEntryModal';
import { AppReleaseInfo, checkForGithubUpdate } from '../lib/updater';

function extractVoiceTextFromUrl(rawUrl: string | null): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = Linking.parse(rawUrl);
    const path = (parsed.path || parsed.hostname || '').toLowerCase();
    if (path.includes('voice')) {
      const txt =
        (parsed.queryParams?.text as string | undefined) ||
        (parsed.queryParams?.q as string | undefined) ||
        (parsed.queryParams?.query as string | undefined) ||
        '';
      return decodeURIComponent(txt);
    }
  } catch {
    // ignore malformed deep links
  }
  return null;
}

export default function RootLayout() {
  const initialize = useLedgerStore((state) => state.initialize);
  const isInitialized = useLedgerStore((state) => state.isInitialized);
  const isPinLocked = useLedgerStore((state) => state.isPinLocked);
  const isOffline = useLedgerStore((state) => state.isOffline);
  const openVoiceModal = useLedgerStore((state) => state.openVoiceModal);
  const [updateRelease, setUpdateRelease] = useState<AppReleaseInfo | null>(null);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [checkedUpdateOnce, setCheckedUpdateOnce] = useState(false);

  useEffect(() => {
    initialize();
  }, []);

  useEffect(() => {
    if (!isInitialized) return;
    Linking.getInitialURL().then((url) => {
      const voiceText = extractVoiceTextFromUrl(url);
      if (voiceText !== null) {
        openVoiceModal(voiceText);
      }
    });
    const sub = Linking.addEventListener('url', ({ url }) => {
      const voiceText = extractVoiceTextFromUrl(url);
      if (voiceText !== null) {
        openVoiceModal(voiceText);
      }
    });
    return () => sub.remove();
  }, [isInitialized]);

  useEffect(() => {
    if (!isInitialized || isOffline || checkedUpdateOnce) return;
    setCheckedUpdateOnce(true);
    const timer = setTimeout(async () => {
      try {
        const info = await checkForGithubUpdate();
        if (info?.hasUpdate) {
          setUpdateRelease(info);
          setShowUpdateModal(true);
        }
      } catch {
        // Ignore silent update check failures offline/rate-limited
      }
    }, 2500);
    return () => clearTimeout(timer);
  }, [isInitialized, isOffline, checkedUpdateOnce]);

  if (!isInitialized) {
    return (
      <SafeAreaProvider>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
          <Text style={styles.loadingText}>FarmMitra लोड हो रहा है...</Text>
          <StatusBar style="dark" />
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      {isPinLocked ? <PinLockScreen /> : <Slot />}
      <VoiceEntryModal />
      <UpdateModal
        visible={showUpdateModal}
        release={updateRelease}
        onClose={() => setShowUpdateModal(false)}
      />
      <StatusBar style="dark" />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.colors.bg,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    fontWeight: 'bold',
    color: theme.colors.textSecondary,
  },
});
