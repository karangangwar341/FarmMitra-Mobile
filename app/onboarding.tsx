import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  Modal,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useLedgerStore, ServiceRateConfig } from '../lib/store';
import { translations } from '../lib/translations';
import { theme } from '../lib/theme';
import { useResponsiveLayout } from '../lib/responsive';
import {
  Droplet,
  Wrench,
  ShieldAlert,
  Spade,
  Users,
  Check,
  ArrowRight,
  CloudDownload,
  X,
} from 'lucide-react-native';

const SERVICES_METADATA = [
  { name: 'water', key: 'water', icon: Droplet },
  { name: 'tractor', key: 'tractor', icon: Wrench },
  { name: 'spray', key: 'spray', icon: ShieldAlert },
  { name: 'seeds', key: 'seeds', icon: Spade },
  { name: 'labor', key: 'labor', icon: Users },
];

export default function Onboarding() {
  const router = useRouter();
  const { isTablet } = useResponsiveLayout();
  const {
    language,
    setLanguage,
    activeRates,
    completeOnboarding,
    restoreCloudAccountByPhone,
    checkCloudPhone,
    resetCloudBackupPin,
    isOnboarded,
    isInitialized,
  } = useLedgerStore();

  const [step, setStep] = useState(1);
  const [selectedServices, setSelectedServices] = useState<string[]>(['water', 'tractor']);
  const [rates, setRates] = useState<ServiceRateConfig[]>(activeRates);
  const [operatorName, setOperatorName] = useState('');
  const [businessName, setBusinessName] = useState('');

  // Optional Cloud Restore Modal (for reinstall or moving from another phone)
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [restorePhone, setRestorePhone] = useState('');
  const [restorePin, setRestorePin] = useState('');
  const [restoreLoading, setRestoreLoading] = useState(false);
  const [restoreError, setRestoreError] = useState('');
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotQuestion, setForgotQuestion] = useState('');
  const [forgotAnswer, setForgotAnswer] = useState('');
  const [forgotNewPin, setForgotNewPin] = useState('');

  const t = translations[language];

  useEffect(() => {
    if (isInitialized && isOnboarded) {
      router.replace('/(tabs)');
    }
  }, [isInitialized, isOnboarded]);

  const handleLanguageSelect = async (lang: 'english' | 'hindi' | 'hinglish') => {
    await setLanguage(lang);
    setStep(2);
  };

  const handleToggleService = (name: string) => {
    setSelectedServices((prev) => {
      if (prev.includes(name)) {
        if (prev.length === 1) return prev;
        return prev.filter((s) => s !== name);
      }
      return [...prev, name];
    });
  };

  const handleRateChange = (serviceName: string, delta: number) => {
    setRates((prev) =>
      prev.map((r) => {
        if (r.name === serviceName) {
          return { ...r, rate: Math.max(0, r.rate + delta) };
        }
        return r;
      })
    );
  };

  const handleOnboardingComplete = async () => {
    const finalRates = rates.filter((r) => selectedServices.includes(r.name));
    await completeOnboarding({
      language,
      rates: finalRates,
      name: operatorName,
      businessName,
    });
    router.replace('/(tabs)');
  };

  const handleOpenForgot = async () => {
    if (restorePhone.replace(/\D/g, '').length < 10) {
      setRestoreError('Enter your 10-digit mobile number first.');
      return;
    }
    setRestoreError('');
    setRestoreLoading(true);
    const check = await checkCloudPhone(restorePhone);
    setRestoreLoading(false);
    if (!check.ok || !check.exists) {
      setRestoreError(check.error || 'No cloud backup found for this mobile number.');
      return;
    }
    setForgotQuestion(check.securityQuestion || 'Security Question');
    setForgotMode(true);
  };

  const handleRestoreSubmit = async () => {
    if (forgotMode) {
      if (!forgotAnswer.trim() || forgotNewPin.trim().length !== 4) {
        setRestoreError('Enter your security answer and a new 4-digit PIN.');
        return;
      }
      setRestoreError('');
      setRestoreLoading(true);
      const resetRes = await resetCloudBackupPin(restorePhone, forgotAnswer, forgotNewPin);
      if (!resetRes.ok) {
        setRestoreLoading(false);
        setRestoreError(resetRes.error || 'Security answer did not match.');
        return;
      }
      const res = await restoreCloudAccountByPhone(restorePhone, forgotNewPin);
      setRestoreLoading(false);
      if (res.ok) {
        setShowRestoreModal(false);
        Alert.alert('Backup Restored', 'PIN reset & your ledger data has been restored!');
        router.replace('/(tabs)');
      } else {
        setRestoreError(res.error || 'Could not restore backup.');
      }
      return;
    }

    if (restorePhone.replace(/\D/g, '').length < 10 || restorePin.trim().length !== 4) {
      setRestoreError('Enter 10-digit mobile number and 4-digit Backup PIN.');
      return;
    }
    setRestoreError('');
    setRestoreLoading(true);
    const res = await restoreCloudAccountByPhone(restorePhone, restorePin);
    setRestoreLoading(false);
    if (res.ok) {
      setShowRestoreModal(false);
      Alert.alert('Backup Restored', 'Your ledger data has been restored to this device!');
      router.replace('/(tabs)');
    } else {
      setRestoreError(res.error || 'Could not restore backup.');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={[styles.scrollWrap, isTablet && styles.scrollWrapTablet]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.shell, isTablet && styles.shellTablet]}>
          <View style={styles.header}>
            <Text style={styles.brandTitle}>🌾 FarmMitra</Text>
            <Text style={styles.brandSubtitle}>{t.onboardingSub}</Text>
            <View style={styles.stepIndicatorRow}>
              {[1, 2, 3].map((s) => (
                <View
                  key={s}
                  style={[styles.stepDot, step >= s && styles.stepDotActive]}
                />
              ))}
            </View>
          </View>

          <View style={styles.content}>
            {step === 1 && (
              <View style={styles.stepContainer}>
                <Text style={styles.stepTitle}>Select Language / भाषा चुनें</Text>

                <View style={isTablet ? styles.tabletGrid : undefined}>
                  <TouchableOpacity
                    style={[
                      styles.langBtn,
                      isTablet && styles.langBtnTablet,
                      language === 'hinglish' && styles.langBtnActive,
                    ]}
                    onPress={() => handleLanguageSelect('hinglish')}
                  >
                    <Text style={styles.langName}>Hinglish (Mix)</Text>
                    <Text style={styles.langSample}>"Nayi Entry Karein", "Paisa Mila"</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.langBtn,
                      isTablet && styles.langBtnTablet,
                      language === 'hindi' && styles.langBtnActive,
                    ]}
                    onPress={() => handleLanguageSelect('hindi')}
                  >
                    <Text style={styles.langName}>हिन्दी (Hindi)</Text>
                    <Text style={styles.langSample}>"नई एंट्री जोड़ें", "पैसे मिले"</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.langBtn,
                      isTablet && styles.langBtnTablet,
                      language === 'english' && styles.langBtnActive,
                    ]}
                    onPress={() => handleLanguageSelect('english')}
                  >
                    <Text style={styles.langName}>English</Text>
                    <Text style={styles.langSample}>"Add Service Entry", "Receive Payment"</Text>
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  style={styles.restoreLinkBtn}
                  onPress={() => {
                    setForgotMode(false);
                    setRestoreError('');
                    setShowRestoreModal(true);
                  }}
                >
                  <CloudDownload size={15} color={theme.colors.primary} />
                  <Text style={styles.restoreLinkText}>
                    Reinstalled? Restore Cloud Backup (Optional)
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {step === 2 && (
              <View style={styles.stepContainer}>
                <Text style={styles.stepTitle}>
                  {language === 'english' ? 'What do you offer?' : 'Aap kya kaam karte hain?'}
                </Text>
                <Text style={styles.stepSub}>
                  Select all service tasks you provide to farmers.
                </Text>

                <View style={isTablet ? styles.servicesGridTablet : undefined}>
                  {SERVICES_METADATA.map((service) => {
                    const Icon = service.icon;
                    const isChecked = selectedServices.includes(service.name);
                    const localizedName = t[service.key as keyof typeof t] || service.name;

                    return (
                      <TouchableOpacity
                        key={service.name}
                        style={[
                          styles.serviceCard,
                          isTablet && styles.serviceCardTablet,
                          isChecked && styles.serviceCardActive,
                        ]}
                        onPress={() => handleToggleService(service.name)}
                      >
                        <View style={styles.serviceLeft}>
                          <View
                            style={[
                              styles.serviceIconWrap,
                              isChecked && styles.serviceIconWrapActive,
                            ]}
                          >
                            <Icon size={20} color={isChecked ? '#ffffff' : '#94a3b8'} />
                          </View>
                          <Text style={styles.serviceName}>{localizedName}</Text>
                        </View>
                        <View
                          style={[styles.checkCircle, isChecked && styles.checkCircleActive]}
                        >
                          {isChecked && <Check size={14} color="#ffffff" />}
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {step === 3 && (
              <View style={styles.stepContainer}>
                <Text style={styles.stepTitle}>{t.setupRates}</Text>
                <Text style={styles.stepSub}>
                  Adjust default rate per Bigha and optionally name your ledger. No login needed!
                </Text>

                <View style={isTablet ? styles.twoColStep3 : undefined}>
                  <View style={isTablet ? { flex: 1 } : undefined}>
                    {rates
                      .filter((r) => selectedServices.includes(r.name))
                      .map((item) => {
                        const localizedName = t[item.name as keyof typeof t] || item.name;
                        return (
                          <View key={item.name} style={styles.rateRow}>
                            <View>
                              <Text style={styles.rateLabel}>{localizedName}</Text>
                              <Text style={styles.rateSub}>Rate per Bigha</Text>
                            </View>
                            <View style={styles.rateActions}>
                              <TouchableOpacity
                                style={styles.qtyBtn}
                                onPress={() => handleRateChange(item.name, -50)}
                              >
                                <Text style={styles.qtyText}>-</Text>
                              </TouchableOpacity>
                              <Text style={styles.rateVal}>₹{item.rate}</Text>
                              <TouchableOpacity
                                style={styles.qtyBtn}
                                onPress={() => handleRateChange(item.name, 50)}
                              >
                                <Text style={styles.qtyText}>+</Text>
                              </TouchableOpacity>
                            </View>
                          </View>
                        );
                      })}
                  </View>

                  <View style={[styles.profileBox, isTablet && { flex: 0.9 }]}>
                    <Text style={styles.profileBoxTitle}>
                      {language === 'hindi' ? 'खाता विवरण (वैकल्पिक)' : 'Ledger Details (Optional)'}
                    </Text>

                    <Text style={styles.fieldLabel}>
                      {language === 'hindi' ? 'व्यवसाय का नाम' : 'Business / Khata Name'}
                    </Text>
                    <TextInput
                      value={businessName}
                      onChangeText={setBusinessName}
                      placeholder={
                        language === 'hindi'
                          ? 'उदा: रामू कृषि सेवा'
                          : 'e.g. Ramu Agri Services'
                      }
                      placeholderTextColor="#94a3b8"
                      style={styles.input}
                    />

                    <Text style={styles.fieldLabel}>
                      {language === 'hindi' ? 'आपका नाम' : 'Your Name'}
                    </Text>
                    <TextInput
                      value={operatorName}
                      onChangeText={setOperatorName}
                      placeholder={
                        language === 'hindi' ? 'उदा: रामवीर सिंह' : 'e.g. Ramveer Singh'
                      }
                      placeholderTextColor="#94a3b8"
                      style={styles.input}
                    />
                  </View>
                </View>
              </View>
            )}
          </View>

          <View style={styles.footer}>
            {step > 1 ? (
              <View style={styles.actionRow}>
                <TouchableOpacity
                  style={styles.backBtn}
                  onPress={() => setStep((prev) => prev - 1)}
                >
                  <Text style={styles.backBtnText}>Back</Text>
                </TouchableOpacity>

                {step === 2 ? (
                  <TouchableOpacity style={styles.nextBtn} onPress={() => setStep(3)}>
                    <Text style={styles.nextBtnText}>Next</Text>
                    <ArrowRight size={16} color="#ffffff" style={styles.iconMargin} />
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={styles.nextBtn}
                    onPress={handleOnboardingComplete}
                  >
                    <Text style={styles.nextBtnText}>{t.getStarted}</Text>
                    <Check size={16} color="#ffffff" style={styles.iconMargin} />
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              <Text style={styles.footerInfo}>
                🛡️ Offline-First • Saved on Phone/Tablet • No Login Required
              </Text>
            )}
          </View>
        </View>
      </ScrollView>

      {/* Optional Cloud Restore Modal */}
      <Modal
        visible={showRestoreModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowRestoreModal(false)}
      >
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {forgotMode ? 'Reset Backup PIN' : 'Restore Cloud Backup'}
              </Text>
              <TouchableOpacity onPress={() => setShowRestoreModal(false)}>
                <X size={20} color="#64748b" />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalDesc}>
              {forgotMode
                ? `Security Question: ${forgotQuestion}`
                : 'Enter the mobile number and 4-digit Backup PIN you linked in Settings.'}
            </Text>
            {restoreError ? <Text style={styles.errorText}>{restoreError}</Text> : null}

            <TextInput
              value={restorePhone}
              onChangeText={(v) => setRestorePhone(v.replace(/\D/g, ''))}
              placeholder="10-digit Mobile Number"
              placeholderTextColor="#94a3b8"
              keyboardType="numeric"
              maxLength={10}
              editable={!forgotMode}
              style={styles.input}
            />

            {forgotMode ? (
              <>
                <TextInput
                  value={forgotAnswer}
                  onChangeText={setForgotAnswer}
                  placeholder="Security Answer"
                  placeholderTextColor="#94a3b8"
                  style={styles.input}
                />
                <TextInput
                  value={forgotNewPin}
                  onChangeText={(v) => setForgotNewPin(v.replace(/\D/g, ''))}
                  placeholder="New 4-digit Backup PIN"
                  placeholderTextColor="#94a3b8"
                  keyboardType="numeric"
                  maxLength={4}
                  secureTextEntry
                  style={styles.input}
                />
              </>
            ) : (
              <TextInput
                value={restorePin}
                onChangeText={(v) => setRestorePin(v.replace(/\D/g, ''))}
                placeholder="4-digit Backup PIN"
                placeholderTextColor="#94a3b8"
                keyboardType="numeric"
                maxLength={4}
                secureTextEntry
                style={styles.input}
              />
            )}

            <TouchableOpacity
              style={styles.modalSubmitBtn}
              onPress={handleRestoreSubmit}
              disabled={restoreLoading}
            >
              <Text style={styles.nextBtnText}>
                {restoreLoading
                  ? 'Please wait...'
                  : forgotMode
                    ? 'Reset PIN & Restore Data'
                    : 'Restore My Data'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.forgotLinkBtn}
              onPress={() => {
                if (forgotMode) {
                  setForgotMode(false);
                  setRestoreError('');
                } else {
                  handleOpenForgot();
                }
              }}
            >
              <Text style={styles.forgotLinkText}>
                {forgotMode ? 'Back to Backup PIN' : 'Forgot Backup PIN?'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f0fdf4',
  },
  scrollWrap: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingVertical: 16,
    justifyContent: 'center',
  },
  scrollWrapTablet: {
    alignItems: 'center',
    padding: 36,
  },
  shell: {
    width: '100%',
  },
  shellTablet: {
    maxWidth: 740,
    backgroundColor: '#ffffff',
    borderRadius: 28,
    padding: 32,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 5,
  },
  header: {
    alignItems: 'center',
    marginBottom: 20,
  },
  brandTitle: {
    fontSize: 30,
    fontWeight: '900',
    color: theme.colors.primary,
  },
  brandSubtitle: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 6,
    paddingHorizontal: 16,
  },
  stepIndicatorRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  stepDot: {
    width: 28,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#e2e8f0',
  },
  stepDotActive: {
    backgroundColor: theme.colors.primary,
  },
  content: {
    marginVertical: 10,
  },
  stepContainer: {
    width: '100%',
  },
  stepTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#1e293b',
    marginBottom: 6,
  },
  stepSub: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 16,
  },
  tabletGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  langBtn: {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    borderWidth: 2,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },
  langBtnTablet: {
    flex: 1,
    marginBottom: 0,
  },
  langBtnActive: {
    borderColor: theme.colors.primary,
    backgroundColor: '#f0fdf4',
  },
  langName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  langSample: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 4,
  },
  restoreLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 14,
    paddingVertical: 10,
  },
  restoreLinkText: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.primary,
  },
  servicesGridTablet: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  serviceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    borderWidth: 2,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },
  serviceCardTablet: {
    width: '48%',
    marginBottom: 0,
  },
  serviceCardActive: {
    borderColor: theme.colors.primary,
    backgroundColor: '#f0fdf4',
  },
  serviceLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  serviceIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  serviceIconWrapActive: {
    backgroundColor: theme.colors.primary,
  },
  serviceName: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#0f172a',
    textTransform: 'capitalize',
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircleActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  twoColStep3: {
    flexDirection: 'row',
    gap: 16,
    alignItems: 'flex-start',
  },
  rateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
  },
  rateLabel: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#1e293b',
    textTransform: 'capitalize',
  },
  rateSub: {
    fontSize: 10,
    color: '#94a3b8',
    marginTop: 2,
  },
  rateActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  qtyBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#475569',
  },
  rateVal: {
    width: 60,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '900',
    color: '#0f172a',
  },
  profileBox: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 18,
    padding: 14,
    gap: 8,
    marginTop: 4,
  },
  profileBoxTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
    marginTop: 2,
  },
  input: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: '#0f172a',
  },
  footer: {
    paddingTop: 16,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 12,
  },
  backBtn: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderColor: '#cbd5e1',
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
  },
  backBtnText: {
    fontWeight: 'bold',
    color: '#475569',
  },
  nextBtn: {
    flex: 2,
    backgroundColor: theme.colors.primary,
    borderRadius: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSubmitBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextBtnText: {
    fontWeight: 'bold',
    color: '#ffffff',
  },
  iconMargin: {
    marginLeft: 6,
  },
  footerInfo: {
    textAlign: 'center',
    fontSize: 12,
    color: '#64748b',
    marginVertical: 10,
    fontWeight: '600',
  },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#ffffff',
    borderRadius: 22,
    padding: 20,
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#0f172a',
  },
  modalDesc: {
    fontSize: 12,
    color: '#64748b',
    lineHeight: 17,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#dc2626',
  },
  forgotLinkBtn: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  forgotLinkText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.primary,
  },
});
