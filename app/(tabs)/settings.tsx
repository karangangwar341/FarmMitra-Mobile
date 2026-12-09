import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  Switch,
  Modal,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useLedgerStore, ServiceRateConfig } from '../../lib/store';
import { translations, Language } from '../../lib/translations';
import { theme } from '../../lib/theme';
import { useResponsiveLayout } from '../../lib/responsive';
import {
  ArrowLeft,
  Settings2,
  Database,
  Check,
  RefreshCw,
  Lock,
  ShieldCheck,
  User,
  CloudDownload,
  CloudUpload,
  X,
  HardDrive,
} from 'lucide-react-native';

const SECURITY_QUESTIONS = [
  "What is your mother's maiden name?",
  'What was your first school name?',
  'What is your birth city?',
  'What is your favorite crop?',
];

export default function Settings() {
  const router = useRouter();
  const { isSplitView } = useResponsiveLayout();
  const {
    currentUser,
    language,
    setLanguage,
    activeRates,
    updateRates,
    updateProfile,
    farmers,
    entries,
    payments,
    villages,
    isOffline,
    isSyncing,
    autoBackupEnabled,
    setAutoBackupEnabled,
    lastBackupAt,
    syncQueueLength,
    syncWithCloud,
    backupFullSnapshot,
    enablePin,
    disablePin,
    lockApp,
    checkCloudPhone,
    linkCloudBackupAccount,
    resetCloudBackupPin,
    restoreCloudAccountByPhone,
  } = useLedgerStore();

  const t = translations[language];

  const [rates, setRates] = useState<ServiceRateConfig[]>(activeRates);
  const [saveStatus, setSaveStatus] = useState('');
  const [syncStatus, setSyncStatus] = useState('');

  // Profile edit state
  const [editingProfile, setEditingProfile] = useState(false);
  const [nameInput, setNameInput] = useState(currentUser?.name || '');
  const [businessInput, setBusinessInput] = useState(currentUser?.businessName || '');
  const [phoneInput, setPhoneInput] = useState(currentUser?.phone || '');
  const [profileStatus, setProfileStatus] = useState('');

  // Optional PIN setup modal
  const [showPinModal, setShowPinModal] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [secQuestion, setSecQuestion] = useState(SECURITY_QUESTIONS[0]);
  const [secAnswer, setSecAnswer] = useState('');
  const [pinError, setPinError] = useState('');

  // Optional Cloud Restore modal
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [restorePhone, setRestorePhone] = useState('');
  const [restorePin, setRestorePin] = useState('');
  const [restoreError, setRestoreError] = useState('');
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreForgotMode, setRestoreForgotMode] = useState(false);
  const [restoreForgotQuestion, setRestoreForgotQuestion] = useState('');
  const [restoreForgotAnswer, setRestoreForgotAnswer] = useState('');
  const [restoreForgotNewPin, setRestoreForgotNewPin] = useState('');

  // Optional Link Cloud Backup Account modal (for reinstall / new phone recovery)
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [linkStep, setLinkStep] = useState<'phone' | 'create' | 'existing'>('phone');
  const [linkPhone, setLinkPhone] = useState('');
  const [linkPin, setLinkPin] = useState('');
  const [linkQuestion, setLinkQuestion] = useState(SECURITY_QUESTIONS[1]);
  const [linkAnswer, setLinkAnswer] = useState('');
  const [linkError, setLinkError] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);

  useEffect(() => {
    setRates(activeRates);
  }, [activeRates]);

  useEffect(() => {
    setNameInput(currentUser?.name || '');
    setBusinessInput(currentUser?.businessName || '');
    setPhoneInput(currentUser?.phone || '');
  }, [currentUser]);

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

  const handleSaveRates = async () => {
    try {
      await updateRates(rates);
      setSaveStatus('Rates saved on device!');
      setTimeout(() => setSaveStatus(''), 2500);
    } catch {
      setSaveStatus('Failed to save rates.');
    }
  };

  const handleSaveProfile = async () => {
    await updateProfile({
      name: nameInput,
      businessName: businessInput,
      phone: phoneInput,
    });
    setEditingProfile(false);
    setProfileStatus('Profile saved!');
    setTimeout(() => setProfileStatus(''), 2500);
  };

  const handleLanguageChange = async (lang: Language) => {
    await setLanguage(lang);
  };

  const handleManualSync = async () => {
    if (isOffline) {
      setSyncStatus('Offline: Data is safely stored on this device and will auto-backup online.');
      setTimeout(() => setSyncStatus(''), 3500);
      return;
    }

    setSyncStatus('Backing up to cloud...');
    const success = syncQueueLength > 0 ? await syncWithCloud() : await backupFullSnapshot();
    if (success) {
      setSyncStatus('Cloud backup completed successfully!');
    } else {
      setSyncStatus('Backup could not reach server. Local data is safe.');
    }
    setTimeout(() => setSyncStatus(''), 3500);
  };

  const handleTogglePin = async (nextVal: boolean) => {
    if (nextVal) {
      setPinError('');
      setNewPin('');
      setConfirmPin('');
      setSecAnswer('');
      setShowPinModal(true);
    } else {
      Alert.alert(
        'Turn Off PIN Lock?',
        'The app will open directly without asking for a PIN. All your data stays safe on this device.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Turn Off',
            onPress: async () => {
              await disablePin();
            },
          },
        ]
      );
    }
  };

  const handleSavePinSetup = async () => {
    if (newPin.length !== 4) {
      setPinError('Please enter a 4-digit PIN.');
      return;
    }
    if (newPin !== confirmPin) {
      setPinError('PINs do not match.');
      return;
    }
    await enablePin(newPin, secQuestion, secAnswer);
    setShowPinModal(false);
    Alert.alert('PIN Enabled', 'App Lock PIN is now active for future app launches.');
  };

  const handleCheckLinkPhone = async () => {
    const clean = linkPhone.replace(/\D/g, '');
    if (clean.length < 10) {
      setLinkError('Enter a valid 10-digit mobile number.');
      return;
    }
    setLinkError('');
    setLinkBusy(true);
    const res = await checkCloudPhone(clean);
    setLinkBusy(false);
    if (!res.ok) {
      setLinkError(res.error || 'Could not verify mobile number.');
      return;
    }
    setLinkPin('');
    setLinkAnswer('');
    setLinkStep(res.exists ? 'existing' : 'create');
  };

  const handleCompleteLinkAccount = async () => {
    if (linkPin.trim().length !== 4) {
      setLinkError('Enter a 4-digit Backup PIN.');
      return;
    }
    if (linkStep === 'create' && !linkAnswer.trim()) {
      setLinkError('Enter a recovery answer in case you forget your Backup PIN.');
      return;
    }
    setLinkError('');
    setLinkBusy(true);
    const res = await linkCloudBackupAccount({
      phone: linkPhone,
      pin: linkPin,
      securityQuestion: linkQuestion,
      securityAnswer: linkAnswer,
    });
    setLinkBusy(false);
    if (res.ok) {
      setShowLinkModal(false);
      Alert.alert(
        'Cloud Backup Linked!',
        res.mode === 'created'
          ? 'Your offline data is now backed up under this phone number. You can restore it anytime after reinstalling!'
          : 'Your device is now linked & merged with your cloud backup!'
      );
    } else {
      setLinkError(res.error || 'Could not link backup account.');
    }
  };

  const handleOpenRestoreForgot = async () => {
    if (restorePhone.replace(/\D/g, '').length < 10) {
      setRestoreError('Enter your 10-digit mobile number first.');
      return;
    }
    setRestoreError('');
    setRestoreBusy(true);
    const res = await checkCloudPhone(restorePhone);
    setRestoreBusy(false);
    if (!res.ok || !res.exists) {
      setRestoreError(res.error || 'No cloud backup found for this mobile number.');
      return;
    }
    setRestoreForgotQuestion(res.securityQuestion || 'Security Question');
    setRestoreForgotMode(true);
  };

  const handleRestoreBackup = async () => {
    if (restoreForgotMode) {
      if (!restoreForgotAnswer.trim() || restoreForgotNewPin.trim().length !== 4) {
        setRestoreError('Enter your security answer and new 4-digit Backup PIN.');
        return;
      }
      setRestoreError('');
      setRestoreBusy(true);
      const resetRes = await resetCloudBackupPin(
        restorePhone,
        restoreForgotAnswer,
        restoreForgotNewPin
      );
      if (!resetRes.ok) {
        setRestoreBusy(false);
        setRestoreError(resetRes.error || 'Security answer did not match.');
        return;
      }
      const res = await restoreCloudAccountByPhone(restorePhone, restoreForgotNewPin);
      setRestoreBusy(false);
      if (res.ok) {
        setShowRestoreModal(false);
        Alert.alert('Restored', 'Backup PIN reset & cloud data restored to this device.');
      } else {
        setRestoreError(res.error || 'Restore failed.');
      }
      return;
    }

    if (restorePhone.replace(/\D/g, '').length < 10 || restorePin.trim().length !== 4) {
      setRestoreError('Enter 10-digit phone and 4-digit Backup PIN.');
      return;
    }
    setRestoreError('');
    setRestoreBusy(true);
    const res = await restoreCloudAccountByPhone(restorePhone, restorePin);
    setRestoreBusy(false);
    if (res.ok) {
      setShowRestoreModal(false);
      Alert.alert('Restored', 'Cloud backup has been restored to this device.');
    } else {
      setRestoreError(res.error || 'Restore failed.');
    }
  };

  const renderProfileCard = () => (
    <View style={styles.card}>
      <View style={styles.sectionHeadingRow}>
        <View style={styles.sectionHeadingLeft}>
          <User size={15} color={theme.colors.primary} />
          <Text style={styles.sectionHeadingText}>Operator & Business Profile</Text>
        </View>
        <TouchableOpacity onPress={() => setEditingProfile(!editingProfile)}>
          <Text style={styles.editLinkText}>{editingProfile ? 'Cancel' : 'Edit'}</Text>
        </TouchableOpacity>
      </View>

      {profileStatus ? (
        <View style={styles.statusBanner}>
          <Text style={styles.statusBannerText}>{profileStatus}</Text>
        </View>
      ) : null}

      {editingProfile ? (
        <View style={styles.editProfileWrap}>
          <Text style={styles.inputLabel}>Business / Ledger Name</Text>
          <TextInput
            value={businessInput}
            onChangeText={setBusinessInput}
            placeholder="मेरा खेती खाता"
            placeholderTextColor="#94a3b8"
            style={styles.textInput}
          />
          <Text style={styles.inputLabel}>Operator Name</Text>
          <TextInput
            value={nameInput}
            onChangeText={setNameInput}
            placeholder="Mitra Operator"
            placeholderTextColor="#94a3b8"
            style={styles.textInput}
          />
          <Text style={styles.inputLabel}>Phone Number (Optional)</Text>
          <TextInput
            value={phoneInput}
            onChangeText={(v) => setPhoneInput(v.replace(/\D/g, ''))}
            placeholder="9876543210"
            placeholderTextColor="#94a3b8"
            keyboardType="numeric"
            maxLength={10}
            style={styles.textInput}
          />
          <TouchableOpacity style={styles.saveRatesBtn} onPress={handleSaveProfile}>
            <Check size={14} color="#ffffff" />
            <Text style={styles.saveRatesText}>Save Profile</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.profileRow}>
          <View style={styles.profileAvatar}>
            <Text style={styles.profileAvatarText}>
              {currentUser?.name ? currentUser.name.charAt(0).toUpperCase() : 'M'}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.profileName}>
              {currentUser?.businessName || 'मेरा खेती खाता'}
            </Text>
            <Text style={styles.profileSub}>
              {currentUser?.name || 'Mitra Operator'}
              {currentUser?.phone ? ` • 📞 ${currentUser.phone}` : ' • Offline Local Account'}
            </Text>
          </View>
        </View>
      )}
    </View>
  );

  const renderRatesCard = () => (
    <View style={styles.card}>
      <View style={styles.sectionHeadingWrap}>
        <Settings2 size={15} color={theme.colors.primary} />
        <Text style={styles.sectionHeadingText}>{t.ratesConfig}</Text>
      </View>

      {saveStatus ? (
        <View style={styles.statusBanner}>
          <Text style={styles.statusBannerText}>{saveStatus}</Text>
        </View>
      ) : null}

      <View style={styles.ratesList}>
        {rates.map((item) => {
          const localizedName = t[item.name as keyof typeof t] || item.name;
          return (
            <View key={item.name} style={styles.rateRow}>
              <Text style={styles.rateLabel}>{localizedName}</Text>

              <View style={styles.rateActions}>
                <TouchableOpacity
                  style={styles.miniQtyBtn}
                  onPress={() => handleRateChange(item.name, -50)}
                >
                  <Text style={styles.miniQtyText}>-</Text>
                </TouchableOpacity>
                <Text style={styles.rateValueText}>₹{item.rate}</Text>
                <TouchableOpacity
                  style={styles.miniQtyBtn}
                  onPress={() => handleRateChange(item.name, 50)}
                >
                  <Text style={styles.miniQtyText}>+</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })}
      </View>

      <TouchableOpacity style={styles.saveRatesBtn} onPress={handleSaveRates}>
        <Check size={14} color="#ffffff" />
        <Text style={styles.saveRatesText}>Save Custom Rates</Text>
      </TouchableOpacity>
    </View>
  );

  const renderLanguageCard = () => (
    <View style={styles.card}>
      <View style={styles.sectionHeadingWrap}>
        <Settings2 size={15} color={theme.colors.primary} />
        <Text style={styles.sectionHeadingText}>{t.chooseLanguage}</Text>
      </View>

      <View style={styles.languagesRow}>
        {[
          { code: 'english', label: 'English' },
          { code: 'hindi', label: 'हिन्दी' },
          { code: 'hinglish', label: 'Hinglish' },
        ].map((lang) => {
          const isSelected = language === lang.code;
          return (
            <TouchableOpacity
              key={lang.code}
              onPress={() => handleLanguageChange(lang.code as Language)}
              style={[styles.langChip, isSelected && styles.langChipActive]}
            >
              <Text style={[styles.langChipText, isSelected && styles.langChipTextActive]}>
                {lang.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );

  const renderBackupCard = () => (
    <View style={styles.card}>
      <View style={styles.sectionHeadingWrap}>
        <Database size={15} color={theme.colors.primary} />
        <Text style={styles.sectionHeadingText}>{t.backupSync}</Text>
      </View>

      {syncStatus ? (
        <View style={styles.statusBanner}>
          <Text style={styles.statusBannerText}>{syncStatus}</Text>
        </View>
      ) : null}

      <View style={styles.storageSummaryBox}>
        <HardDrive size={18} color={theme.colors.primary} />
        <View style={{ flex: 1 }}>
          <Text style={styles.storageSummaryTitle}>Stored Safely on This Device</Text>
          <Text style={styles.storageSummarySub}>
            {farmers.length} Farmers • {entries.length} Entries • {payments.length} Payments •{' '}
            {villages.length} Villages
          </Text>
        </View>
      </View>

      <View style={styles.switchRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.switchTitle}>Auto-Backup When Online</Text>
          <Text style={styles.switchSub}>
            Automatically backs up offline entries whenever internet connects
          </Text>
        </View>
        <Switch
          value={autoBackupEnabled}
          onValueChange={setAutoBackupEnabled}
          trackColor={{ false: '#cbd5e1', true: '#99f6e4' }}
          thumbColor={autoBackupEnabled ? theme.colors.primary : '#f8fafc'}
        />
      </View>

      <View style={styles.infoRow}>
        <Text style={styles.infoLabel}>Pending backup items:</Text>
        <Text
          style={[
            styles.infoVal,
            syncQueueLength > 0 ? styles.infoValPending : styles.infoValSynced,
          ]}
        >
          {syncQueueLength}
        </Text>
      </View>

      <View style={styles.infoRow}>
        <Text style={styles.infoLabel}>Connection status:</Text>
        <Text style={[styles.infoVal, isOffline ? styles.infoValOffline : styles.infoValOnline]}>
          {isOffline ? 'Offline (Working Locally)' : 'Online'}
        </Text>
      </View>

      <View style={styles.infoRow}>
        <Text style={styles.infoLabel}>Last cloud backup:</Text>
        <Text style={styles.infoVal}>
          {lastBackupAt
            ? new Date(lastBackupAt).toLocaleString('en-IN', {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              })
            : 'Not backed up yet'}
        </Text>
      </View>

      {/* Reinstall & Cross-Device Backup Account */}
      {currentUser?.isCloudLinked && currentUser?.phone ? (
        <View style={styles.cloudLinkedBox}>
          <ShieldCheck size={16} color="#15803d" />
          <View style={{ flex: 1 }}>
            <Text style={styles.cloudLinkedTitle}>
              Backup Linked: +91 {currentUser.phone}
            </Text>
            <Text style={styles.cloudLinkedSub}>
              If you reinstall or switch phones, restore using this number & your Backup PIN.
            </Text>
          </View>
        </View>
      ) : (
        <View style={styles.cloudLinkPrompt}>
          <Text style={styles.cloudLinkPromptTitle}>
            Reinstall Recovery Not Linked Yet
          </Text>
          <Text style={styles.cloudLinkPromptSub}>
            Create/link a Backup Phone + 4-digit Backup PIN so you can recover all farmers & entries if you reinstall or change devices.
          </Text>
          <TouchableOpacity
            style={styles.linkAccountBtn}
            onPress={() => {
              setLinkPhone(currentUser?.phone || '');
              setLinkPin('');
              setLinkAnswer('');
              setLinkError('');
              setLinkStep('phone');
              setShowLinkModal(true);
            }}
          >
            <CloudUpload size={15} color="#ffffff" />
            <Text style={styles.linkAccountBtnText}>Create / Link Cloud Backup Account</Text>
          </TouchableOpacity>
        </View>
      )}

      <TouchableOpacity
        style={styles.syncBtn}
        onPress={handleManualSync}
        disabled={isSyncing}
      >
        <RefreshCw size={14} color={theme.colors.primary} />
        <Text style={styles.syncBtnText}>
          {isSyncing ? 'Backing up...' : t.syncNow}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.restoreSecondaryBtn}
        onPress={() => {
          setRestoreForgotMode(false);
          setRestoreError('');
          setShowRestoreModal(true);
        }}
      >
        <CloudDownload size={14} color="#475569" />
        <Text style={styles.restoreSecondaryText}>Restore Backup from Another Device</Text>
      </TouchableOpacity>
    </View>
  );

  const renderOptionalPinCard = () => {
    const pinEnabled = Boolean(currentUser?.pinEnabled && currentUser?.pinHash);

    return (
      <View style={styles.card}>
        <View style={styles.sectionHeadingWrap}>
          <Lock size={15} color={theme.colors.primary} />
          <Text style={styles.sectionHeadingText}>Optional App PIN Lock</Text>
        </View>

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.switchTitle}>Require 4-Digit PIN on Open</Text>
            <Text style={styles.switchSub}>
              Off by default so you open straight to your ledger. Enable only if you share this device.
            </Text>
          </View>
          <Switch
            value={pinEnabled}
            onValueChange={handleTogglePin}
            trackColor={{ false: '#cbd5e1', true: '#99f6e4' }}
            thumbColor={pinEnabled ? theme.colors.primary : '#f8fafc'}
          />
        </View>

        {pinEnabled ? (
          <View style={styles.pinActionsRow}>
            <TouchableOpacity
              style={styles.pinActionBtn}
              onPress={() => {
                setPinError('');
                setNewPin('');
                setConfirmPin('');
                setShowPinModal(true);
              }}
            >
              <Text style={styles.pinActionText}>Change PIN</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.pinLockNowBtn} onPress={lockApp}>
              <Lock size={14} color="#ffffff" />
              <Text style={styles.pinLockNowText}>Lock Now</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.alwaysSignedInNote}>
            <ShieldCheck size={16} color={theme.colors.primary} />
            <Text style={styles.alwaysSignedInText}>
              Always signed in on this device — zero login interruptions.
            </Text>
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'right', 'bottom']}>
      <View style={styles.header}>
        {!isSplitView && (
          <TouchableOpacity style={styles.backBtn} onPress={() => router.push('/(tabs)')}>
            <ArrowLeft size={20} color="#0f172a" />
          </TouchableOpacity>
        )}
        <View>
          <Text style={styles.headerTitle}>{t.settings}</Text>
          <Text style={styles.headerSubtitle}>
            Offline-First Storage, Cloud Backup & Optional Security
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {isSplitView ? (
          <View style={styles.tabletGrid}>
            <View style={styles.tabletCol}>
              {renderProfileCard()}
              {renderRatesCard()}
              {renderLanguageCard()}
            </View>
            <View style={styles.tabletCol}>
              {renderBackupCard()}
              {renderOptionalPinCard()}
            </View>
          </View>
        ) : (
          <>
            {renderProfileCard()}
            {renderRatesCard()}
            {renderLanguageCard()}
            {renderBackupCard()}
            {renderOptionalPinCard()}
          </>
        )}
      </ScrollView>

      {/* Optional PIN Setup Modal */}
      <Modal
        visible={showPinModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowPinModal(false)}
      >
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Set Optional 4-Digit PIN</Text>
              <TouchableOpacity onPress={() => setShowPinModal(false)}>
                <X size={20} color="#64748b" />
              </TouchableOpacity>
            </View>

            {pinError ? <Text style={styles.errorText}>{pinError}</Text> : null}

            <TextInput
              value={newPin}
              onChangeText={(v) => setNewPin(v.replace(/\D/g, ''))}
              placeholder="Enter 4-digit PIN"
              placeholderTextColor="#94a3b8"
              keyboardType="numeric"
              maxLength={4}
              secureTextEntry
              style={styles.textInput}
            />
            <TextInput
              value={confirmPin}
              onChangeText={(v) => setConfirmPin(v.replace(/\D/g, ''))}
              placeholder="Confirm 4-digit PIN"
              placeholderTextColor="#94a3b8"
              keyboardType="numeric"
              maxLength={4}
              secureTextEntry
              style={styles.textInput}
            />

            <Text style={styles.inputLabel}>Offline Recovery Question (Optional)</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 40 }}>
              {SECURITY_QUESTIONS.map((q) => (
                <TouchableOpacity
                  key={q}
                  onPress={() => setSecQuestion(q)}
                  style={[styles.qChip, secQuestion === q && styles.qChipActive]}
                >
                  <Text
                    style={[styles.qChipText, secQuestion === q && styles.qChipTextActive]}
                  >
                    {q}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <TextInput
              value={secAnswer}
              onChangeText={setSecAnswer}
              placeholder="Recovery Answer (Optional)"
              placeholderTextColor="#94a3b8"
              style={styles.textInput}
            />

            <TouchableOpacity style={styles.saveRatesBtn} onPress={handleSavePinSetup}>
              <Check size={16} color="#ffffff" />
              <Text style={styles.saveRatesText}>Enable PIN Lock</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Link / Create Cloud Backup Account Modal */}
      <Modal
        visible={showLinkModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowLinkModal(false)}
      >
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {linkStep === 'phone'
                  ? 'Link Cloud Backup Account'
                  : linkStep === 'create'
                    ? 'Create Backup PIN'
                    : 'Verify Existing Backup'}
              </Text>
              <TouchableOpacity onPress={() => setShowLinkModal(false)}>
                <X size={20} color="#64748b" />
              </TouchableOpacity>
            </View>

            <Text style={styles.switchSub}>
              {linkStep === 'phone'
                ? 'Enter your 10-digit mobile number. Your app stays open without login, and your data is safely backed up for reinstall recovery.'
                : linkStep === 'create'
                  ? 'Set a 4-digit Backup PIN and recovery question to restore your data on any phone.'
                  : 'A cloud backup already exists for this phone. Enter its 4-digit Backup PIN to merge and sync.'}
            </Text>

            {linkError ? <Text style={styles.errorText}>{linkError}</Text> : null}

            {linkStep === 'phone' ? (
              <>
                <TextInput
                  value={linkPhone}
                  onChangeText={(v) => setLinkPhone(v.replace(/\D/g, ''))}
                  placeholder="10-digit Mobile Number"
                  placeholderTextColor="#94a3b8"
                  keyboardType="numeric"
                  maxLength={10}
                  style={styles.textInput}
                />
                <TouchableOpacity
                  style={styles.saveRatesBtn}
                  onPress={handleCheckLinkPhone}
                  disabled={linkBusy}
                >
                  <Text style={styles.saveRatesText}>
                    {linkBusy ? 'Checking...' : 'Continue'}
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <TextInput
                  value={linkPin}
                  onChangeText={(v) => setLinkPin(v.replace(/\D/g, ''))}
                  placeholder="4-digit Backup PIN"
                  placeholderTextColor="#94a3b8"
                  keyboardType="numeric"
                  maxLength={4}
                  secureTextEntry
                  style={styles.textInput}
                />

                {linkStep === 'create' && (
                  <>
                    <Text style={styles.inputLabel}>Recovery Question</Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      style={{ maxHeight: 40 }}
                    >
                      {SECURITY_QUESTIONS.map((q) => (
                        <TouchableOpacity
                          key={q}
                          onPress={() => setLinkQuestion(q)}
                          style={[styles.qChip, linkQuestion === q && styles.qChipActive]}
                        >
                          <Text
                            style={[
                              styles.qChipText,
                              linkQuestion === q && styles.qChipTextActive,
                            ]}
                          >
                            {q}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                    <TextInput
                      value={linkAnswer}
                      onChangeText={setLinkAnswer}
                      placeholder="Your Recovery Answer"
                      placeholderTextColor="#94a3b8"
                      style={styles.textInput}
                    />
                  </>
                )}

                <TouchableOpacity
                  style={styles.saveRatesBtn}
                  onPress={handleCompleteLinkAccount}
                  disabled={linkBusy}
                >
                  <Check size={16} color="#ffffff" />
                  <Text style={styles.saveRatesText}>
                    {linkBusy ? 'Backing up...' : 'Save & Backup Now'}
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>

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
                {restoreForgotMode ? 'Reset Backup PIN' : 'Restore Backup from Cloud'}
              </Text>
              <TouchableOpacity onPress={() => setShowRestoreModal(false)}>
                <X size={20} color="#64748b" />
              </TouchableOpacity>
            </View>
            <Text style={styles.switchSub}>
              {restoreForgotMode
                ? `Security Question: ${restoreForgotQuestion}`
                : 'Enter the mobile number and 4-digit Backup PIN from your previous FarmMitra cloud backup.'}
            </Text>
            {restoreError ? <Text style={styles.errorText}>{restoreError}</Text> : null}
            <TextInput
              value={restorePhone}
              onChangeText={(v) => setRestorePhone(v.replace(/\D/g, ''))}
              placeholder="10-digit Mobile Number"
              placeholderTextColor="#94a3b8"
              keyboardType="numeric"
              maxLength={10}
              editable={!restoreForgotMode}
              style={styles.textInput}
            />
            {restoreForgotMode ? (
              <>
                <TextInput
                  value={restoreForgotAnswer}
                  onChangeText={setRestoreForgotAnswer}
                  placeholder="Security Answer"
                  placeholderTextColor="#94a3b8"
                  style={styles.textInput}
                />
                <TextInput
                  value={restoreForgotNewPin}
                  onChangeText={(v) => setRestoreForgotNewPin(v.replace(/\D/g, ''))}
                  placeholder="New 4-digit Backup PIN"
                  placeholderTextColor="#94a3b8"
                  keyboardType="numeric"
                  maxLength={4}
                  secureTextEntry
                  style={styles.textInput}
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
                style={styles.textInput}
              />
            )}
            <TouchableOpacity
              style={styles.saveRatesBtn}
              onPress={handleRestoreBackup}
              disabled={restoreBusy}
            >
              <Text style={styles.saveRatesText}>
                {restoreBusy
                  ? 'Restoring...'
                  : restoreForgotMode
                    ? 'Reset PIN & Restore'
                    : 'Restore Data to Device'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.forgotLinkBtn}
              onPress={() => {
                if (restoreForgotMode) {
                  setRestoreForgotMode(false);
                  setRestoreError('');
                } else {
                  handleOpenRestoreForgot();
                }
              }}
            >
              <Text style={styles.editLinkText}>
                {restoreForgotMode ? 'Back to Backup PIN' : 'Forgot Backup PIN?'}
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 15,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: '#0f172a',
  },
  headerSubtitle: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
    marginTop: 2,
  },
  scroll: {
    paddingHorizontal: 18,
    paddingBottom: 40,
  },
  tabletGrid: {
    flexDirection: 'row',
    gap: 18,
    alignItems: 'flex-start',
  },
  tabletCol: {
    flex: 1,
  },
  card: {
    backgroundColor: '#ffffff',
    borderColor: '#cbd5e1',
    borderWidth: 1,
    borderRadius: 20,
    padding: 16,
    marginBottom: 16,
  },
  sectionHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 8,
    marginBottom: 12,
  },
  sectionHeadingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionHeadingWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 8,
    marginBottom: 12,
  },
  sectionHeadingText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
    textTransform: 'uppercase',
  },
  editLinkText: {
    fontSize: 12,
    fontWeight: '800',
    color: theme.colors.primary,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  profileAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileAvatarText: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: 'bold',
  },
  profileName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  profileSub: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  editProfileWrap: {
    gap: 8,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
  },
  textInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0f172a',
  },
  statusBanner: {
    backgroundColor: theme.colors.primaryLight,
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
  },
  statusBannerText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: theme.colors.primary,
    textAlign: 'center',
  },
  ratesList: {
    gap: 12,
    marginBottom: 12,
  },
  rateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rateLabel: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#334155',
    textTransform: 'capitalize',
  },
  rateActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  miniQtyBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniQtyText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#475569',
  },
  rateValueText: {
    width: 64,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  saveRatesBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 4,
  },
  saveRatesText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 13,
  },
  languagesRow: {
    flexDirection: 'row',
    gap: 8,
  },
  langChip: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    alignItems: 'center',
  },
  langChipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  langChipText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#64748b',
  },
  langChipTextActive: {
    color: '#ffffff',
  },
  storageSummaryBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  storageSummaryTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
  },
  storageSummarySub: {
    fontSize: 11,
    color: '#475569',
    marginTop: 2,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 8,
    marginBottom: 6,
  },
  switchTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
  },
  switchSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
    lineHeight: 16,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  infoLabel: {
    fontSize: 12,
    color: '#64748b',
  },
  infoVal: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  infoValPending: {
    color: '#ef4444',
  },
  infoValSynced: {
    color: '#16a34a',
  },
  infoValOffline: {
    color: '#f59e0b',
  },
  infoValOnline: {
    color: '#16a34a',
  },
  syncBtn: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: theme.colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  syncBtnText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: theme.colors.primary,
  },
  restoreSecondaryBtn: {
    marginTop: 8,
    borderRadius: 12,
    paddingVertical: 10,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  restoreSecondaryText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  pinActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  pinActionBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  pinActionText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  pinLockNowBtn: {
    flex: 1,
    backgroundColor: theme.colors.primary,
    borderRadius: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  pinLockNowText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
  alwaysSignedInNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#f0fdf4',
    padding: 10,
    borderRadius: 10,
    marginTop: 6,
  },
  alwaysSignedInText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.primaryDark,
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
    maxWidth: 440,
    backgroundColor: '#ffffff',
    borderRadius: 22,
    padding: 20,
    gap: 10,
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
  errorText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#dc2626',
  },
  qChip: {
    backgroundColor: '#f1f5f9',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginRight: 8,
    justifyContent: 'center',
  },
  qChipActive: {
    backgroundColor: theme.colors.primary,
  },
  qChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  qChipTextActive: {
    color: '#ffffff',
  },
  cloudLinkedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#86efac',
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
  },
  cloudLinkedTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#15803d',
  },
  cloudLinkedSub: {
    fontSize: 11,
    color: '#166534',
    marginTop: 2,
  },
  cloudLinkPrompt: {
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
    gap: 6,
  },
  cloudLinkPromptTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#92400e',
  },
  cloudLinkPromptSub: {
    fontSize: 11,
    color: '#78350f',
    lineHeight: 16,
  },
  linkAccountBtn: {
    marginTop: 4,
    backgroundColor: theme.colors.primary,
    borderRadius: 10,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  linkAccountBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  forgotLinkBtn: {
    alignItems: 'center',
    paddingVertical: 6,
  },
});
