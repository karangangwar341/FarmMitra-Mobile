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
import {
  useLedgerStore,
  ServiceRateConfig,
  SinchaiRateSettings,
  BUILTIN_IRRIGATION_TYPES,
  BUILTIN_CROP_KEYS,
} from '../../lib/store';
import { translations, Language } from '../../lib/translations';
import { theme } from '../../lib/theme';
import { useResponsiveLayout } from '../../lib/responsive';
import UpdateModal from '../../components/UpdateModal';
import { AppReleaseInfo, checkForGithubUpdate, getInstalledVersion } from '../../lib/updater';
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
  Globe,
  Droplet,
  DownloadCloud,
  Plus,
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
    sinchaiRates,
    updateRates,
    updateSinchaiRates,
    updateProfile,
    farmers,
    entries,
    payments,
    isOffline,
    isSyncing,
    syncQueueLength,
    syncWithCloud,
    backupFullSnapshot,
    enablePin,
    disablePin,
    checkCloudPhone,
    linkCloudBackupAccount,
    resetCloudBackupPin,
    restoreCloudAccountByPhone,
  } = useLedgerStore();

  const t = translations[language];

  const [rates, setRates] = useState<ServiceRateConfig[]>(activeRates);
  const [localSinchai, setLocalSinchai] = useState<SinchaiRateSettings>(sinchaiRates);
  const [sinchaiSaveStatus, setSinchaiSaveStatus] = useState('');
  const [showAddTypeForm, setShowAddTypeForm] = useState(false);
  const [newTypeName, setNewTypeName] = useState('');
  const [newTypeRate, setNewTypeRate] = useState('');
  const [showAddCropForm, setShowAddCropForm] = useState(false);
  const [newCropName, setNewCropName] = useState('');
  const [newCropRate, setNewCropRate] = useState('');
  const [saveStatus, setSaveStatus] = useState('');
  const [syncStatus, setSyncStatus] = useState('');
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateMsg, setUpdateMsg] = useState('');
  const [foundRelease, setFoundRelease] = useState<AppReleaseInfo | null>(null);
  const [showUpdateModal, setShowUpdateModal] = useState(false);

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

  // Optional Link Cloud Backup Account modal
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
    setLocalSinchai(sinchaiRates);
  }, [sinchaiRates]);

  const defaultWaterRate = rates.find((r) => r.name === 'water')?.rate ?? 100;

  const adjustSinchaiOverride = (
    bucket: 'byIrrigationType' | 'byCrop',
    key: string,
    delta: number
  ) => {
    setLocalSinchai((prev) => {
      const current = prev[bucket][key];
      const base = current ?? defaultWaterRate;
      return {
        ...prev,
        [bucket]: {
          ...prev[bucket],
          [key]: Math.max(10, base + delta),
        },
      };
    });
  };

  const resetSinchaiOverride = (bucket: 'byIrrigationType' | 'byCrop', key: string) => {
    setLocalSinchai((prev) => ({
      ...prev,
      [bucket]: {
        ...prev[bucket],
        [key]: null,
      },
    }));
  };

  const handleAddCustomSinchaiItem = (kind: 'type' | 'crop') => {
    const label = (kind === 'type' ? newTypeName : newCropName).trim();
    const rawRate = parseFloat(kind === 'type' ? newTypeRate : newCropRate);
    if (!label) return;
    const key = `custom_${kind}_${Date.now()}`;
    const rateVal = !Number.isNaN(rawRate) && rawRate > 0 ? rawRate : null;

    setLocalSinchai((prev) => {
      if (kind === 'type') {
        return {
          ...prev,
          customIrrigationTypes: [...prev.customIrrigationTypes, { key, label }],
          byIrrigationType: { ...prev.byIrrigationType, [key]: rateVal },
        };
      }
      return {
        ...prev,
        customCrops: [...prev.customCrops, { key, label }],
        byCrop: { ...prev.byCrop, [key]: rateVal },
      };
    });

    if (kind === 'type') {
      setNewTypeName('');
      setNewTypeRate('');
      setShowAddTypeForm(false);
    } else {
      setNewCropName('');
      setNewCropRate('');
      setShowAddCropForm(false);
    }
  };

  const handleSaveSinchaiRates = async () => {
    try {
      await updateSinchaiRates(localSinchai);
      setSinchaiSaveStatus(t.ratesSavedMsg);
      setTimeout(() => setSinchaiSaveStatus(''), 2500);
    } catch {
      setSinchaiSaveStatus(t.ratesSaveError);
    }
  };

  const handleCheckForUpdate = async () => {
    if (isOffline) {
      setUpdateMsg(t.offlineWarning);
      return;
    }
    setCheckingUpdate(true);
    setUpdateMsg('');
    try {
      const info = await checkForGithubUpdate();
      if (!info) {
        setUpdateMsg(t.updateCheckError);
      } else if (info.hasUpdate) {
        setFoundRelease(info);
        setShowUpdateModal(true);
      } else {
        setUpdateMsg(t.upToDateMsg);
      }
    } catch {
      setUpdateMsg(t.updateCheckError);
    } finally {
      setCheckingUpdate(false);
    }
  };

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
      setSaveStatus(t.ratesSavedMsg);
      setTimeout(() => setSaveStatus(''), 2500);
    } catch {
      setSaveStatus(t.ratesSaveError);
    }
  };

  const handleSaveProfile = async () => {
    await updateProfile({
      name: nameInput,
      businessName: businessInput,
      phone: phoneInput,
    });
    setEditingProfile(false);
    setProfileStatus(t.profileSavedMsg);
    setTimeout(() => setProfileStatus(''), 2500);
  };

  const handleLanguageChange = async (lang: Language) => {
    await setLanguage(lang);
  };

  const handleManualSync = async () => {
    if (isOffline) {
      setSyncStatus(t.backupOfflineMsg);
      setTimeout(() => setSyncStatus(''), 3500);
      return;
    }

    setSyncStatus(t.backingUpStatus);
    const success = syncQueueLength > 0 ? await syncWithCloud() : await backupFullSnapshot();
    if (success) {
      setSyncStatus(t.backupSuccessMsg);
    } else {
      setSyncStatus(t.backupLaterMsg);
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
      Alert.alert(t.turnOffPinTitle, t.turnOffPinDesc, [
        { text: t.cancel, style: 'cancel' },
        {
          text: t.turnOffBtn,
          onPress: async () => {
            await disablePin();
          },
        },
      ]);
    }
  };

  const handleSavePinSetup = async () => {
    if (newPin.length !== 4) {
      setPinError(t.enterPinPlaceholder);
      return;
    }
    if (newPin !== confirmPin) {
      setPinError(t.confirmPinPlaceholder);
      return;
    }
    await enablePin(newPin, secQuestion, secAnswer);
    setShowPinModal(false);
    Alert.alert(t.appLockTitle, t.pinEnabledMsg);
  };

  const handleCheckLinkPhone = async () => {
    const clean = linkPhone.replace(/\D/g, '');
    if (clean.length < 10) {
      setLinkError(t.enterMobile);
      return;
    }
    setLinkError('');
    setLinkBusy(true);
    const res = await checkCloudPhone(clean);
    setLinkBusy(false);
    if (!res.ok) {
      setLinkError(res.error || t.backupLaterMsg);
      return;
    }
    setLinkPin('');
    setLinkAnswer('');
    setLinkStep(res.exists ? 'existing' : 'create');
  };

  const handleCompleteLinkAccount = async () => {
    if (linkPin.trim().length !== 4) {
      setLinkError(t.backupPinPlaceholder);
      return;
    }
    if (linkStep === 'create' && !linkAnswer.trim()) {
      setLinkError(t.recoveryAnswerPlaceholder);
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
        t.backupLinkedAlertTitle,
        res.mode === 'created' ? t.backupLinkedAlertCreated : t.backupLinkedAlertMerged
      );
    } else {
      setLinkError(res.error || t.backupLaterMsg);
    }
  };

  const handleOpenRestoreForgot = async () => {
    if (restorePhone.replace(/\D/g, '').length < 10) {
      setRestoreError(t.enterMobile);
      return;
    }
    setRestoreError('');
    setRestoreBusy(true);
    const res = await checkCloudPhone(restorePhone);
    setRestoreBusy(false);
    if (!res.ok || !res.exists) {
      setRestoreError(res.error || t.noEntries);
      return;
    }
    setRestoreForgotQuestion(res.securityQuestion || t.recoveryQuestionLabel);
    setRestoreForgotMode(true);
  };

  const handleRestoreBackup = async () => {
    if (restoreForgotMode) {
      if (!restoreForgotAnswer.trim() || restoreForgotNewPin.trim().length !== 4) {
        setRestoreError(t.recoveryAnswerPlaceholder);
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
        setRestoreError(resetRes.error || t.backupLaterMsg);
        return;
      }
      const res = await restoreCloudAccountByPhone(restorePhone, restoreForgotNewPin);
      setRestoreBusy(false);
      if (res.ok) {
        setShowRestoreModal(false);
        Alert.alert(t.restoreModalTitle, t.backupSuccessMsg);
      } else {
        setRestoreError(res.error || t.backupLaterMsg);
      }
      return;
    }

    if (restorePhone.replace(/\D/g, '').length < 10 || restorePin.trim().length !== 4) {
      setRestoreError(t.restoreModalDesc);
      return;
    }
    setRestoreError('');
    setRestoreBusy(true);
    const res = await restoreCloudAccountByPhone(restorePhone, restorePin);
    setRestoreBusy(false);
    if (res.ok) {
      setShowRestoreModal(false);
      Alert.alert(t.restoreModalTitle, t.backupSuccessMsg);
    } else {
      setRestoreError(res.error || t.backupLaterMsg);
    }
  };

  const renderLanguageCard = () => (
    <View style={styles.card}>
      <View style={styles.sectionHeadingWrap}>
        <Globe size={16} color={theme.colors.primary} />
        <Text style={styles.sectionHeadingText}>{t.chooseLanguage}</Text>
      </View>

      <View style={styles.languagesRow}>
        {[
          { code: 'hindi', label: 'हिन्दी' },
          { code: 'hinglish', label: 'Hinglish' },
          { code: 'english', label: 'English' },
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

  const renderProfileCard = () => (
    <View style={styles.card}>
      <View style={styles.sectionHeadingRow}>
        <View style={styles.sectionHeadingLeft}>
          <User size={16} color={theme.colors.primary} />
          <Text style={styles.sectionHeadingText}>{t.myKhataTitle}</Text>
        </View>
        <TouchableOpacity onPress={() => setEditingProfile(!editingProfile)}>
          <Text style={styles.editLinkText}>
            {editingProfile ? t.cancelBtn : t.editBtn}
          </Text>
        </TouchableOpacity>
      </View>

      {profileStatus ? (
        <View style={styles.statusBanner}>
          <Text style={styles.statusBannerText}>{profileStatus}</Text>
        </View>
      ) : null}

      {editingProfile ? (
        <View style={styles.editProfileWrap}>
          <Text style={styles.inputLabel}>{t.businessNameLabel}</Text>
          <TextInput
            value={businessInput}
            onChangeText={setBusinessInput}
            placeholder={t.businessNameLabel}
            placeholderTextColor="#94a3b8"
            style={styles.textInput}
          />
          <Text style={styles.inputLabel}>{t.yourNameLabel}</Text>
          <TextInput
            value={nameInput}
            onChangeText={setNameInput}
            placeholder={t.yourNameLabel}
            placeholderTextColor="#94a3b8"
            style={styles.textInput}
          />
          <Text style={styles.inputLabel}>{t.phoneOptionalLabel}</Text>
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
            <Text style={styles.saveRatesText}>{t.saveProfileBtn}</Text>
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
              {currentUser?.businessName || t.myKhataTitle}
            </Text>
            <Text style={styles.profileSub}>
              {currentUser?.name || 'Mitra'}
              {currentUser?.phone ? ` • 📞 ${currentUser.phone}` : ` • ${t.offlineAccountLabel}`}
            </Text>
          </View>
        </View>
      )}
    </View>
  );

  const renderRatesCard = () => (
    <View style={styles.card}>
      <View style={styles.sectionHeadingWrap}>
        <Settings2 size={16} color={theme.colors.primary} />
        <Text style={styles.sectionHeadingText}>{t.ratesConfig}</Text>
      </View>

      {saveStatus ? (
        <View style={styles.statusBanner}>
          <Text style={styles.statusBannerText}>{saveStatus}</Text>
        </View>
      ) : null}

      <View style={styles.ratesList}>
        {rates.map((item) => {
          const localizedName = (t[item.name as keyof typeof t] as string) || item.name;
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
        <Text style={styles.saveRatesText}>{t.saveRatesBtn}</Text>
      </TouchableOpacity>
    </View>
  );

  const renderSinchaiRatesCard = () => {
    const irrigationItems = [
      ...BUILTIN_IRRIGATION_TYPES.map((k) => ({
        key: k,
        label: (t[k as keyof typeof t] as string) || k,
      })),
      ...(localSinchai.customIrrigationTypes || []),
    ];
    const cropItems = [
      ...BUILTIN_CROP_KEYS.map((k) => ({
        key: k,
        label: (t[k as keyof typeof t] as string) || k,
      })),
      ...(localSinchai.customCrops || []),
    ];

    const renderOverrideList = (
      bucket: 'byIrrigationType' | 'byCrop',
      items: { key: string; label: string }[]
    ) =>
      items.map((item) => {
        const val = localSinchai[bucket][item.key];
        const isDefault = val === null || val === undefined;
        const displayRate = isDefault ? defaultWaterRate : val;
        return (
          <View key={item.key} style={styles.sinchaiRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sinchaiLabel}>{item.label}</Text>
              <Text style={styles.sinchaiSubTag}>
                {isDefault ? `${t.defaultRateTag} (₹${defaultWaterRate})` : `₹${displayRate}`}
              </Text>
            </View>
            <View style={styles.rateActions}>
              {!isDefault && (
                <TouchableOpacity
                  style={styles.resetChip}
                  onPress={() => resetSinchaiOverride(bucket, item.key)}
                >
                  <Text style={styles.resetChipText}>{t.useDefaultBtn}</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={styles.miniQtyBtn}
                onPress={() => adjustSinchaiOverride(bucket, item.key, -25)}
              >
                <Text style={styles.miniQtyText}>-</Text>
              </TouchableOpacity>
              <Text style={styles.sinchaiValText}>₹{displayRate}</Text>
              <TouchableOpacity
                style={styles.miniQtyBtn}
                onPress={() => adjustSinchaiOverride(bucket, item.key, 25)}
              >
                <Text style={styles.miniQtyText}>+</Text>
              </TouchableOpacity>
            </View>
          </View>
        );
      });

    return (
      <View style={styles.card}>
        <View style={styles.sectionHeadingWrap}>
          <Droplet size={16} color={theme.colors.primary} />
          <Text style={styles.sectionHeadingText}>{t.sinchaiRatesTitle}</Text>
        </View>
        <Text style={styles.sinchaiDesc}>{t.sinchaiRatesSub}</Text>

        {sinchaiSaveStatus ? (
          <View style={styles.statusBanner}>
            <Text style={styles.statusBannerText}>{sinchaiSaveStatus}</Text>
          </View>
        ) : null}

        <Text style={styles.subGroupHeading}>{t.irrigationTypeLabel}</Text>
        <View style={styles.sinchaiList}>{renderOverrideList('byIrrigationType', irrigationItems)}</View>

        {showAddTypeForm ? (
          <View style={styles.inlineAddRow}>
            <TextInput
              value={newTypeName}
              onChangeText={setNewTypeName}
              placeholder={t.customNamePlaceholder}
              placeholderTextColor="#94a3b8"
              style={[styles.textInput, { flex: 1 }]}
            />
            <TextInput
              value={newTypeRate}
              onChangeText={(v) => setNewTypeRate(v.replace(/\D/g, ''))}
              placeholder={t.customRatePlaceholder}
              placeholderTextColor="#94a3b8"
              keyboardType="numeric"
              style={[styles.textInput, { width: 82 }]}
            />
            <TouchableOpacity
              style={styles.inlineAddConfirm}
              onPress={() => handleAddCustomSinchaiItem('type')}
            >
              <Check size={16} color="#ffffff" />
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.addCustomLinkBtn}
            onPress={() => setShowAddTypeForm(true)}
          >
            <Plus size={14} color={theme.colors.primary} />
            <Text style={styles.addCustomLinkText}>{t.addCustomType}</Text>
          </TouchableOpacity>
        )}

        <Text style={[styles.subGroupHeading, { marginTop: 14 }]}>{t.cropRateLabel}</Text>
        <View style={styles.sinchaiList}>{renderOverrideList('byCrop', cropItems)}</View>

        {showAddCropForm ? (
          <View style={styles.inlineAddRow}>
            <TextInput
              value={newCropName}
              onChangeText={setNewCropName}
              placeholder={t.customNamePlaceholder}
              placeholderTextColor="#94a3b8"
              style={[styles.textInput, { flex: 1 }]}
            />
            <TextInput
              value={newCropRate}
              onChangeText={(v) => setNewCropRate(v.replace(/\D/g, ''))}
              placeholder={t.customRatePlaceholder}
              placeholderTextColor="#94a3b8"
              keyboardType="numeric"
              style={[styles.textInput, { width: 82 }]}
            />
            <TouchableOpacity
              style={styles.inlineAddConfirm}
              onPress={() => handleAddCustomSinchaiItem('crop')}
            >
              <Check size={16} color="#ffffff" />
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.addCustomLinkBtn}
            onPress={() => setShowAddCropForm(true)}
          >
            <Plus size={14} color={theme.colors.primary} />
            <Text style={styles.addCustomLinkText}>{t.addCustomCrop}</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity style={[styles.saveRatesBtn, { marginTop: 12 }]} onPress={handleSaveSinchaiRates}>
          <Check size={14} color="#ffffff" />
          <Text style={styles.saveRatesText}>{t.saveRatesBtn}</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderUpdateCard = () => (
    <View style={styles.card}>
      <View style={styles.sectionHeadingWrap}>
        <DownloadCloud size={16} color={theme.colors.primary} />
        <Text style={styles.sectionHeadingText}>{t.appUpdateTitle}</Text>
      </View>
      <Text style={styles.switchSub}>
        {t.currentVersionLabel.replace('{version}', getInstalledVersion())}
      </Text>
      {updateMsg ? (
        <View style={[styles.statusBanner, { marginTop: 10, marginBottom: 0 }]}>
          <Text style={styles.statusBannerText}>{updateMsg}</Text>
        </View>
      ) : null}
      <TouchableOpacity
        style={styles.syncBtn}
        onPress={handleCheckForUpdate}
        disabled={checkingUpdate}
      >
        <DownloadCloud size={15} color={theme.colors.primary} />
        <Text style={styles.syncBtnText}>
          {checkingUpdate ? t.checkingUpdate : t.checkUpdateBtn}
        </Text>
      </TouchableOpacity>
    </View>
  );

  const renderBackupCard = () => (
    <View style={styles.card}>
      <View style={styles.sectionHeadingWrap}>
        <Database size={16} color={theme.colors.primary} />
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
          <Text style={styles.storageSummaryTitle}>{t.storedSafeTitle}</Text>
          <Text style={styles.storageSummarySub}>
            {t.storedSafeSummary
              .replace('{farmers}', farmers.length.toString())
              .replace('{entries}', entries.length.toString())
              .replace('{payments}', payments.length.toString())}
          </Text>
        </View>
      </View>

      {currentUser?.isCloudLinked && currentUser?.phone ? (
        <View style={styles.cloudLinkedBox}>
          <ShieldCheck size={18} color="#15803d" />
          <View style={{ flex: 1 }}>
            <Text style={styles.cloudLinkedTitle}>
              {t.backupLinkedTitle.replace('{phone}', currentUser.phone)}
            </Text>
            <Text style={styles.cloudLinkedSub}>
              {isSyncing ? t.syncingNow : t.autoSyncActive} • {t.syncedDevicesSub}
            </Text>
          </View>
        </View>
      ) : (
        <View style={styles.cloudLinkPrompt}>
          <Text style={styles.cloudLinkPromptTitle}>{t.backupAccountPromptTitle}</Text>
          <Text style={styles.cloudLinkPromptSub}>{t.backupAccountPromptSub}</Text>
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
            <Text style={styles.linkAccountBtnText}>{t.linkBackupPhoneBtn}</Text>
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
          {isSyncing ? t.backingUpStatus : t.syncNow}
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
        <Text style={styles.restoreSecondaryText}>{t.restoreOtherPhoneBtn}</Text>
      </TouchableOpacity>
    </View>
  );

  const renderOptionalPinCard = () => {
    const pinEnabled = Boolean(currentUser?.pinEnabled && currentUser?.pinHash);

    return (
      <View style={styles.card}>
        <View style={styles.sectionHeadingWrap}>
          <Lock size={16} color={theme.colors.primary} />
          <Text style={styles.sectionHeadingText}>{t.appLockTitle}</Text>
        </View>

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.switchTitle}>{t.appLockToggleLabel}</Text>
            <Text style={styles.switchSub}>{t.appLockToggleSub}</Text>
          </View>
          <Switch
            value={pinEnabled}
            onValueChange={handleTogglePin}
            trackColor={{ false: '#cbd5e1', true: '#99f6e4' }}
            thumbColor={pinEnabled ? theme.colors.primary : '#f8fafc'}
          />
        </View>

        {pinEnabled ? (
          <TouchableOpacity
            style={styles.pinActionBtn}
            onPress={() => {
              setPinError('');
              setNewPin('');
              setConfirmPin('');
              setShowPinModal(true);
            }}
          >
            <Text style={styles.pinActionText}>{t.changePinBtn}</Text>
          </TouchableOpacity>
        ) : null}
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
          <Text style={styles.headerSubtitle}>{t.settingsSub}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {isSplitView ? (
          <View style={styles.tabletGrid}>
            <View style={styles.tabletCol}>
              {renderLanguageCard()}
              {renderProfileCard()}
              {renderRatesCard()}
              {renderSinchaiRatesCard()}
            </View>
            <View style={styles.tabletCol}>
              {renderBackupCard()}
              {renderOptionalPinCard()}
              {renderUpdateCard()}
            </View>
          </View>
        ) : (
          <>
            {renderLanguageCard()}
            {renderProfileCard()}
            {renderRatesCard()}
            {renderSinchaiRatesCard()}
            {renderBackupCard()}
            {renderOptionalPinCard()}
            {renderUpdateCard()}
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
              <Text style={styles.modalTitle}>{t.setPinTitle}</Text>
              <TouchableOpacity onPress={() => setShowPinModal(false)}>
                <X size={20} color="#64748b" />
              </TouchableOpacity>
            </View>

            {pinError ? <Text style={styles.errorText}>{pinError}</Text> : null}

            <TextInput
              value={newPin}
              onChangeText={(v) => setNewPin(v.replace(/\D/g, ''))}
              placeholder={t.enterPinPlaceholder}
              placeholderTextColor="#94a3b8"
              keyboardType="numeric"
              maxLength={4}
              secureTextEntry
              style={styles.textInput}
            />
            <TextInput
              value={confirmPin}
              onChangeText={(v) => setConfirmPin(v.replace(/\D/g, ''))}
              placeholder={t.confirmPinPlaceholder}
              placeholderTextColor="#94a3b8"
              keyboardType="numeric"
              maxLength={4}
              secureTextEntry
              style={styles.textInput}
            />

            <Text style={styles.inputLabel}>{t.recoveryQuestionLabel}</Text>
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
              placeholder={t.recoveryAnswerPlaceholder}
              placeholderTextColor="#94a3b8"
              style={styles.textInput}
            />

            <TouchableOpacity style={styles.saveRatesBtn} onPress={handleSavePinSetup}>
              <Check size={16} color="#ffffff" />
              <Text style={styles.saveRatesText}>{t.enableLockBtn}</Text>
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
                  ? t.linkModalPhoneTitle
                  : linkStep === 'create'
                    ? t.linkModalCreateTitle
                    : t.linkModalVerifyTitle}
              </Text>
              <TouchableOpacity onPress={() => setShowLinkModal(false)}>
                <X size={20} color="#64748b" />
              </TouchableOpacity>
            </View>

            <Text style={styles.switchSub}>
              {linkStep === 'phone'
                ? t.linkModalPhoneDesc
                : linkStep === 'create'
                  ? t.linkModalCreateDesc
                  : t.linkModalVerifyDesc}
            </Text>

            {linkError ? <Text style={styles.errorText}>{linkError}</Text> : null}

            {linkStep === 'phone' ? (
              <>
                <TextInput
                  value={linkPhone}
                  onChangeText={(v) => setLinkPhone(v.replace(/\D/g, ''))}
                  placeholder={t.enterMobile}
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
                    {linkBusy ? t.savingShort : t.continueBtn}
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <TextInput
                  value={linkPin}
                  onChangeText={(v) => setLinkPin(v.replace(/\D/g, ''))}
                  placeholder={t.backupPinPlaceholder}
                  placeholderTextColor="#94a3b8"
                  keyboardType="numeric"
                  maxLength={4}
                  secureTextEntry
                  style={styles.textInput}
                />

                {linkStep === 'create' && (
                  <>
                    <Text style={styles.inputLabel}>{t.recoveryQuestionLabel}</Text>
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
                      placeholder={t.recoveryAnswerPlaceholder}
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
                    {linkBusy ? t.backingUpStatus : t.saveAndBackupBtn}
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
                {restoreForgotMode ? t.restoreResetTitle : t.restoreModalTitle}
              </Text>
              <TouchableOpacity onPress={() => setShowRestoreModal(false)}>
                <X size={20} color="#64748b" />
              </TouchableOpacity>
            </View>
            <Text style={styles.switchSub}>
              {restoreForgotMode ? restoreForgotQuestion : t.restoreModalDesc}
            </Text>
            {restoreError ? <Text style={styles.errorText}>{restoreError}</Text> : null}
            <TextInput
              value={restorePhone}
              onChangeText={(v) => setRestorePhone(v.replace(/\D/g, ''))}
              placeholder={t.enterMobile}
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
                  placeholder={t.recoveryAnswerPlaceholder}
                  placeholderTextColor="#94a3b8"
                  style={styles.textInput}
                />
                <TextInput
                  value={restoreForgotNewPin}
                  onChangeText={(v) => setRestoreForgotNewPin(v.replace(/\D/g, ''))}
                  placeholder={t.enterPinPlaceholder}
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
                placeholder={t.backupPinPlaceholder}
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
                {restoreBusy ? t.backingUpStatus : t.restoreBtn}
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
                {restoreForgotMode ? t.backToPin : t.forgotBackupPin}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <UpdateModal
        visible={showUpdateModal}
        release={foundRelease}
        onClose={() => setShowUpdateModal(false)}
      />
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
    fontSize: 12,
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
    fontSize: 13,
    fontWeight: '800',
    color: '#334155',
  },
  editLinkText: {
    fontSize: 13,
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
    color: '#475569',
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
    fontSize: 14,
    fontWeight: 'bold',
    color: '#1e293b',
    textTransform: 'capitalize',
  },
  rateActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  miniQtyBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniQtyText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#475569',
  },
  rateValueText: {
    width: 64,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '900',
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
    fontSize: 13,
    fontWeight: 'bold',
    color: '#475569',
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
    paddingVertical: 6,
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  switchSub: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
    lineHeight: 17,
  },
  syncBtn: {
    marginTop: 12,
    borderWidth: 1.5,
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
    paddingVertical: 11,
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
  pinActionBtn: {
    marginTop: 10,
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
    gap: 6,
  },
  cloudLinkPromptTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#92400e',
  },
  cloudLinkPromptSub: {
    fontSize: 12,
    color: '#78350f',
    lineHeight: 17,
  },
  linkAccountBtn: {
    marginTop: 4,
    backgroundColor: theme.colors.primary,
    borderRadius: 10,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  linkAccountBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  forgotLinkBtn: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  sinchaiDesc: {
    fontSize: 12,
    color: '#64748b',
    lineHeight: 17,
    marginBottom: 10,
  },
  subGroupHeading: {
    fontSize: 12,
    fontWeight: '800',
    color: theme.colors.primary,
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  sinchaiList: {
    gap: 10,
    marginBottom: 8,
  },
  sinchaiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  sinchaiLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1e293b',
  },
  sinchaiSubTag: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
  },
  sinchaiValText: {
    width: 54,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '900',
    color: '#0f172a',
  },
  resetChip: {
    backgroundColor: '#f1f5f9',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  resetChipText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#475569',
  },
  addCustomLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
  },
  addCustomLinkText: {
    fontSize: 12,
    fontWeight: '800',
    color: theme.colors.primary,
  },
  inlineAddRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  inlineAddConfirm: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
