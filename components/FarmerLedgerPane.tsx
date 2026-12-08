import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Linking,
  Alert,
  Modal,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useLedgerStore } from '../lib/store';
import { translations } from '../lib/translations';
import { theme } from '../lib/theme';
import { useResponsiveLayout } from '../lib/responsive';
import {
  ArrowLeft,
  MapPin,
  Phone as PhoneIcon,
  MessageSquare,
  Share2,
  Check,
  Clock,
  X,
  Plus,
  IndianRupee,
} from 'lucide-react-native';

interface FarmerLedgerPaneProps {
  farmerId?: string;
  isEmbedded?: boolean;
  onBack?: () => void;
}

export default function FarmerLedgerPane({
  farmerId,
  isEmbedded = false,
  onBack,
}: FarmerLedgerPaneProps) {
  const router = useRouter();
  const { isTablet } = useResponsiveLayout();
  const [selectedTx, setSelectedTx] = useState<any>(null);
  const [filterType, setFilterType] = useState<'ALL' | 'ENTRY' | 'PAYMENT'>('ALL');

  const { farmers, entries, payments, language } = useLedgerStore();
  const t = translations[language];

  const farmer = farmers.find((f) => f.id === farmerId);

  const getStatusLabel = (status: string) => {
    const cleanStatus = (status || '').toUpperCase();
    if (cleanStatus === 'PAID') {
      return language === 'hindi' ? 'चुक्ता' : 'Paid';
    }
    if (cleanStatus === 'PARTIAL') {
      return language === 'hindi' ? 'आंशिक' : 'Partial';
    }
    if (cleanStatus === 'RECEIVED') {
      return language === 'hindi' ? 'प्राप्त' : 'Received';
    }
    return language === 'hindi' ? 'बकाया' : 'Pending';
  };

  const farmerEntries = useMemo(
    () => (farmerId ? entries.filter((e) => e.farmerId === farmerId) : []),
    [entries, farmerId]
  );
  const farmerPayments = useMemo(
    () => (farmerId ? payments.filter((p) => p.farmerId === farmerId) : []),
    [payments, farmerId]
  );

  const combinedTimeline = useMemo(() => {
    const list = [
      ...farmerEntries.map((e) => ({ ...e, type: 'ENTRY' as const })),
      ...farmerPayments.map((p) => ({ ...p, type: 'PAYMENT' as const })),
    ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    if (filterType === 'ALL') return list;
    return list.filter((item) => item.type === filterType);
  }, [farmerEntries, farmerPayments, filterType]);

  if (!farmer) {
    return (
      <View style={styles.emptyPaneContainer}>
        <Text style={styles.emptyPaneIcon}>📒</Text>
        <Text style={styles.emptyPaneTitle}>
          {language === 'hindi'
            ? 'बही-खाता देखने के लिए किसान चुनें'
            : language === 'hinglish'
              ? 'Bahi Khata dekhne ke liye Kisan chunein'
              : 'Select a farmer to view their ledger'}
        </Text>
        <Text style={styles.emptyPaneDesc}>
          {language === 'hindi'
            ? 'बाईं ओर से किसी भी किसान पर टैप करें।'
            : 'Tap any farmer on the left list to view entries, payments, and WhatsApp reminders.'}
        </Text>
      </View>
    );
  }

  const totalCharge = farmerEntries.reduce((sum, e) => sum + e.totalAmount, 0);
  const totalPaid = farmerPayments.reduce((sum, p) => sum + p.amount, 0);
  const totalPending = farmerEntries.reduce((sum, e) => sum + e.remainingAmount, 0);
  const totalUnallocated = farmerPayments.reduce((sum, p) => sum + p.remainingAmount, 0);
  const netBalance = totalPending - totalUnallocated;
  const pendingAmount = netBalance > 0 ? netBalance : 0;
  const advanceAmount = netBalance < 0 ? Math.abs(netBalance) : 0;

  const lastPayment =
    farmerPayments.length > 0
      ? new Date(
          [...farmerPayments].sort(
            (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
          )[0].date
        ).toLocaleDateString('en-IN')
      : 'N/A';

  const handleSendReminder = (type: 'reminder' | 'ledger') => {
    let messageText = '';
    if (type === 'reminder') {
      messageText = t.whatsappRemindText
        .replace('{farmer}', farmer.name)
        .replace('{amount}', pendingAmount.toString());
    } else {
      messageText = t.whatsappLedgerText
        .replace('{farmer}', farmer.name)
        .replace('{pending}', pendingAmount.toString())
        .replace('{paid}', totalPaid.toString())
        .replace('{date}', lastPayment);
    }

    const phoneStr = farmer.phone ? farmer.phone.trim() : '';
    const cleanPhone = phoneStr.replace(/\D/g, '');
    const formattedPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const whatsappUrl = formattedPhone
      ? `https://wa.me/${formattedPhone}?text=${encodeURIComponent(messageText)}`
      : `https://wa.me/?text=${encodeURIComponent(messageText)}`;

    Linking.openURL(whatsappUrl).catch(() => {
      Alert.alert('Error', 'Cannot open WhatsApp link on this device.');
    });
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <View style={styles.headerLeft}>
            {!isEmbedded && (
              <TouchableOpacity
                onPress={() => (onBack ? onBack() : router.push('/(tabs)/farmers'))}
                style={styles.backBtn}
              >
                <ArrowLeft size={20} color="#475569" />
              </TouchableOpacity>
            )}

            <View style={styles.avatarCircle}>
              <Text style={styles.avatarLetter}>{farmer.name.charAt(0)}</Text>
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.farmerName} numberOfLines={1}>
                {farmer.name}
              </Text>
              <View style={styles.metaRow}>
                <View style={styles.metaCol}>
                  <MapPin size={11} color="#94a3b8" />
                  <Text style={styles.metaText}>{farmer.villageName || 'अज्ञात'}</Text>
                </View>
                {farmer.phone ? (
                  <View style={styles.metaCol}>
                    <PhoneIcon size={11} color="#94a3b8" />
                    <Text style={styles.metaText}>{farmer.phone}</Text>
                  </View>
                ) : null}
              </View>
            </View>
          </View>

          {/* Direct Quick Actions on Tablet / Header */}
          <View style={styles.headerQuickActions}>
            <TouchableOpacity
              style={styles.quickEntryBtn}
              onPress={() =>
                router.push({
                  pathname: '/(tabs)/entry',
                  params: { farmerId: farmer.id },
                })
              }
            >
              <Plus size={15} color="#ffffff" />
              <Text style={styles.quickEntryBtnText}>
                {language === 'english' ? 'Entry' : 'एंट्री'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.quickPayBtn}
              onPress={() =>
                router.push({
                  pathname: '/(tabs)/payment',
                  params: { farmerId: farmer.id },
                })
              }
            >
              <IndianRupee size={15} color={theme.colors.primary} />
              <Text style={styles.quickPayBtnText}>
                {language === 'english' ? 'Pay' : 'भुगतान'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {farmer.notes ? <Text style={styles.notesText}>📝 {farmer.notes}</Text> : null}

        {/* Filter Pills */}
        <View style={styles.filterRow}>
          {[
            { key: 'ALL', label: language === 'hindi' ? 'सभी' : 'All', count: farmerEntries.length + farmerPayments.length },
            { key: 'ENTRY', label: language === 'hindi' ? 'सेवाएं' : 'Services', count: farmerEntries.length },
            { key: 'PAYMENT', label: language === 'hindi' ? 'भुगतान' : 'Payments', count: farmerPayments.length },
          ].map((tab) => {
            const active = filterType === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[styles.filterPill, active && styles.filterPillActive]}
                onPress={() => setFilterType(tab.key as any)}
              >
                <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                  {tab.label} ({tab.count})
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Timeline List */}
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          !isEmbedded && styles.scrollWithStickyBottom,
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.sectionHeading}>
          {language === 'hindi'
            ? 'बही खाता डायरी'
            : language === 'hinglish'
              ? 'Bahi Khata Diary'
              : 'Diary Timeline'}
        </Text>

        {combinedTimeline.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyIconText}>📝</Text>
            <Text style={styles.emptyTitle}>
              {language === 'hindi'
                ? 'कोई एंट्री नहीं है।'
                : language === 'hinglish'
                  ? 'Koi entry nahi hai.'
                  : 'No entries found.'}
            </Text>
            <Text style={styles.emptyDesc}>
              {language === 'hindi'
                ? 'ऊपर "+ एंट्री" बटन दबाकर नया काम जोड़ें।'
                : 'Tap "+ Entry" above to add the first service record.'}
            </Text>
          </View>
        ) : (
          combinedTimeline.map((item) => {
            const isEntry = item.type === 'ENTRY';
            const formattedDate = new Date(item.date).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            });

            return (
              <TouchableOpacity
                key={item.id}
                onPress={() => setSelectedTx(item)}
                style={[
                  styles.timelineCard,
                  isEntry ? styles.timelineCardEntry : styles.timelineCardPayment,
                ]}
              >
                <View
                  style={[
                    styles.indicatorBar,
                    { backgroundColor: isEntry ? theme.colors.danger : theme.colors.success },
                  ]}
                />

                <View style={styles.timelineLeft}>
                  <Text style={styles.timelineDate}>{formattedDate}</Text>

                  {isEntry ? (
                    <>
                      <Text style={styles.timelineTitle}>
                        {t[item.serviceName as keyof typeof t] || item.serviceName}
                      </Text>

                      <View style={styles.timelineMeta}>
                        <Text style={styles.timelineMetaText}>
                          {language === 'hindi' ? 'फसल' : 'Crop'}:{' '}
                          {t[item.cropName as keyof typeof t] || item.cropName}
                        </Text>
                        <Text style={styles.timelineMetaDivider}>•</Text>
                        <Text style={styles.timelineMetaText}>
                          {item.area} {language === 'hindi' ? 'बीघा' : 'Bigha'}
                        </Text>
                      </View>

                      {item.notes ? (
                        <Text style={styles.timelineNotes}>"{item.notes}"</Text>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <Text style={styles.timelineTitlePayment}>{t.receivePayment}</Text>
                      <View style={styles.timelineMeta}>
                        <Text style={styles.timelineMetaText}>
                          {language === 'hindi' ? 'भुगतान' : 'Method'}:{' '}
                          {t[item.method?.toLowerCase() as keyof typeof t] || item.method}
                        </Text>
                      </View>
                      {item.notes ? (
                        <Text style={styles.timelineNotes}>"{item.notes}"</Text>
                      ) : null}
                    </>
                  )}
                </View>

                <View style={styles.timelineRight}>
                  {isEntry ? (
                    <View style={styles.alignEnd}>
                      <Text style={styles.amountTextEntry}>₹{item.totalAmount}</Text>
                      <View
                        style={[
                          styles.badge,
                          item.status === 'PAID'
                            ? styles.badgePaid
                            : item.status === 'PARTIAL'
                              ? styles.badgePartial
                              : styles.badgePending,
                        ]}
                      >
                        {item.status === 'PAID' ? <Check size={8} color="#16a34a" /> : null}
                        {item.status === 'PARTIAL' ? <Clock size={8} color="#d97706" /> : null}
                        <Text
                          style={[
                            styles.badgeText,
                            item.status === 'PAID'
                              ? styles.badgeTextPaid
                              : item.status === 'PARTIAL'
                                ? styles.badgeTextPartial
                                : styles.badgeTextPending,
                          ]}
                        >
                          {getStatusLabel(item.status)}
                        </Text>
                      </View>
                      {item.status !== 'PAID' && item.remainingAmount < item.totalAmount ? (
                        <Text style={styles.baakiText}>
                          {language === 'hindi' ? 'बकाया' : 'Due'}: ₹{item.remainingAmount}
                        </Text>
                      ) : null}
                    </View>
                  ) : (
                    <View style={styles.alignEnd}>
                      <Text style={styles.amountTextPayment}>+ ₹{item.amount}</Text>
                      <View style={[styles.badge, styles.badgePaid]}>
                        <Text style={[styles.badgeText, styles.badgeTextPaid]}>
                          {language === 'hindi' ? 'जमा' : 'Collected'}
                        </Text>
                      </View>
                    </View>
                  )}
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

      {/* Bottom Summary & WhatsApp Reminders */}
      <View style={isEmbedded ? styles.embeddedBottom : styles.stickyBottom}>
        <View style={styles.metricsRow}>
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>
              {language === 'hindi' ? 'कुल कार्य' : 'Total Work'}
            </Text>
            <Text style={styles.metricVal}>₹{totalCharge.toLocaleString('en-IN')}</Text>
          </View>
          <View style={[styles.metricItem, styles.metricBorder]}>
            <Text style={styles.metricLabel}>{t.totalPaid}</Text>
            <Text style={[styles.metricVal, { color: theme.colors.success }]}>
              ₹{totalPaid.toLocaleString('en-IN')}
            </Text>
          </View>
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>{t.outstandingBalance}</Text>
            <Text
              style={[
                styles.metricVal,
                { color: advanceAmount > 0 ? theme.colors.success : theme.colors.danger },
              ]}
            >
              ₹{pendingAmount.toLocaleString('en-IN')}
            </Text>
          </View>
        </View>

        {advanceAmount > 0 ? (
          <View style={styles.clearCard}>
            <View style={styles.clearHeader}>
              <Check size={16} color="#16a34a" />
              <Text style={styles.clearTextHeading}>
                {language === 'hindi' ? 'सभी भुगतान चुकता हैं!' : 'All payments cleared!'}
              </Text>
            </View>
            <Text style={styles.advanceLabel}>
              किसान का अग्रिम (Advance): ₹{advanceAmount.toLocaleString('en-IN')}
            </Text>
          </View>
        ) : pendingAmount > 0 ? (
          <View style={styles.buttonsRow}>
            <TouchableOpacity
              style={styles.reminderBtn}
              onPress={() => handleSendReminder('reminder')}
            >
              <MessageSquare size={16} color="#ffffff" style={styles.btnIcon} />
              <Text style={styles.reminderBtnText}>{t.whatsappReminder}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.statementBtn}
              onPress={() => handleSendReminder('ledger')}
            >
              <Share2 size={16} color={theme.colors.success} style={styles.btnIcon} />
              <Text style={styles.statementText}>Share Statement</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.clearCard}>
            <View style={styles.clearHeader}>
              <Check size={16} color="#16a34a" />
              <Text style={styles.clearTextHeading}>
                {language === 'hindi'
                  ? 'सभी भुगतान चुकता हैं! कोई बकाया नहीं है।'
                  : 'All payments cleared! No outstanding dues.'}
              </Text>
            </View>
          </View>
        )}
      </View>

      {/* Transaction Details Modal */}
      <Modal
        visible={!!selectedTx}
        transparent
        animationType={isTablet ? 'fade' : 'slide'}
        onRequestClose={() => setSelectedTx(null)}
      >
        <View style={[styles.modalBg, isTablet && styles.modalBgTablet]}>
          {selectedTx ? (
            <View style={[styles.modalCard, isTablet && styles.modalCardTablet]}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {selectedTx.type === 'ENTRY'
                    ? language === 'hindi'
                      ? 'सेवा का विवरण'
                      : 'Service Entry Details'
                    : language === 'hindi'
                      ? 'भुगतान का विवरण'
                      : 'Payment Details'}
                </Text>
                <TouchableOpacity
                  style={styles.modalCloseBtn}
                  onPress={() => setSelectedTx(null)}
                >
                  <X size={18} color="#64748b" />
                </TouchableOpacity>
              </View>

              <View style={styles.modalDisplayPanel}>
                <Text style={styles.modalAmtLabel}>
                  {language === 'hindi' ? 'कुल राशि' : 'Amount'}
                </Text>
                <Text
                  style={[
                    styles.modalAmtVal,
                    selectedTx.type === 'ENTRY'
                      ? { color: theme.colors.danger }
                      : { color: theme.colors.success },
                  ]}
                >
                  ₹{selectedTx.type === 'ENTRY' ? selectedTx.totalAmount : selectedTx.amount}
                </Text>
                <View
                  style={[
                    styles.badge,
                    selectedTx.type === 'ENTRY' && selectedTx.status === 'PAID'
                      ? styles.badgePaid
                      : styles.badgePartial,
                    { paddingHorizontal: 12, paddingVertical: 4, marginTop: 10 },
                  ]}
                >
                  <Text
                    style={[
                      styles.badgeText,
                      selectedTx.type === 'ENTRY' && selectedTx.status === 'PAID'
                        ? styles.badgeTextPaid
                        : styles.badgeTextPartial,
                    ]}
                  >
                    {selectedTx.type === 'ENTRY'
                      ? getStatusLabel(selectedTx.status)
                      : getStatusLabel('RECEIVED')}
                  </Text>
                </View>
              </View>

              <View style={styles.detailsBlock}>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>
                    {language === 'hindi' ? 'किसान का नाम' : 'Farmer'}
                  </Text>
                  <Text style={styles.detailVal}>{farmer.name}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>
                    {language === 'hindi' ? 'तारीख' : 'Date'}
                  </Text>
                  <Text style={styles.detailVal}>
                    {new Date(selectedTx.date).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </Text>
                </View>

                {selectedTx.type === 'ENTRY' ? (
                  <>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>
                        {language === 'hindi' ? 'सेवा / काम' : 'Service'}
                      </Text>
                      <Text style={styles.detailVal}>
                        {t[selectedTx.serviceName as keyof typeof t] || selectedTx.serviceName}
                      </Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>
                        {language === 'hindi' ? 'फसल' : 'Crop'}
                      </Text>
                      <Text style={styles.detailVal}>
                        {t[selectedTx.cropName as keyof typeof t] || selectedTx.cropName}
                      </Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>
                        {language === 'hindi' ? 'रकबा' : 'Area'}
                      </Text>
                      <Text style={styles.detailVal}>
                        {selectedTx.area} {language === 'hindi' ? 'बीघा' : 'Bigha'}
                      </Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>
                        {language === 'hindi' ? 'दर प्रति बीघा' : 'Rate per Bigha'}
                      </Text>
                      <Text style={styles.detailVal}>₹{selectedTx.ratePerBigha}</Text>
                    </View>
                  </>
                ) : (
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>
                      {language === 'hindi' ? 'भुगतान प्रकार' : 'Method'}
                    </Text>
                    <Text style={styles.detailVal}>
                      {t[selectedTx.method?.toLowerCase() as keyof typeof t] ||
                        selectedTx.method}
                    </Text>
                  </View>
                )}

                <View style={styles.notesBlock}>
                  <Text style={styles.notesBlockTitle}>
                    {language === 'hindi' ? 'विशेष टिप्पणी' : 'Notes'}
                  </Text>
                  <Text style={styles.notesBlockDesc}>
                    {selectedTx.notes
                      ? `"${selectedTx.notes}"`
                      : language === 'hindi'
                        ? 'कोई नोट नहीं लिखा गया।'
                        : 'No notes written.'}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={styles.closeModalBtn}
                onPress={() => setSelectedTx(null)}
              >
                <Text style={styles.closeModalText}>
                  {language === 'hindi' ? 'वापस' : 'Close'}
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  emptyPaneContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    backgroundColor: '#f8fafc',
  },
  emptyPaneIcon: {
    fontSize: 48,
    marginBottom: 12,
  },
  emptyPaneTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#1e293b',
    textAlign: 'center',
  },
  emptyPaneDesc: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 6,
    maxWidth: 320,
  },
  header: {
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCircle: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '900',
  },
  farmerName: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0f172a',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 2,
  },
  metaCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  metaText: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
  },
  headerQuickActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  quickEntryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
  },
  quickEntryBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  quickPayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: theme.colors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
  },
  quickPayBtnText: {
    color: theme.colors.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  notesText: {
    marginTop: 10,
    fontSize: 12,
    backgroundColor: '#f8fafc',
    borderColor: '#e2e8f0',
    borderWidth: 1,
    padding: 8,
    borderRadius: 8,
    color: '#64748b',
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#f1f5f9',
  },
  filterPillActive: {
    backgroundColor: theme.colors.primary,
  },
  filterPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  filterPillTextActive: {
    color: '#ffffff',
  },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 20,
  },
  scrollWithStickyBottom: {
    paddingBottom: 210,
  },
  sectionHeading: {
    fontSize: 12,
    fontWeight: '800',
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 30,
    alignItems: 'center',
  },
  emptyIconText: {
    fontSize: 32,
    marginBottom: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#475569',
  },
  emptyDesc: {
    fontSize: 12,
    color: '#94a3b8',
    textAlign: 'center',
    marginTop: 4,
  },
  timelineCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 10,
    position: 'relative',
    overflow: 'hidden',
  },
  timelineCardEntry: {
    borderColor: '#fee2e2',
  },
  timelineCardPayment: {
    borderColor: '#dcfce7',
  },
  indicatorBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 6,
  },
  timelineLeft: {
    flex: 1,
    paddingLeft: 10,
  },
  timelineDate: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#94a3b8',
  },
  timelineTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: '#1e293b',
    marginTop: 4,
    textTransform: 'capitalize',
  },
  timelineTitlePayment: {
    fontSize: 14,
    fontWeight: '900',
    color: theme.colors.successDark,
    marginTop: 4,
  },
  timelineMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  timelineMetaText: {
    fontSize: 11,
    color: '#64748b',
    textTransform: 'capitalize',
  },
  timelineMetaDivider: {
    fontSize: 11,
    color: '#94a3b8',
  },
  timelineNotes: {
    fontSize: 11,
    color: '#64748b',
    fontStyle: 'italic',
    marginTop: 4,
  },
  timelineRight: {
    alignItems: 'flex-end',
  },
  alignEnd: {
    alignItems: 'flex-end',
  },
  amountTextEntry: {
    fontSize: 16,
    fontWeight: '900',
    color: theme.colors.danger,
  },
  amountTextPayment: {
    fontSize: 16,
    fontWeight: '900',
    color: theme.colors.success,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 10,
    marginTop: 6,
  },
  badgePaid: {
    backgroundColor: '#dcfce7',
  },
  badgePartial: {
    backgroundColor: '#fef3c7',
  },
  badgePending: {
    backgroundColor: '#fee2e2',
  },
  badgeText: {
    fontSize: 9,
    fontWeight: 'bold',
  },
  badgeTextPaid: {
    color: '#16a34a',
  },
  badgeTextPartial: {
    color: '#d97706',
  },
  badgeTextPending: {
    color: '#ef4444',
  },
  baakiText: {
    fontSize: 10,
    color: '#94a3b8',
    fontWeight: 'bold',
    marginTop: 4,
  },
  stickyBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#cbd5e1',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
  },
  embeddedBottom: {
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  metricItem: {
    flex: 1,
    alignItems: 'center',
  },
  metricBorder: {
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#e2e8f0',
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#94a3b8',
    textTransform: 'uppercase',
  },
  metricVal: {
    fontSize: 15,
    fontWeight: '900',
    color: '#334155',
    marginTop: 2,
  },
  clearCard: {
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  clearHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  clearTextHeading: {
    fontSize: 12,
    fontWeight: 'bold',
    color: theme.colors.successDark,
  },
  advanceLabel: {
    fontSize: 13,
    fontWeight: '900',
    color: theme.colors.successDark,
    marginTop: 4,
  },
  buttonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  reminderBtn: {
    flex: 1,
    backgroundColor: '#16a34a',
    borderRadius: 12,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reminderBtnText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 12,
  },
  statementBtn: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: '#16a34a',
    borderRadius: 12,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statementText: {
    color: '#16a34a',
    fontWeight: 'bold',
    fontSize: 12,
  },
  btnIcon: {
    marginRight: 6,
  },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalBgTablet: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '85%',
  },
  modalCardTablet: {
    width: '100%',
    maxWidth: 480,
    borderRadius: 24,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 12,
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0f172a',
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalDisplayPanel: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#f1f5f9',
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    marginBottom: 16,
  },
  modalAmtLabel: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#94a3b8',
    textTransform: 'uppercase',
  },
  modalAmtVal: {
    fontSize: 32,
    fontWeight: '900',
    marginTop: 4,
  },
  detailsBlock: {
    gap: 12,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  detailLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#94a3b8',
    textTransform: 'uppercase',
  },
  detailVal: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#334155',
    textTransform: 'capitalize',
  },
  notesBlock: {
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    paddingTop: 12,
    marginTop: 4,
  },
  notesBlockTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#94a3b8',
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  notesBlockDesc: {
    fontSize: 13,
    fontWeight: '500',
    color: '#475569',
    fontStyle: 'italic',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 10,
    borderRadius: 8,
  },
  closeModalBtn: {
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 16,
  },
  closeModalText: {
    fontWeight: 'bold',
    color: '#475569',
    fontSize: 13,
  },
});
