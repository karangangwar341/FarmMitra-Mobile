import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { usePathname, useRouter } from 'expo-router';
import { useLedgerStore } from '../lib/store';
import { translations } from '../lib/translations';
import { theme } from '../lib/theme';
import {
  LayoutDashboard,
  Users,
  PlusCircle,
  IndianRupee,
  Settings,
  CloudOff,
  CloudLightning,
  CheckCircle2,
  Mic,
} from 'lucide-react-native';

interface TabletSidebarProps {
  compact: boolean;
}

export default function TabletSidebar({ compact }: TabletSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    currentUser,
    language,
    entries,
    farmers,
    isOffline,
    isSyncing,
    syncQueueLength,
    syncWithCloud,
    openVoiceModal,
  } = useLedgerStore();

  const t = translations[language];
  const totalPending = entries.reduce((sum, e) => sum + e.remainingAmount, 0);

  const navItems = [
    { key: 'index', route: '/(tabs)', label: t.home, Icon: LayoutDashboard },
    { key: 'farmers', route: '/(tabs)/farmers', label: t.farmers, Icon: Users },
    { key: 'entry', route: '/(tabs)/entry', label: t.addEntry, Icon: PlusCircle },
    { key: 'payment', route: '/(tabs)/payment', label: t.payments, Icon: IndianRupee },
    { key: 'settings', route: '/(tabs)/settings', label: t.settings, Icon: Settings },
  ] as const;

  const isRouteActive = (key: string) => {
    if (key === 'index') {
      return pathname === '/' || pathname === '/index' || pathname === '/(tabs)';
    }
    return pathname.includes(`/${key}`);
  };

  return (
    <SafeAreaView
      edges={['top', 'bottom', 'left']}
      style={[styles.rail, compact ? styles.railCompact : styles.railExpanded]}
    >
      <View style={[styles.brandWrap, compact && styles.brandWrapCompact]}>
        <View style={styles.logoBadge}>
          <Text style={styles.logoEmoji}>🌾</Text>
        </View>
        {!compact && (
          <View style={styles.brandTextWrap}>
            <Text style={styles.brandTitle} numberOfLines={1}>
              {t.appName}
            </Text>
            <Text style={styles.businessName} numberOfLines={1}>
              {currentUser?.businessName || t.myKhataTitle}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.navList}>
        {navItems.map(({ key, route, label, Icon }) => {
          const active = isRouteActive(key);
          return (
            <TouchableOpacity
              key={key}
              onPress={() => router.replace(route as any)}
              style={[
                styles.navItem,
                compact && styles.navItemCompact,
                active && styles.navItemActive,
              ]}
            >
              <Icon size={22} color={active ? '#ffffff' : '#475569'} />
              {!compact ? (
                <Text
                  style={[styles.navLabel, active && styles.navLabelActive]}
                  numberOfLines={1}
                >
                  {label}
                </Text>
              ) : (
                <Text
                  style={[styles.compactLabel, active && styles.compactLabelActive]}
                  numberOfLines={1}
                >
                  {label}
                </Text>
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[
            styles.navItem,
            compact && styles.navItemCompact,
            { backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#bbf7d0' },
          ]}
          onPress={() => openVoiceModal()}
        >
          <Mic size={20} color={theme.colors.primary} />
          {!compact ? (
            <Text style={[styles.navLabel, { color: theme.colors.primary }]} numberOfLines={1}>
              {t.voiceEntryBtn}
            </Text>
          ) : (
            <Text style={[styles.compactLabel, { color: theme.colors.primary }]} numberOfLines={1}>
              Mic
            </Text>
          )}
        </TouchableOpacity>

        {!compact && (
          <TouchableOpacity
            style={styles.pendingWidget}
            onPress={() => router.replace('/(tabs)/farmers')}
          >
            <Text style={styles.pendingLabel}>
              {t.totalDueSidebar} ({farmers.length})
            </Text>
            <Text style={styles.pendingVal}>₹{totalPending.toLocaleString('en-IN')}</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={[
            styles.syncCard,
            compact && styles.syncCardCompact,
            isOffline && styles.syncCardOffline,
          ]}
          onPress={() => syncWithCloud()}
        >
          {isOffline ? (
            <CloudOff size={16} color="#b45309" />
          ) : isSyncing || syncQueueLength > 0 ? (
            <CloudLightning size={16} color={theme.colors.primary} />
          ) : (
            <CheckCircle2 size={16} color="#16a34a" />
          )}

          {!compact && (
            <View style={{ flex: 1 }}>
              <Text style={styles.syncTitle}>
                {isOffline
                  ? t.offlineStatus
                  : isSyncing
                    ? t.backingUpStatus
                    : syncQueueLength > 0
                      ? t.tapToBackup
                      : t.backedUpStatus}
              </Text>
              <Text style={styles.syncSub}>
                {isOffline ? t.savedOnDevice : t.tapToBackupShort}
              </Text>
            </View>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  rail: {
    backgroundColor: '#ffffff',
    borderRightWidth: 1,
    borderRightColor: '#e2e8f0',
    justifyContent: 'space-between',
    paddingVertical: 16,
  },
  railExpanded: {
    width: 236,
    paddingHorizontal: 14,
  },
  railCompact: {
    width: 88,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  brandWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 6,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  brandWrapCompact: {
    justifyContent: 'center',
    paddingHorizontal: 0,
  },
  logoBadge: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: theme.colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoEmoji: {
    fontSize: 22,
  },
  brandTextWrap: {
    flex: 1,
  },
  brandTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: theme.colors.primary,
  },
  businessName: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    marginTop: 1,
  },
  navList: {
    flex: 1,
    paddingTop: 16,
    gap: 6,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 14,
  },
  navItemCompact: {
    flexDirection: 'column',
    gap: 4,
    paddingVertical: 10,
    paddingHorizontal: 6,
    width: 72,
    alignItems: 'center',
  },
  navItemActive: {
    backgroundColor: theme.colors.primary,
    shadowColor: theme.colors.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 2,
  },
  navLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: '#334155',
    flex: 1,
  },
  navLabelActive: {
    color: '#ffffff',
  },
  compactLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#475569',
    textAlign: 'center',
  },
  compactLabelActive: {
    color: '#ffffff',
  },
  footer: {
    gap: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  pendingWidget: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 14,
    padding: 12,
  },
  pendingLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#991b1b',
  },
  pendingVal: {
    fontSize: 18,
    fontWeight: '900',
    color: theme.colors.danger,
    marginTop: 2,
  },
  syncCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 14,
    padding: 10,
  },
  syncCardCompact: {
    justifyContent: 'center',
    padding: 12,
  },
  syncCardOffline: {
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a',
  },
  syncTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0f172a',
  },
  syncSub: {
    fontSize: 10,
    color: '#64748b',
  },
});
