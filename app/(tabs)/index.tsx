import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useLedgerStore } from '../../lib/store';
import { translations } from '../../lib/translations';
import { theme } from '../../lib/theme';
import { useResponsiveLayout } from '../../lib/responsive';
import {
  formatLocalizedDate,
  localizeDisplayText,
  localizeStoredTerm,
} from '../../lib/localize';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  CloudLightning,
  CloudOff,
  FileText,
  IndianRupee,
  MapPin,
  Mic,
  Plus,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
  HardDrive,
  X,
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
    openVoiceModal,
  } = useLedgerStore();

  const t = translations[language];
  const [showTodayModal, setShowTodayModal] = useState(false);
  const [todayFilter, setTodayFilter] = useState<'ALL' | 'ENTRY' | 'PAYMENT'>('ALL');

  useEffect(() => {
    if (!isInitialized) return;
    if (!isOnboarded) {
      router.replace('/onboarding');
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
      const vName = f.villageName ? localizeDisplayText(f.villageName, language) : t.unknownVillage;
      map.set(vName, (map.get(vName) || 0) + f.pending);
    }
    return Array.from(map.entries())
      .map(([name, pending]) => ({ name, pending }))
      .sort((a, b) => b.pending - a.pending)
      .slice(0, 5);
  }, [farmersWithPending, t, language]);

  const recentActivity = useMemo(() => {
    const all = [
      ...entries.map((e) => ({
        id: e.id,
        type: 'ENTRY' as const,
        farmerId: e.farmerId,
        farmerName: localizeDisplayText(
          e.farmerName || farmers.find((f) => f.id === e.farmerId)?.name || 'Kisan',
          language
        ),
        title: localizeStoredTerm(e.serviceName, language),
        amount: e.totalAmount,
        date: e.date,
      })),
      ...payments.map((p) => ({
        id: p.id,
        type: 'PAYMENT' as const,
        farmerId: p.farmerId,
        farmerName: localizeDisplayText(
          p.farmerName || farmers.find((f) => f.id === p.farmerId)?.name || 'Kisan',
          language
        ),
        title: localizeStoredTerm(p.method, language),
        amount: p.amount,
        date: p.date,
      })),
    ];
    return all
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 6);
  }, [entries, payments, farmers, language]);

  const todayTransactions = useMemo(() => {
    const all = [
      ...todayEntries.map((e) => {
        const farmerObj = farmers.find((f) => f.id === e.farmerId);
        return {
          id: e.id,
          type: 'ENTRY' as const,
          farmerId: e.farmerId,
          farmerName: localizeDisplayText(e.farmerName || farmerObj?.name || 'Kisan', language),
          villageName: farmerObj?.villageName
            ? localizeDisplayText(farmerObj.villageName, language)
            : t.unknownVillage,
          title: localizeStoredTerm(e.serviceName, language),
          subTitle: `${localizeStoredTerm(e.cropName, language)} • ${e.area} ${t.bighaUnit}`,
          notes: e.notes ? localizeDisplayText(e.notes, language) : '',
          amount: e.totalAmount,
          date: e.date,
        };
      }),
      ...todayPayments.map((p) => {
        const farmerObj = farmers.find((f) => f.id === p.farmerId);
        return {
          id: p.id,
          type: 'PAYMENT' as const,
          farmerId: p.farmerId,
          farmerName: localizeDisplayText(p.farmerName || farmerObj?.name || 'Kisan', language),
          villageName: farmerObj?.villageName
            ? localizeDisplayText(farmerObj.villageName, language)
            : t.unknownVillage,
          title: t.receivePayment,
          subTitle: localizeStoredTerm(p.method, language),
          notes: p.notes ? localizeDisplayText(p.notes, language) : '',
          amount: p.amount,
          date: p.date,
        };
      }),
    ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    if (todayFilter === 'ALL') return all;
    return all.filter((item) => item.type === todayFilter);
  }, [todayEntries, todayPayments, farmers, language, t, todayFilter]);

  const totalTodayCount = todayEntries.length + todayPayments.length;

  if (!isInitialized) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
        <Text style={styles.loadingText}>FarmMitra...</Text>
      </View>
    );
  }

  const businessTitle = currentUser?.businessName
    ? localizeDisplayText(currentUser.businessName, language)
    : t.myKhataTitle;

  const renderTodayTransactionsModal = () => (
    <Modal
      visible={showTodayModal}
      transparent
      animationType={isSplitView ? 'fade' : 'slide'}
      onRequestClose={() => setShowTodayModal(false)}
    >
      <View style={[styles.todayModalBg, isSplitView && styles.todayModalBgTablet]}>
        <View style={[styles.todayModalSheet, isSplitView && styles.todayModalSheetTablet]}>
          <View style={styles.todayModalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.todayModalTitle}>{t.todayTransactionsTitle}</Text>
              <Text style={styles.todayModalSub}>
                {formatLocalizedDate(new Date(), language, {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'short',
                })}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.todayModalClose}
              onPress={() => setShowTodayModal(false)}
            >
              <X size={18} color="#475569" />
            </TouchableOpacity>
          </View>

          <View style={styles.todaySummaryStrip}>
            <View style={[styles.todaySummaryBox, { backgroundColor: '#fff1f2', borderColor: '#fecdd3' }]}>
              <Text style={styles.todaySummaryLabel}>{t.todayWork}</Text>
              <Text style={[styles.todaySummaryVal, { color: theme.colors.danger }]}>
                ₹{todayEntryAmt.toLocaleString('en-IN')}
              </Text>
              <Text style={styles.todaySummaryCount}>
                {t.entriesCount.replace('{count}', todayEntries.length.toString())}
              </Text>
            </View>
            <View style={[styles.todaySummaryBox, { backgroundColor: '#f0fdf4', borderColor: '#bbf7d0' }]}>
              <Text style={styles.todaySummaryLabel}>{t.todayReceived}</Text>
              <Text style={[styles.todaySummaryVal, { color: theme.colors.successDark }]}>
                ₹{todayCollectionAmt.toLocaleString('en-IN')}
              </Text>
              <Text style={styles.todaySummaryCount}>
                {t.paymentsCount.replace('{count}', todayPayments.length.toString())}
              </Text>
            </View>
          </View>

          <View style={styles.todayFilterRow}>
            {[
              { key: 'ALL', label: `${t.allFilter} (${totalTodayCount})` },
              { key: 'ENTRY', label: `${t.servicesFilter} (${todayEntries.length})` },
              { key: 'PAYMENT', label: `${t.paymentsFilter} (${todayPayments.length})` },
            ].map((tab) => {
              const active = todayFilter === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  style={[styles.todayFilterChip, active && styles.todayFilterChipActive]}
                  onPress={() => setTodayFilter(tab.key as any)}
                >
                  <Text
                    style={[
                      styles.todayFilterText,
                      active && styles.todayFilterTextActive,
                    ]}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
            {todayTransactions.length === 0 ? (
              <View style={styles.todayEmptyBox}>
                <Text style={styles.noDataMuted}>{t.noTodayTx}</Text>
              </View>
            ) : (
              todayTransactions.map((tx) => (
                <TouchableOpacity
                  key={`${tx.type}-${tx.id}`}
                  style={styles.todayTxRow}
                  onPress={() => {
                    setShowTodayModal(false);
                    if (isSplitView) {
                      router.push({
                        pathname: '/(tabs)/farmers',
                        params: { selectedFarmerId: tx.farmerId },
                      });
                    } else {
                      router.push(`/farmer/${tx.farmerId}`);
                    }
                  }}
                >
                  <View
                    style={[
                      styles.activityDot,
                      {
                        backgroundColor:
                          tx.type === 'ENTRY' ? theme.colors.danger : theme.colors.success,
                      },
                    ]}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.activityFarmer}>{tx.farmerName}</Text>
                    <Text style={styles.activityMeta}>
                      {tx.title} • {tx.subTitle}
                    </Text>
                    {tx.notes ? (
                      <Text style={styles.todayTxNote} numberOfLines={1}>
                        "{tx.notes}"
                      </Text>
                    ) : null}
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text
                      style={[
                        styles.activityAmt,
                        {
                          color:
                            tx.type === 'ENTRY' ? theme.colors.danger : theme.colors.success,
                        },
                      ]}
                    >
                      {tx.type === 'ENTRY' ? '' : '+ '}₹{tx.amount.toLocaleString('en-IN')}
                    </Text>
                    <Text style={styles.todayTxVillage}>{tx.villageName}</Text>
                  </View>
                </TouchableOpacity>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );

  // ── TABLET COMMAND CENTER ──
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
                {t.dashboard} • {t.farmersRegistered.replace('{count}', farmers.length.toString())}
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
                    ? t.offlineStatus
                    : isSyncing
                      ? t.backingUpStatus
                      : syncQueueLength > 0
                        ? t.tapToBackup
                        : t.backedUpStatus}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.tabletVoiceBtn}
                onPress={() => openVoiceModal()}
              >
                <Mic size={16} color={theme.colors.primary} />
                <Text style={styles.tabletVoiceBtnText}>{t.voiceEntryBtn}</Text>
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
                <Text style={styles.kpiLabel}>{t.totalDue}</Text>
                <TrendingDown size={18} color={theme.colors.danger} />
              </View>
              <Text style={[styles.kpiValue, { color: theme.colors.danger }]}>
                ₹{totalPending.toLocaleString('en-IN')}
              </Text>
              <Text style={styles.kpiSub}>
                {t.farmersPendingCount.replace('{count}', farmersWithPending.length.toString())}
              </Text>
            </View>

            <TouchableOpacity
              style={[styles.kpiCard, { borderTopColor: '#0284c7' }]}
              onPress={() => {
                setTodayFilter('ENTRY');
                setShowTodayModal(true);
              }}
            >
              <View style={styles.kpiTop}>
                <Text style={styles.kpiLabel}>{t.todayWork}</Text>
                <TrendingDown size={18} color="#0284c7" />
              </View>
              <Text style={styles.kpiValue}>₹{todayEntryAmt.toLocaleString('en-IN')}</Text>
              <Text style={styles.kpiSub}>
                {t.entriesCount.replace('{count}', todayEntries.length.toString())}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.kpiCard, { borderTopColor: theme.colors.success }]}
              onPress={() => {
                setTodayFilter('PAYMENT');
                setShowTodayModal(true);
              }}
            >
              <View style={styles.kpiTop}>
                <Text style={styles.kpiLabel}>{t.todayReceived}</Text>
                <TrendingUp size={18} color={theme.colors.success} />
              </View>
              <Text style={[styles.kpiValue, { color: theme.colors.successDark }]}>
                ₹{todayCollectionAmt.toLocaleString('en-IN')}
              </Text>
              <Text style={styles.kpiSub}>
                {t.paymentsCount.replace('{count}', todayPayments.length.toString())}
              </Text>
            </TouchableOpacity>

            <View style={[styles.kpiCard, { borderTopColor: theme.colors.primary }]}>
              <View style={styles.kpiTop}>
                <Text style={styles.kpiLabel}>{t.totalWorkDone}</Text>
                <Wallet size={18} color={theme.colors.primary} />
              </View>
              <Text style={[styles.kpiValue, { color: theme.colors.primary }]}>
                ₹{totalBilled.toLocaleString('en-IN')}
              </Text>
              <Text style={styles.kpiSub}>
                {t.totalPaid}: ₹{totalCollected.toLocaleString('en-IN')}
              </Text>
            </View>
          </View>

          {/* Two-Column Tablet Workspace */}
          <View style={styles.tabletColumns}>
            <View style={styles.tabletLeftCol}>
              <View style={styles.panelCard}>
                <View style={styles.panelHeader}>
                  <View>
                    <Text style={styles.panelTitle}>{t.pendingFarmers}</Text>
                    <Text style={styles.panelSub}>{t.highestDueFirst}</Text>
                  </View>
                  <TouchableOpacity onPress={() => router.push('/(tabs)/farmers')}>
                    <Text style={styles.viewAllText}>
                      {t.viewAll} <ArrowRight size={12} color={theme.colors.primary} />
                    </Text>
                  </TouchableOpacity>
                </View>

                {farmers.length === 0 ? (
                  <View style={styles.emptyCard}>
                    <Users size={32} color="#94a3b8" />
                    <Text style={styles.emptyTitle}>{t.noFarmersYet}</Text>
                    <Text style={styles.emptyDesc}>{t.addFirstFarmer}</Text>
                    <TouchableOpacity
                      style={styles.emptyBtn}
                      onPress={() => router.push('/(tabs)/farmers')}
                    >
                      <Text style={styles.emptyBtnText}>{t.addFarmerNow}</Text>
                    </TouchableOpacity>
                  </View>
                ) : topDebtors.length === 0 ? (
                  <View style={styles.cleanSlateCard}>
                    <CheckCircle2 size={36} color={theme.colors.success} />
                    <Text style={styles.cleanSlateTitle}>{t.allCleared}</Text>
                    <Text style={styles.cleanSlateDesc}>{t.noDuesLeft}</Text>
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
                            <Text style={styles.debtorName}>
                              {localizeDisplayText(farmer.name, language)}
                            </Text>
                            <Text style={styles.debtorVillage}>
                              📍{' '}
                              {farmer.villageName
                                ? localizeDisplayText(farmer.villageName, language)
                                : t.unknownVillage}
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
                            <Text style={styles.inlinePayText}>{t.payNow}</Text>
                          </TouchableOpacity>
                        </View>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>

              {/* Today's Transactions Banner Button */}
              <TouchableOpacity
                style={styles.todayBannerBtn}
                onPress={() => {
                  setTodayFilter('ALL');
                  setShowTodayModal(true);
                }}
              >
                <View style={styles.todayBannerIcon}>
                  <Calendar size={18} color={theme.colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.todayBannerTitle}>
                    {t.viewTodayTransactions.replace('{count}', totalTodayCount.toString())}
                  </Text>
                  <Text style={styles.todayBannerSub}>{t.todayTxSub}</Text>
                </View>
                <ArrowRight size={18} color={theme.colors.primary} />
              </TouchableOpacity>

              {/* Recent Activity */}
              <View style={styles.panelCard}>
                <View style={styles.panelHeader}>
                  <Text style={styles.panelTitle}>{t.recentWork}</Text>
                </View>

                {recentActivity.length === 0 ? (
                  <Text style={styles.noDataMuted}>{t.noActivityYet}</Text>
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
                            {act.title} •{' '}
                            {formatLocalizedDate(act.date, language, {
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
                    <Text style={styles.quickSub}>{t.quickAddEntrySub}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.tabletQuickCard}
                    onPress={() => router.push('/(tabs)/payment')}
                  >
                    <View style={[styles.quickIconWrap, { backgroundColor: '#dbeafe' }]}>
                      <IndianRupee size={22} color="#1d4ed8" />
                    </View>
                    <Text style={styles.quickTitle}>{t.receivePayment}</Text>
                    <Text style={styles.quickSub}>{t.quickPaySub}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.tabletQuickCard}
                    onPress={() => router.push('/(tabs)/farmers')}
                  >
                    <View style={[styles.quickIconWrap, { backgroundColor: '#ede9fe' }]}>
                      <BookOpen size={22} color="#7c3aed" />
                    </View>
                    <Text style={styles.quickTitle}>{t.viewLedger}</Text>
                    <Text style={styles.quickSub}>{t.quickLedgerSub}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.tabletQuickCard}
                    onPress={() => router.push('/(tabs)/settings')}
                  >
                    <View style={[styles.quickIconWrap, { backgroundColor: '#fef3c7' }]}>
                      <FileText size={22} color="#b45309" />
                    </View>
                    <Text style={styles.quickTitle}>{t.settings}</Text>
                    <Text style={styles.quickSub}>{t.quickSettingsSub}</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Village-wise Pending Breakdown */}
              <View style={styles.panelCard}>
                <View style={styles.panelHeader}>
                  <Text style={styles.panelTitle}>{t.villageDues}</Text>
                  <MapPin size={18} color={theme.colors.primary} />
                </View>

                {villageBreakdown.length === 0 ? (
                  <Text style={styles.noDataMuted}>{t.noVillageDues}</Text>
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

              {/* Safe Backup Card */}
              <View style={styles.storageCard}>
                <View style={styles.storageHeader}>
                  <View style={styles.storageIconWrap}>
                    <HardDrive size={20} color="#ffffff" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.storageTitle}>{t.safeOnPhone}</Text>
                    <Text style={styles.storageSub}>
                      {t.storedSafeSummary
                        .replace('{farmers}', farmers.length.toString())
                        .replace('{entries}', entries.length.toString())
                        .replace('{payments}', payments.length.toString())}
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.storageBackupBtn}
                  onPress={() => syncWithCloud()}
                  disabled={isOffline || isSyncing}
                >
                  <RefreshCw size={14} color={theme.colors.primary} />
                  <Text style={styles.storageBackupText}>
                    {isOffline
                      ? t.willAutoBackup
                      : isSyncing
                        ? t.backingUpStatus
                        : t.tapToBackup}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </ScrollView>
        {renderTodayTransactionsModal()}
      </SafeAreaView>
    );
  }

  // ── MOBILE PHONE LAYOUT (CLEAN & SIMPLE) ──
  const mobileTopDebtors = farmersWithPending.slice(0, 5);

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.heroBanner}>
          <View style={styles.heroTextRow}>
            <View>
              <Text style={styles.businessText}>{businessTitle}</Text>
              <Text style={styles.heroTitle}>🌾 {t.appName}</Text>
              <Text style={styles.statsText}>
                {t.farmersRegistered.replace('{count}', farmers.length.toString())}
              </Text>
            </View>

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
                {isOffline
                  ? t.offlineStatus
                  : syncQueueLength > 0
                    ? t.backingUpStatus
                    : t.backedUpStatus}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.balanceCardWrap}>
          <View style={styles.balanceCard}>
            <View style={styles.balanceHeader}>
              <View>
                <Text style={styles.balanceLabel}>{t.totalDue}</Text>
                <Text style={styles.balanceVal}>₹{totalPending.toLocaleString('en-IN')}</Text>
                <Text style={styles.balanceSub}>
                  {t.farmersPendingCount.replace('{count}', farmersWithPending.length.toString())}
                </Text>
              </View>
              <View style={styles.balanceIconWrap}>
                <TrendingDown size={32} color={theme.colors.danger} />
              </View>
            </View>

            <View style={styles.miniStatsRow}>
              <TouchableOpacity
                style={styles.miniStat}
                onPress={() => {
                  setTodayFilter('ENTRY');
                  setShowTodayModal(true);
                }}
              >
                <View style={styles.miniStatHeader}>
                  <TrendingDown size={13} color="#64748b" />
                  <Text style={styles.miniStatLabel}>{t.todayWork}</Text>
                </View>
                <Text style={styles.miniStatVal}>
                  ₹{todayEntryAmt.toLocaleString('en-IN')}
                </Text>
                <Text style={styles.miniStatSub}>
                  {t.entriesCount.replace('{count}', todayEntries.length.toString())}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.miniStat, styles.miniStatSuccess]}
                onPress={() => {
                  setTodayFilter('PAYMENT');
                  setShowTodayModal(true);
                }}
              >
                <View style={styles.miniStatHeader}>
                  <TrendingUp size={13} color={theme.colors.success} />
                  <Text style={[styles.miniStatLabel, styles.miniStatLabelSuccess]}>
                    {t.todayReceived}
                  </Text>
                </View>
                <Text style={[styles.miniStatVal, styles.miniStatValSuccess]}>
                  ₹{todayCollectionAmt.toLocaleString('en-IN')}
                </Text>
                <Text style={[styles.miniStatSub, styles.miniStatSubSuccess]}>
                  {t.paymentsCount.replace('{count}', todayPayments.length.toString())}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <View style={{ paddingHorizontal: 16, marginTop: 14, gap: 10 }}>
          <TouchableOpacity
            style={styles.voiceBannerBtn}
            onPress={() => openVoiceModal()}
          >
            <View style={styles.voiceBannerIcon}>
              <Mic size={19} color="#ffffff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.voiceBannerTitle}>{t.voiceEntryBtn}</Text>
              <Text style={styles.voiceBannerSub}>{t.voiceEntrySub}</Text>
            </View>
            <ArrowRight size={18} color={theme.colors.primary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.todayBannerBtn}
            onPress={() => {
              setTodayFilter('ALL');
              setShowTodayModal(true);
            }}
          >
            <View style={styles.todayBannerIcon}>
              <Calendar size={18} color={theme.colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.todayBannerTitle}>
                {t.viewTodayTransactions.replace('{count}', totalTodayCount.toString())}
              </Text>
              <Text style={styles.todayBannerSub}>{t.todayTxSub}</Text>
            </View>
            <ArrowRight size={18} color={theme.colors.primary} />
          </TouchableOpacity>
        </View>

        {/* Daily Quick Actions */}
        <View style={styles.section}>
          <Text style={styles.sectionHeader}>{t.quickActions}</Text>
          <View style={styles.quickGrid}>
            <TouchableOpacity style={styles.quickCard} onPress={() => router.push('/(tabs)/entry')}>
              <View style={[styles.quickIconWrap, { backgroundColor: '#ccfbf1' }]}>
                <Plus size={22} color="#0f766e" />
              </View>
              <Text style={styles.quickTitle}>{t.addEntry}</Text>
              <Text style={styles.quickSub}>{t.quickAddEntrySub}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.quickCard}
              onPress={() => router.push('/(tabs)/payment')}
            >
              <View style={[styles.quickIconWrap, { backgroundColor: '#dbeafe' }]}>
                <IndianRupee size={22} color="#1d4ed8" />
              </View>
              <Text style={styles.quickTitle}>{t.receivePayment}</Text>
              <Text style={styles.quickSub}>{t.quickPaySub}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.quickCard}
              onPress={() => router.push('/(tabs)/farmers')}
            >
              <View style={[styles.quickIconWrap, { backgroundColor: '#ede9fe' }]}>
                <BookOpen size={22} color="#7c3aed" />
              </View>
              <Text style={styles.quickTitle}>{t.viewLedger}</Text>
              <Text style={styles.quickSub}>{t.quickLedgerSub}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.quickCard}
              onPress={() => router.push('/(tabs)/settings')}
            >
              <View style={[styles.quickIconWrap, { backgroundColor: '#fef3c7' }]}>
                <FileText size={22} color="#b45309" />
              </View>
              <Text style={styles.quickTitle}>{t.settings}</Text>
              <Text style={styles.quickSub}>{t.quickSettingsSub}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Top Pending Farmers */}
        <View style={styles.section}>
          <View style={styles.sectionTitleRow}>
            <View>
              <Text style={styles.sectionHeader}>{t.pendingFarmers}</Text>
              <Text style={styles.sectionHeaderDesc}>{t.highestDueFirst}</Text>
            </View>
            <TouchableOpacity onPress={() => router.push('/(tabs)/farmers')}>
              <Text style={styles.viewAllText}>
                {t.viewAll} <ArrowRight size={12} color={theme.colors.primary} />
              </Text>
            </TouchableOpacity>
          </View>

          {farmers.length === 0 ? (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIconWrap}>
                <Users size={32} color="#94a3b8" />
              </View>
              <Text style={styles.emptyTitle}>{t.noFarmersYet}</Text>
              <Text style={styles.emptyDesc}>{t.addFirstFarmer}</Text>
              <TouchableOpacity
                style={styles.emptyBtn}
                onPress={() => router.push('/(tabs)/farmers')}
              >
                <Text style={styles.emptyBtnText}>{t.addFarmerNow}</Text>
              </TouchableOpacity>
            </View>
          ) : mobileTopDebtors.length === 0 ? (
            <View style={styles.cleanSlateCard}>
              <CheckCircle2 size={44} color={theme.colors.success} style={{ marginBottom: 12 }} />
              <Text style={styles.cleanSlateTitle}>{t.allCleared}</Text>
              <Text style={styles.cleanSlateDesc}>{t.noDuesLeft}</Text>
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
                        <Text style={styles.debtorName}>
                          {localizeDisplayText(farmer.name, language)}
                        </Text>
                        <Text style={styles.debtorVillage}>
                          📍{' '}
                          {farmer.villageName
                            ? localizeDisplayText(farmer.villageName, language)
                            : t.unknownVillage}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.debtorRight}>
                      <Text style={styles.debtorRightLabel}>{t.dueLabel}</Text>
                      <Text style={styles.debtorAmount}>
                        ₹{farmer.pending.toLocaleString('en-IN')}
                      </Text>
                      {isHighest && (
                        <View style={styles.badgeDanger}>
                          <Text style={styles.badgeDangerText}>{t.highestBadge}</Text>
                        </View>
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>

        <View style={styles.walletCard}>
          <View>
            <Text style={styles.walletLabel}>{t.totalWorkDone}</Text>
            <Text style={styles.walletVal}>₹{totalBilled.toLocaleString('en-IN')}</Text>
            <Text style={styles.walletSub}>
              {t.servicesGiven.replace('{count}', entries.length.toString())}
            </Text>
          </View>
          <View style={styles.walletIconWrap}>
            <Wallet size={28} color="#ffffff" />
          </View>
        </View>
      </ScrollView>
      {renderTodayTransactionsModal()}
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
    color: 'rgba(204,251,241,0.8)',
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
    fontSize: 14,
    fontWeight: '900',
    color: '#0f172a',
  },
  quickSub: {
    fontSize: 11,
    color: '#64748b',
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
    color: '#64748b',
    marginTop: 4,
    marginBottom: 16,
    textAlign: 'center',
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
    color: '#64748b',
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
    color: 'rgba(204,251,241,0.8)',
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
  todayBannerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#ffffff',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#99f6e4',
    padding: 14,
  },
  todayBannerIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#f0fdf4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayBannerTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0f172a',
  },
  todayBannerSub: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
    marginTop: 2,
  },
  todayModalBg: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.55)',
    justifyContent: 'flex-end',
  },
  todayModalBgTablet: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  todayModalSheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 20,
    maxHeight: '85%',
  },
  todayModalSheetTablet: {
    borderRadius: 26,
    width: '100%',
    maxWidth: 640,
    maxHeight: '82%',
  },
  todayModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  todayModalTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0f172a',
  },
  todayModalSub: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
    marginTop: 2,
  },
  todayModalClose: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  todaySummaryStrip: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  todaySummaryBox: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  todaySummaryLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
  },
  todaySummaryVal: {
    fontSize: 18,
    fontWeight: '900',
    marginTop: 3,
  },
  todaySummaryCount: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
    marginTop: 2,
  },
  todayFilterRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  todayFilterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    backgroundColor: '#f1f5f9',
  },
  todayFilterChipActive: {
    backgroundColor: theme.colors.primary,
  },
  todayFilterText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  todayFilterTextActive: {
    color: '#ffffff',
  },
  todayEmptyBox: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  todayTxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  todayTxNote: {
    fontSize: 11,
    fontStyle: 'italic',
    color: '#64748b',
    marginTop: 2,
  },
  todayTxVillage: {
    fontSize: 10,
    color: '#64748b',
    fontWeight: '600',
    marginTop: 2,
  },
  tabletVoiceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#f0fdf4',
    borderWidth: 1.5,
    borderColor: theme.colors.primary,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 14,
  },
  tabletVoiceBtnText: {
    color: theme.colors.primary,
    fontSize: 13,
    fontWeight: '800',
  },
  voiceBannerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#f0fdf4',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: theme.colors.primary,
    padding: 14,
  },
  voiceBannerIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceBannerTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: theme.colors.primaryDark,
  },
  voiceBannerSub: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '600',
    marginTop: 2,
  },
});

export { Dashboard };
