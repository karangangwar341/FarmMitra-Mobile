import React, { useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useLedgerStore } from '../../lib/store';
import { translations } from '../../lib/translations';
import { theme } from '../../lib/theme';
import { useResponsiveLayout } from '../../lib/responsive';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CloudLightning,
  CloudOff,
  FileText,
  IndianRupee,
  MapPin,
  Plus,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
  HardDrive,
} from 'lucide-react-native';

export default function Dashboard() {
  const router = useRouter();
  const { isSplitView } = useResponsiveLayout();

  const {
    currentUser,
    isOnboarded,
    farmers,
    entries,
    payments,
    villages,
    language,
    isOffline,
    isSyncing,
    lastBackupAt,
    syncQueueLength,
    isInitialized,
    syncWithCloud,
  } = useLedgerStore();

  const t = translations[language];

  useEffect(() => {
    if (!isInitialized) return;
    if (!isOnboarded) {
      router.replace('/(onboarding)');
    }
  }, [isInitialized, isOnboarded]);

  const todayStart = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const todayEntries = useMemo(
    () => entries.filter((e) => new Date(e.date) >= todayStart),
    [entries, todayStart]
  );
  const todayPayments = useMemo(
    () => payments.filter((p) => new Date(p.date) >= todayStart),
    [payments, todayStart]
  );
  const todayEntryAmt = useMemo(
    () => todayEntries.reduce((s, e) => s + e.totalAmount, 0),
    [todayEntries]
  );
  const todayCollectionAmt = useMemo(
    () => todayPayments.reduce((s, p) => s + p.amount, 0),
    [todayPayments]
  );
  const totalPending = useMemo(
    () => entries.reduce((s, e) => s + e.remainingAmount, 0),
    [entries]
  );
  const totalBilled = useMemo(
    () => entries.reduce((s, e) => s + e.totalAmount, 0),
    [entries]
  );
  const totalCollected = useMemo(
    () => payments.reduce((s, p) => s + p.amount, 0),
    [payments]
  );

  const farmersWithPending = useMemo(
    () =>
      farmers
        .map((f) => ({
          ...f,
          pending: entries
            .filter((e) => e.farmerId === f.id)
            .reduce((s, e) => s + e.remainingAmount, 0),
        }))
        .filter((f) => f.pending > 0)
        .sort((a, b) => b.pending - a.pending),
    [farmers, entries]
  );

  const villageBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const f of farmersWithPending) {
      const vName = f.villageName || 'अज्ञात गांव';
      map.set(vName, (map.get(vName) || 0) + f.pending);
    }
    return Array.from(map.entries())
      .map(([name, pending]) => ({ name, pending }))
      .sort((a, b) => b.pending - a.pending)
      .slice(0, 5);
  }, [farmersWithPending]);

  const recentActivity = useMemo(() => {
    const all = [
      ...entries.map((e) => ({
        id: e.id,
        type: 'ENTRY' as const,
        farmerId: e.farmerId,
        farmerName: e.farmerName || farmers.find((f) => f.id === e.farmerId)?.name || 'Kisan',
        title: t[e.serviceName as keyof typeof t] || e.serviceName,
        amount: e.totalAmount,
        date: e.date,
      })),
      ...payments.map((p) => ({
        id: p.id,
        type: 'PAYMENT' as const,
        farmerId: p.farmerId,
        farmerName: p.farmerName || farmers.find((f) => f.id === p.farmerId)?.name || 'Kisan',
        title: t[p.method?.toLowerCase() as keyof typeof t] || p.method,
        amount: p.amount,
        date: p.date,
      })),
    ];
    return all
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 6);
  }, [entries, payments, farmers, t]);

  if (!isInitialized) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
        <Text style={styles.loadingText}>FarmMitra लोड हो रहा है...</Text>
      </View>
    );
  }

  const businessTitle = currentUser?.businessName || 'मेरा खेती खाता';

  // ── TABLET DEDICATED COMMAND CENTER ──
  if (isSplitView) {
    const topDebtors = farmersWithPending.slice(0, 6);

    return (
      <SafeAreaView style={styles.container} edges={['top', 'right', 'bottom']}>
        <ScrollView
          contentContainerStyle={styles.tabletScroll}
          showsVerticalScrollIndicator={false}
        >
          {/* Tablet Workspace Header */}
          <View style={styles.tabletHeader}>
            <View>
              <Text style={styles.tabletBusiness}>{businessTitle}</Text>
              <Text style={styles.tabletTitle}>
                {t.dashboard} • {farmers.length} किसान • {villages.length} गांव
              </Text>
            </View>

            <View style={styles.tabletHeaderRight}>
              <TouchableOpacity
                style={[styles.tabletSyncPill, isOffline && styles.tabletSyncPillOffline]}
                onPress={() => syncWithCloud()}
                disabled={isSyncing}
              >
                {isOffline ? (
                  <CloudOff size={15} color="#b45309" />
                ) : isSyncing || syncQueueLength > 0 ? (
                  <CloudLightning size={15} color={theme.colors.primary} />
                ) : (
                  <CheckCircle2 size={15} color="#16a34a" />
                )}
                <Text
                  style={[
                    styles.tabletSyncText,
                    isOffline && { color: '#b45309' },
                  ]}
                >
                  {isOffline
                    ? 'Offline (Saved on Tablet)'
                    : isSyncing
                      ? 'Backing up...'
                      : syncQueueLength > 0
                        ? `Backup ${syncQueueLength} items`
                        : 'Cloud Backed Up'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.tabletPrimaryCta}
                onPress={() => router.push('/(tabs)/entry')}
              >
                <Plus size={16} color="#ffffff" />
                <Text style={styles.tabletPrimaryCtaText}>{t.addEntry}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* 4-Column KPI Strip */}
          <View style={styles.kpiStrip}>
            <View style={[styles.kpiCard, { borderTopColor: theme.colors.danger }]}>
              <View style={styles.kpiTop}>
                <Text style={styles.kpiLabel}>कुल बकाया राशि</Text>
                <TrendingDown size={18} color={theme.colors.danger} />
              </View>
              <Text style={[styles.kpiValue, { color: theme.colors.danger }]}>
                ₹{totalPending.toLocaleString('en-IN')}
              </Text>
              <Text style={styles.kpiSub}>
                {farmersWithPending.length} किसानों का बकाया
              </Text>
            </View>

            <View style={[styles.kpiCard, { borderTopColor: '#0284c7' }]}>
              <View style={styles.kpiTop}>
                <Text style={styles.kpiLabel}>आज का उधार</Text>
                <TrendingDown size={18} color="#0284c7" />
              </View>
              <Text style={styles.kpiValue}>₹{todayEntryAmt.toLocaleString('en-IN')}</Text>
              <Text style={styles.kpiSub}>{todayEntries.length} नई एंट्री आज</Text>
            </View>

            <View style={[styles.kpiCard, { borderTopColor: theme.colors.success }]}>
              <View style={styles.kpiTop}>
                <Text style={styles.kpiLabel}>आज की वसूली</Text>
                <TrendingUp size={18} color={theme.colors.success} />
              </View>
              <Text style={[styles.kpiValue, { color: theme.colors.successDark }]}>
                ₹{todayCollectionAmt.toLocaleString('en-IN')}
              </Text>
              <Text style={styles.kpiSub}>{todayPayments.length} भुगतान आज</Text>
            </View>

            <View style={[styles.kpiCard, { borderTopColor: theme.colors.primary }]}>
              <View style={styles.kpiTop}>
                <Text style={styles.kpiLabel}>कुल कार्य / जमा</Text>
                <Wallet size={18} color={theme.colors.primary} />
              </View>
              <Text style={[styles.kpiValue, { color: theme.colors.primary }]}>
                ₹{totalBilled.toLocaleString('en-IN')}
              </Text>
              <Text style={styles.kpiSub}>
                वसूली: ₹{totalCollected.toLocaleString('en-IN')}
              </Text>
            </View>
          </View>

          {/* Two-Column Tablet Workspace */}
          <View style={styles.tabletColumns}>
            {/* LEFT COLUMN: Top Pending Farmers + Recent Activity */}
            <View style={styles.tabletLeftCol}>
              <View style={styles.panelCard}>
                <View style={styles.panelHeader}>
                  <View>
                    <Text style={styles.panelTitle}>बकाया किसान (Priority Debtors)</Text>
                    <Text style={styles.panelSub}>सबसे ज़्यादा बकाया सबसे ऊपर</Text>
                  </View>
                  <TouchableOpacity onPress={() => router.push('/(tabs)/farmers')}>
                    <Text style={styles.viewAllText}>
                      सभी देखें <ArrowRight size={12} color={theme.colors.primary} />
                    </Text>
                  </TouchableOpacity>
                </View>

                {farmers.length === 0 ? (
                  <View style={styles.emptyCard}>
                    <Users size={32} color="#94a3b8" />
                    <Text style={styles.emptyTitle}>कोई किसान नहीं</Text>
                    <Text style={styles.emptyDesc}>पहले किसान जोड़ें</Text>
                    <TouchableOpacity
                      style={styles.emptyBtn}
                      onPress={() => router.push('/(tabs)/farmers')}
                    >
                      <Text style={styles.emptyBtnText}>किसान जोड़ें</Text>
                    </TouchableOpacity>
                  </View>
                ) : topDebtors.length === 0 ? (
                  <View style={styles.cleanSlateCard}>
                    <CheckCircle2 size={36} color={theme.colors.success} />
                    <Text style={styles.cleanSlateTitle}>सभी भुगतान हो गए! 🎉</Text>
                    <Text style={styles.cleanSlateDesc}>कोई बकाया नहीं है</Text>
                  </View>
                ) : (
                  <View style={styles.tabletDebtorsList}>
                    {topDebtors.map((farmer, idx) => (
                      <TouchableOpacity
                        key={farmer.id}
                        style={[
                          styles.tabletDebtorRow,
                          idx === 0 && styles.debtorCardHighest,
                        ]}
                        onPress={() =>
                          router.push({
                            pathname: '/(tabs)/farmers',
                            params: { selectedFarmerId: farmer.id },
                          })
                        }
                      >
                        <View style={styles.debtorLeft}>
                          <View style={styles.avatarWrap}>
                            <Text style={styles.avatarText}>{farmer.name.charAt(0)}</Text>
                          </View>
                          <View>
                            <Text style={styles.debtorName}>{farmer.name}</Text>
                            <Text style={styles.debtorVillage}>
                              📍 {farmer.villageName || 'अज्ञात गांव'}
                              {farmer.phone ? ` • 📞 ${farmer.phone}` : ''}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.tabletDebtorActions}>
                          <Text style={styles.debtorAmount}>
                            ₹{farmer.pending.toLocaleString('en-IN')}
                          </Text>
                          <TouchableOpacity
                            style={styles.inlinePayBtn}
                            onPress={() =>
                              router.push({
                                pathname: '/(tabs)/payment',
                                params: { farmerId: farmer.id },
                              })
                            }
                          >
                            <Text style={styles.inlinePayText}>₹ Pay</Text>
                          </TouchableOpacity>
                        </View>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>

              {/* Recent Activity Feed */}
              <View style={styles.panelCard}>
                <View style={styles.panelHeader}>
                  <View>
                    <Text style={styles.panelTitle}>हालिया लेनदेन (Recent Activity)</Text>
                    <Text style={styles.panelSub}>ताज़ा सेवा और भुगतान एंट्री</Text>
                  </View>
                </View>

                {recentActivity.length === 0 ? (
                  <Text style={styles.noDataMuted}>अभी कोई गतिविधि दर्ज नहीं है।</Text>
                ) : (
                  <View style={styles.activityList}>
                    {recentActivity.map((act) => (
                      <TouchableOpacity
                        key={act.id}
                        style={styles.activityRow}
                        onPress={() =>
                          router.push({
                            pathname: '/(tabs)/farmers',
                            params: { selectedFarmerId: act.farmerId },
                          })
                        }
                      >
                        <View
                          style={[
                            styles.activityDot,
                            {
                              backgroundColor:
                                act.type === 'ENTRY' ? theme.colors.danger : theme.colors.success,
                            },
                          ]}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.activityFarmer}>{act.farmerName}</Text>
                          <Text style={styles.activityMeta}>
                            {act.type === 'ENTRY' ? 'सेवा' : 'भुगतान'}: {act.title} •{' '}
                            {new Date(act.date).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                            })}
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.activityAmt,
                            {
                              color:
                                act.type === 'ENTRY' ? theme.colors.danger : theme.colors.success,
                            },
                          ]}
                        >
                          {act.type === 'ENTRY' ? '' : '+ '}₹{act.amount.toLocaleString('en-IN')}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
            </View>

            {/* RIGHT COLUMN: Quick Actions, Village Breakdown, Storage & Backup */}
            <View style={styles.tabletRightCol}>
              <View style={styles.panelCard}>
                <Text style={styles.panelTitle}>{t.quickActions}</Text>
                <View style={styles.tabletQuickGrid}>
                  <TouchableOpacity
                    style={styles.tabletQuickCard}
                    onPress={() => router.push('/(tabs)/entry')}
                  >
                    <View style={[styles.quickIconWrap, { backgroundColor: '#ccfbf1' }]}>
                      <Plus size={22} color="#0f766e" />
                    </View>
                    <Text style={styles.quickTitle}>{t.addEntry}</Text>
                    <Text style={styles.quickSub}>नया उधार दर्ज करें</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.tabletQuickCard}
                    onPress={() => router.push('/(tabs)/payment')}
                  >
                    <View style={[styles.quickIconWrap, { backgroundColor: '#dbeafe' }]}>
                      <IndianRupee size={22} color="#1d4ed8" />
                    </View>
                    <Text style={styles.quickTitle}>{t.receivePayment}</Text>
                    <Text style={styles.quickSub}>भुगतान रिकॉर्ड करें</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.tabletQuickCard}
                    onPress={() => router.push('/(tabs)/farmers')}
                  >
                    <View style={[styles.quickIconWrap, { backgroundColor: '#ede9fe' }]}>
                      <BookOpen size={22} color="#7c3aed" />
                    </View>
                    <Text style={styles.quickTitle}>{t.viewLedger}</Text>
                    <Text style={styles.quickSub}>किसान बही-खाता</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.tabletQuickCard}
                    onPress={() => router.push('/(tabs)/settings')}
                  >
                    <View style={[styles.quickIconWrap, { backgroundColor: '#fef3c7' }]}>
                      <FileText size={22} color="#b45309" />
                    </View>
                    <Text style={styles.quickTitle}>{t.settings}</Text>
                    <Text style={styles.quickSub}>दरें व बैकअप</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Village-wise Pending Breakdown */}
              <View style={styles.panelCard}>
                <View style={styles.panelHeader}>
                  <View>
                    <Text style={styles.panelTitle}>गांव के अनुसार बकाया</Text>
                    <Text style={styles.panelSub}>Village-wise Pending Breakdown</Text>
                  </View>
                  <MapPin size={18} color={theme.colors.primary} />
                </View>

                {villageBreakdown.length === 0 ? (
                  <Text style={styles.noDataMuted}>किसी गांव में बकाया नहीं है।</Text>
                ) : (
                  <View style={styles.villageBarsWrap}>
                    {villageBreakdown.map((v) => {
                      const pct =
                        totalPending > 0
                          ? Math.min(100, Math.round((v.pending / totalPending) * 100))
                          : 0;
                      return (
                        <View key={v.name} style={styles.villageBarItem}>
                          <View style={styles.villageBarTop}>
                            <Text style={styles.villageBarName}>{v.name}</Text>
                            <Text style={styles.villageBarAmt}>
                              ₹{v.pending.toLocaleString('en-IN')} ({pct}%)
                            </Text>
                          </View>
                          <View style={styles.progressTrack}>
                            <View style={[styles.progressFill, { width: `${pct}%` }]} />
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>

              {/* Device Storage & Backup Card */}
              <View style={styles.storageCard}>
                <View style={styles.storageHeader}>
                  <View style={styles.storageIconWrap}>
                    <HardDrive size={20} color="#ffffff" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.storageTitle}>Offline-First Device Storage</Text>
                    <Text style={styles.storageSub}>
                      {farmers.length} किसान • {entries.length} एंट्री • {payments.length} भुगतान
                    </Text>
                  </View>
                </View>

                <View style={styles.storageMetaRow}>
                  <Text style={styles.storageMetaText}>
                    Pending Backup: {syncQueueLength} items
                  </Text>
                  <Text style={styles.storageMetaText}>
                    {lastBackupAt
                      ? `Last: ${new Date(lastBackupAt).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}`
                      : 'Local device copy active'}
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.storageBackupBtn}
                  onPress={() => syncWithCloud()}
                  disabled={isOffline || isSyncing}
                >
                  <RefreshCw size={14} color={theme.colors.primary} />
                  <Text style={styles.storageBackupText}>
                    {isOffline
                      ? 'Offline — Will Auto-Backup Online'
                      : isSyncing
                        ? 'Backing up...'
                        : 'Backup Pending Changes Now'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ── MOBILE PHONE LAYOUT ──
  const mobileTopDebtors = farmersWithPending.slice(0, 5);

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* HERO HEADER */}
        <View style={styles.heroBanner}>
          <View style={styles.heroTextRow}>
            <View>
              <Text style={styles.businessText}>{businessTitle}</Text>
              <Text style={styles.heroTitle}>🌾 FarmMitra</Text>
              <Text style={styles.statsText}>
                {farmers.length} किसान • {entries.length} एंट्री
              </Text>
            </View>

            {/* Sync status pill */}
            <TouchableOpacity
              style={[styles.syncPill, isOffline && styles.syncPillOffline]}
              onPress={() => syncWithCloud()}
            >
              {isOffline ? (
                <CloudOff size={13} color="#fcd34d" />
              ) : syncQueueLength > 0 ? (
                <CloudLightning size={13} color="#ffffff" />
              ) : (
                <CheckCircle2 size={13} color="#ffffff" />
              )}
              <Text style={[styles.syncPillText, isOffline && styles.syncPillTextOffline]}>
                {isOffline ? 'Offline' : syncQueueLength > 0 ? 'Backing up' : 'Backed up'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Floating Balance Card */}
        <View style={styles.balanceCardWrap}>
          <View style={styles.balanceCard}>
            <View style={styles.balanceHeader}>
              <View>
                <Text style={styles.balanceLabel}>कुल बकाया राशि</Text>
                <Text style={styles.balanceVal}>₹{totalPending.toLocaleString('en-IN')}</Text>
                <Text style={styles.balanceSub}>
                  {farmersWithPending.length} किसानों का बकाया
                </Text>
              </View>
              <View style={styles.balanceIconWrap}>
                <TrendingDown size={32} color={theme.colors.danger} />
              </View>
            </View>

            <View style={styles.miniStatsRow}>
              <View style={styles.miniStat}>
                <View style={styles.miniStatHeader}>
                  <TrendingDown size={13} color="#64748b" />
                  <Text style={styles.miniStatLabel}>आज का उधार</Text>
                </View>
                <Text style={styles.miniStatVal}>
                  ₹{todayEntryAmt.toLocaleString('en-IN')}
                </Text>
                <Text style={styles.miniStatSub}>{todayEntries.length} एंट्री</Text>
              </View>

              <View style={[styles.miniStat, styles.miniStatSuccess]}>
                <View style={styles.miniStatHeader}>
                  <TrendingUp size={13} color={theme.colors.success} />
                  <Text style={[styles.miniStatLabel, styles.miniStatLabelSuccess]}>वसूली</Text>
                </View>
                <Text style={[styles.miniStatVal, styles.miniStatValSuccess]}>
                  ₹{todayCollectionAmt.toLocaleString('en-IN')}
                </Text>
                <Text style={[styles.miniStatSub, styles.miniStatSubSuccess]}>
                  {todayPayments.length} भुगतान
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Quick Actions */}
        <View style={styles.section}>
          <Text style={styles.sectionHeader}>त्वरित कार्य</Text>
          <View style={styles.quickGrid}>
            <TouchableOpacity style={styles.quickCard} onPress={() => router.push('/(tabs)/entry')}>
              <View style={[styles.quickIconWrap, { backgroundColor: '#ccfbf1' }]}>
                <Plus size={22} color="#0f766e" />
              </View>
              <Text style={styles.quickTitle}>{t.addEntry}</Text>
              <Text style={styles.quickSub}>नया उधार</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.quickCard}
              onPress={() => router.push('/(tabs)/payment')}
            >
              <View style={[styles.quickIconWrap, { backgroundColor: '#dbeafe' }]}>
                <IndianRupee size={22} color="#1d4ed8" />
              </View>
              <Text style={styles.quickTitle}>{t.receivePayment}</Text>
              <Text style={styles.quickSub}>भुगतान</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.quickCard}
              onPress={() => router.push('/(tabs)/farmers')}
            >
              <View style={[styles.quickIconWrap, { backgroundColor: '#ede9fe' }]}>
                <BookOpen size={22} color="#7c3aed" />
              </View>
              <Text style={styles.quickTitle}>{t.viewLedger}</Text>
              <Text style={styles.quickSub}>बही खाता</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.quickCard}
              onPress={() => router.push('/(tabs)/settings')}
            >
              <View style={[styles.quickIconWrap, { backgroundColor: '#fef3c7' }]}>
                <FileText size={22} color="#b45309" />
              </View>
              <Text style={styles.quickTitle}>{t.settings}</Text>
              <Text style={styles.quickSub}>विकल्प</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Top Debtors Section */}
        <View style={styles.section}>
          <View style={styles.sectionTitleRow}>
            <View>
              <Text style={styles.sectionHeader}>बकाया किसान</Text>
              <Text style={styles.sectionHeaderDesc}>सबसे ज़्यादा बकाया पहले</Text>
            </View>
            <TouchableOpacity onPress={() => router.push('/(tabs)/farmers')}>
              <Text style={styles.viewAllText}>
                सभी देखें <ArrowRight size={12} color={theme.colors.primary} />
              </Text>
            </TouchableOpacity>
          </View>

          {farmers.length === 0 ? (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIconWrap}>
                <Users size={32} color="#94a3b8" />
              </View>
              <Text style={styles.emptyTitle}>कोई किसान नहीं</Text>
              <Text style={styles.emptyDesc}>पहले किसान जोड़ें</Text>
              <TouchableOpacity
                style={styles.emptyBtn}
                onPress={() => router.push('/(tabs)/farmers')}
              >
                <Text style={styles.emptyBtnText}>किसान जोड़ें</Text>
              </TouchableOpacity>
            </View>
          ) : mobileTopDebtors.length === 0 ? (
            <View style={styles.cleanSlateCard}>
              <CheckCircle2 size={44} color={theme.colors.success} style={{ marginBottom: 12 }} />
              <Text style={styles.cleanSlateTitle}>सभी भुगतान हो गए! 🎉</Text>
              <Text style={styles.cleanSlateDesc}>कोई बकाया नहीं</Text>
            </View>
          ) : (
            <View style={styles.debtorsList}>
              {mobileTopDebtors.map((farmer, i) => {
                const isHighest = i === 0;
                return (
                  <TouchableOpacity
                    key={farmer.id}
                    onPress={() => router.push(`/farmer/${farmer.id}`)}
                    style={[styles.debtorCard, isHighest && styles.debtorCardHighest]}
                  >
                    <View style={styles.debtorLeft}>
                      <View style={styles.avatarWrap}>
                        <Text style={styles.avatarText}>{farmer.name.charAt(0)}</Text>
                      </View>
                      <View>
                        <Text style={styles.debtorName}>{farmer.name}</Text>
                        <Text style={styles.debtorVillage}>
                          📍 {farmer.villageName || 'अज्ञात गांव'}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.debtorRight}>
                      <Text style={styles.debtorRightLabel}>बकाया</Text>
                      <Text style={styles.debtorAmount}>
                        ₹{farmer.pending.toLocaleString('en-IN')}
                      </Text>
                      {isHighest && (
                        <View style={styles.badgeDanger}>
                          <Text style={styles.badgeDangerText}>सबसे ज़्यादा</Text>
                        </View>
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>

        {/* Global Wallet Sum */}
        <View style={styles.walletCard}>
          <View>
            <Text style={styles.walletLabel}>कुल एंट्री राशि</Text>
            <Text style={styles.walletVal}>₹{totalBilled.toLocaleString('en-IN')}</Text>
            <Text style={styles.walletSub}>{entries.length} सेवाएं दी गईं</Text>
          </View>
          <View style={styles.walletIconWrap}>
            <Wallet size={28} color="#ffffff" />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f0fdf4',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f0fdf4',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    fontWeight: 'bold',
    color: '#64748b',
  },
  // Tablet Command Center Styles
  tabletScroll: {
    padding: 20,
    gap: 16,
    paddingBottom: 32,
  },
  tabletHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  tabletBusiness: {
    fontSize: 12,
    fontWeight: '800',
    color: theme.colors.primary,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  tabletTitle: {
    fontSize: 24,
    fontWeight: '900',
    color: '#0f172a',
    marginTop: 2,
  },
  tabletHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  tabletSyncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 14,
  },
  tabletSyncPillOffline: {
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a',
  },
  tabletSyncText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0f172a',
  },
  tabletPrimaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.primary,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 14,
  },
  tabletPrimaryCtaText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  kpiStrip: {
    flexDirection: 'row',
    gap: 12,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderTopWidth: 4,
  },
  kpiTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748b',
    textTransform: 'uppercase',
  },
  kpiValue: {
    fontSize: 24,
    fontWeight: '900',
    color: '#0f172a',
    marginTop: 8,
  },
  kpiSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 4,
    fontWeight: '600',
  },
  tabletColumns: {
    flexDirection: 'row',
    gap: 16,
    alignItems: 'flex-start',
  },
  tabletLeftCol: {
    flex: 1.35,
    gap: 16,
  },
  tabletRightCol: {
    flex: 1,
    gap: 16,
  },
  panelCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 16,
  },
  panelHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  panelTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0f172a',
  },
  panelSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  tabletDebtorsList: {
    gap: 8,
  },
  tabletDebtorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 12,
  },
  tabletDebtorActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  inlinePayBtn: {
    backgroundColor: theme.colors.primaryLight,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  inlinePayText: {
    color: theme.colors.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  noDataMuted: {
    fontSize: 12,
    color: '#94a3b8',
    paddingVertical: 12,
  },
  activityList: {
    gap: 10,
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  activityDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  activityFarmer: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
  },
  activityMeta: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 1,
    textTransform: 'capitalize',
  },
  activityAmt: {
    fontSize: 14,
    fontWeight: '900',
  },
  tabletQuickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 10,
  },
  tabletQuickCard: {
    width: '48%',
    backgroundColor: '#f8fafc',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 14,
  },
  villageBarsWrap: {
    gap: 12,
  },
  villageBarItem: {
    gap: 6,
  },
  villageBarTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  villageBarName: {
    fontSize: 13,
    fontWeight: '800',
    color: '#1e293b',
  },
  villageBarAmt: {
    fontSize: 12,
    fontWeight: '800',
    color: theme.colors.danger,
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#f1f5f9',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: theme.colors.primary,
  },
  storageCard: {
    backgroundColor: theme.colors.primary,
    borderRadius: 20,
    padding: 16,
    gap: 12,
  },
  storageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  storageIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  storageTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: '#ffffff',
  },
  storageSub: {
    fontSize: 11,
    color: 'rgba(204,251,241,0.85)',
    marginTop: 2,
  },
  storageMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  storageMetaText: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.85)',
    fontWeight: '600',
  },
  storageBackupBtn: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  storageBackupText: {
    color: theme.colors.primary,
    fontSize: 12,
    fontWeight: '800',
  },

  // Mobile Phone Styles
  scrollContent: {
    paddingBottom: 20,
  },
  heroBanner: {
    backgroundColor: '#0f766e',
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 72,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
  },
  heroTextRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  businessText: {
    fontSize: 11,
    fontWeight: '800',
    color: 'rgba(204,251,241,0.8)',
    textTransform: 'uppercase',
    letterSpacing: 1.5,
  },
  heroTitle: {
    fontSize: 30,
    fontWeight: '900',
    color: '#ffffff',
    marginTop: 4,
  },
  statsText: {
    fontSize: 13,
    color: 'rgba(204,251,241,0.7)',
    marginTop: 2,
  },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  syncPillOffline: {
    backgroundColor: 'rgba(251,191,36,0.2)',
    borderColor: 'rgba(251,191,36,0.3)',
  },
  syncPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.9)',
  },
  syncPillTextOffline: {
    color: '#fcd34d',
  },
  balanceCardWrap: {
    marginTop: -52,
    marginHorizontal: 16,
    marginBottom: 20,
  },
  balanceCard: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    borderColor: '#e2e8f0',
    borderWidth: 1,
    padding: 20,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 4,
  },
  balanceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  balanceLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#94a3b8',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  balanceVal: {
    fontSize: 34,
    fontWeight: '900',
    color: theme.colors.danger,
    marginTop: 6,
  },
  balanceSub: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 4,
    fontWeight: '600',
  },
  balanceIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: theme.colors.dangerLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniStatsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  miniStat: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  miniStatSuccess: {
    backgroundColor: '#dcfce7',
    borderColor: 'rgba(22,163,74,0.15)',
  },
  miniStatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  miniStatLabel: {
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
    color: '#64748b',
  },
  miniStatLabelSuccess: {
    color: theme.colors.success,
  },
  miniStatVal: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0f172a',
    marginTop: 6,
  },
  miniStatValSuccess: {
    color: theme.colors.successDark,
  },
  miniStatSub: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 2,
  },
  miniStatSubSuccess: {
    color: theme.colors.success,
  },
  section: {
    paddingHorizontal: 16,
    marginBottom: 24,
  },
  sectionHeader: {
    fontSize: 12,
    fontWeight: '800',
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  sectionHeaderDesc: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 2,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  quickCard: {
    width: '48%',
    backgroundColor: '#ffffff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 14,
  },
  quickIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  quickTitle: {
    fontSize: 13,
    fontWeight: '900',
    color: '#0f172a',
  },
  quickSub: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 2,
    fontWeight: '600',
  },
  sectionTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  viewAllText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: theme.colors.primary,
  },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 30,
    alignItems: 'center',
  },
  emptyIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1e293b',
    marginTop: 8,
  },
  emptyDesc: {
    fontSize: 12,
    color: '#94a3b8',
    marginTop: 4,
    marginBottom: 16,
  },
  emptyBtn: {
    backgroundColor: theme.colors.primary,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 12,
  },
  emptyBtnText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 13,
  },
  cleanSlateCard: {
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: 'rgba(22,163,74,0.2)',
    padding: 24,
    borderRadius: 20,
    alignItems: 'center',
  },
  cleanSlateTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: theme.colors.successDark,
    marginTop: 8,
  },
  cleanSlateDesc: {
    fontSize: 12,
    color: theme.colors.success,
    marginTop: 4,
  },
  debtorsList: {
    gap: 10,
  },
  debtorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 12,
  },
  debtorCardHighest: {
    borderColor: 'rgba(220,38,38,0.25)',
    borderWidth: 1.5,
  },
  debtorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatarWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  debtorName: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  debtorVillage: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 2,
  },
  debtorRight: {
    alignItems: 'flex-end',
  },
  debtorRightLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#94a3b8',
    textTransform: 'uppercase',
  },
  debtorAmount: {
    fontSize: 16,
    fontWeight: '900',
    color: theme.colors.danger,
    marginTop: 2,
  },
  badgeDanger: {
    backgroundColor: '#fee2e2',
    paddingVertical: 1,
    paddingHorizontal: 6,
    borderRadius: 6,
    marginTop: 2,
  },
  badgeDangerText: {
    fontSize: 9,
    fontWeight: 'bold',
    color: theme.colors.danger,
  },
  walletCard: {
    backgroundColor: theme.colors.primary,
    borderRadius: 20,
    padding: 16,
    marginHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  walletLabel: {
    fontSize: 10,
    fontWeight: 'bold',
    color: 'rgba(204,251,241,0.8)',
    textTransform: 'uppercase',
  },
  walletVal: {
    fontSize: 22,
    fontWeight: '900',
    color: '#ffffff',
    marginTop: 4,
  },
  walletSub: {
    fontSize: 11,
    color: 'rgba(204,251,241,0.7)',
    marginTop: 2,
  },
  walletIconWrap: {
    width: 50,
    height: 50,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export { Dashboard };
