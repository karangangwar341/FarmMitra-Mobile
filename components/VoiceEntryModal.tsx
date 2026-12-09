import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';
import { useLedgerStore } from '../lib/store';
import { translations } from '../lib/translations';
import { theme } from '../lib/theme';
import { useResponsiveLayout } from '../lib/responsive';
import {
  formatLocalizedDate,
  localizeDisplayText,
  localizeStoredTerm,
} from '../lib/localize';
import {
  parseVoiceCommandLocal,
  parseVoiceCommandSmart,
  ParsedVoiceCommand,
} from '../lib/voiceParser';
import { Mic, MicOff, Check, X, Sparkles } from 'lucide-react-native';

export default function VoiceEntryModal() {
  const { isTablet } = useResponsiveLayout();
  const {
    voiceModalOpen,
    voiceDraftText,
    closeVoiceModal,
    language,
    farmers,
    activeRates,
    sinchaiRates,
    geminiApiKey,
    addEntry,
    addPayment,
  } = useLedgerStore();

  const t = translations[language];

  const [sttLang, setSttLang] = useState<'hi-IN' | 'en-IN'>(
    language === 'hindi' ? 'hi-IN' : 'en-IN'
  );
  const [recognizing, setRecognizing] = useState(false);
  const [spokenText, setSpokenText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isAiParsing, setIsAiParsing] = useState(false);
  const [saving, setSaving] = useState(false);

  // Editable parsed fields
  const [modeIsPayment, setModeIsPayment] = useState(true);
  const [farmerId, setFarmerId] = useState('');
  const [amountText, setAmountText] = useState('');
  const [areaText, setAreaText] = useState('1');
  const [serviceKey, setServiceKey] = useState('water');
  const [cropKey, setCropKey] = useState('wheat');
  const [methodKey, setMethodKey] = useState<'CASH' | 'UPI' | 'BANK'>('CASH');
  const [dateIso, setDateIso] = useState(new Date().toISOString());
  const [usedGemini, setUsedGemini] = useState(false);

  useSpeechRecognitionEvent('start', () => {
    setRecognizing(true);
    setErrorMsg('');
  });

  useSpeechRecognitionEvent('end', () => {
    setRecognizing(false);
  });

  useSpeechRecognitionEvent('error', (event) => {
    setRecognizing(false);
    if (event.error === 'not-allowed') {
      setErrorMsg(t.voiceMicDenied);
    } else if (event.error !== 'aborted' && event.error !== 'no-speech') {
      setErrorMsg(event.message || t.voiceMicDenied);
    }
  });

  useSpeechRecognitionEvent('result', (event) => {
    const transcript = event.results?.[0]?.transcript || '';
    if (!transcript) return;
    setSpokenText(transcript);
    if (event.isFinal) {
      applyParsedText(transcript, true);
    } else {
      applyParsedText(transcript, false);
    }
  });

  const syncFormFromParsed = (p: ParsedVoiceCommand) => {
    setModeIsPayment(p.isPayment);
    if (p.farmerId) setFarmerId(p.farmerId);
    else if (!farmerId) setFarmerId('');
    setAmountText(p.amount ? p.amount.toString() : '');
    setAreaText(p.area ? p.area.toString() : '1');
    setServiceKey(p.service || 'water');
    setCropKey(p.crop || 'wheat');
    setMethodKey(p.method || 'CASH');
    setDateIso(p.dateIso);
    setUsedGemini(p.source === 'gemini');
  };

  const applyParsedText = async (text: string, allowGemini: boolean) => {
    if (!text.trim()) return;
    const localParsed = parseVoiceCommandLocal({
      text,
      farmers,
      activeRates,
      sinchaiRates,
    });
    syncFormFromParsed(localParsed);

    if (allowGemini && geminiApiKey.trim()) {
      setIsAiParsing(true);
      try {
        const smart = await parseVoiceCommandSmart({
          text,
          farmers,
          activeRates,
          sinchaiRates,
          geminiApiKey,
          language,
        });
        syncFormFromParsed(smart);
      } finally {
        setIsAiParsing(false);
      }
    }
  };

  useEffect(() => {
    if (!voiceModalOpen) {
      if (recognizing) {
        try {
          ExpoSpeechRecognitionModule.abort();
        } catch {
          // ignore
        }
      }
      return;
    }

    setSttLang(language === 'hindi' ? 'hi-IN' : 'en-IN');
    setErrorMsg('');
    if (voiceDraftText) {
      setSpokenText(voiceDraftText);
      applyParsedText(voiceDraftText, true);
    } else {
      setSpokenText('');
      setFarmerId('');
      setAmountText('');
      setAreaText('1');
      setDateIso(new Date().toISOString());
      setUsedGemini(false);
    }
  }, [voiceModalOpen, voiceDraftText]);

  const handleToggleMic = async () => {
    if (recognizing) {
      try {
        ExpoSpeechRecognitionModule.stop();
      } catch {
        setRecognizing(false);
      }
      return;
    }

    setErrorMsg('');
    try {
      const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!perm.granted) {
        setErrorMsg(t.voiceMicDenied);
        return;
      }

      ExpoSpeechRecognitionModule.start({
        lang: sttLang,
        interimResults: true,
        maxAlternatives: 1,
        continuous: false,
        contextualStrings: farmers
          .map((f) => localizeDisplayText(f.name, language))
          .filter(Boolean)
          .slice(0, 40),
      });
    } catch (err: any) {
      setErrorMsg(err?.message || t.voiceMicDenied);
    }
  };

  const selectedFarmer = useMemo(
    () => farmers.find((f) => f.id === farmerId),
    [farmers, farmerId]
  );

  const handleConfirmSave = async () => {
    if (!farmerId) {
      Alert.alert(t.voiceSelectFarmer, t.voiceNoFarmerMatch);
      return;
    }

    const numericAmount = parseFloat(amountText) || 0;
    const numericArea = Math.max(0.5, parseFloat(areaText) || 1);

    if (modeIsPayment && numericAmount <= 0) {
      Alert.alert(t.voiceAmountLabel, t.amountRequiredAlert);
      return;
    }

    setSaving(true);
    try {
      if (modeIsPayment) {
        await addPayment(
          farmerId,
          numericAmount,
          methodKey,
          dateIso,
          spokenText.trim() || undefined
        );
      } else if (serviceKey === 'remark') {
        await addEntry(
          farmerId,
          'remark',
          'other',
          1,
          numericAmount,
          dateIso,
          spokenText.trim() || undefined,
          numericAmount
        );
      } else {
        const ratePerBigha =
          numericArea > 0 && numericAmount > 0
            ? Number((numericAmount / numericArea).toFixed(2))
            : 100;
        await addEntry(
          farmerId,
          serviceKey,
          cropKey,
          numericArea,
          ratePerBigha,
          dateIso,
          spokenText.trim() || undefined,
          numericAmount > 0 ? numericAmount : undefined
        );
      }

      closeVoiceModal();
      Alert.alert(t.appName, t.voiceSavedSuccess);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={voiceModalOpen}
      transparent
      animationType={isTablet ? 'fade' : 'slide'}
      onRequestClose={closeVoiceModal}
    >
      <View style={[styles.backdrop, isTablet && styles.backdropTablet]}>
        <View style={[styles.sheet, isTablet && styles.sheetTablet]}>
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{t.voiceModalTitle}</Text>
              <Text style={styles.sub}>{t.voiceModalSub}</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={closeVoiceModal}>
              <X size={18} color="#475569" />
            </TouchableOpacity>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Mic Language Selector */}
            <View style={styles.langRow}>
              <TouchableOpacity
                style={[styles.langChip, sttLang === 'hi-IN' && styles.langChipActive]}
                onPress={() => setSttLang('hi-IN')}
              >
                <Text
                  style={[
                    styles.langChipText,
                    sttLang === 'hi-IN' && styles.langChipTextActive,
                  ]}
                >
                  हिन्दी (hi-IN)
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.langChip, sttLang === 'en-IN' && styles.langChipActive]}
                onPress={() => setSttLang('en-IN')}
              >
                <Text
                  style={[
                    styles.langChipText,
                    sttLang === 'en-IN' && styles.langChipTextActive,
                  ]}
                >
                  Hinglish / English
                </Text>
              </TouchableOpacity>
            </View>

            {/* Big Mic Trigger */}
            <TouchableOpacity
              style={[styles.micBtn, recognizing && styles.micBtnListening]}
              onPress={handleToggleMic}
            >
              <View style={[styles.micCircle, recognizing && styles.micCircleListening]}>
                {recognizing ? (
                  <MicOff size={28} color="#ffffff" />
                ) : (
                  <Mic size={28} color="#ffffff" />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.micBtnTitle}>
                  {recognizing ? t.listeningNow : t.tapMicToSpeak}
                </Text>
                <Text style={styles.micBtnSub}>
                  {recognizing ? t.stopListening : t.voiceEntrySub}
                </Text>
              </View>
            </TouchableOpacity>

            {errorMsg ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
            ) : null}

            {/* Editable Spoken Text */}
            <Text style={styles.label}>{t.spokenTextLabel}</Text>
            <TextInput
              value={spokenText}
              onChangeText={(txt) => {
                setSpokenText(txt);
                applyParsedText(txt, false);
              }}
              placeholder={t.spokenPlaceholder}
              placeholderTextColor="#94a3b8"
              style={styles.transcriptInput}
              multiline
            />

            {/* Parsed Preview Card */}
            <View style={styles.previewCard}>
              <View style={styles.previewTopRow}>
                <Text style={styles.previewHeading}>{t.voicePreviewTitle}</Text>
                {isAiParsing ? (
                  <ActivityIndicator size="small" color={theme.colors.primary} />
                ) : usedGemini ? (
                  <View style={styles.aiBadge}>
                    <Sparkles size={11} color="#7c3aed" />
                    <Text style={styles.aiBadgeText}>Gemini</Text>
                  </View>
                ) : null}
              </View>

              {/* Toggle Payment vs Work */}
              <View style={styles.modeRow}>
                <TouchableOpacity
                  style={[styles.modeChip, modeIsPayment && styles.modeChipActive]}
                  onPress={() => setModeIsPayment(true)}
                >
                  <Text
                    style={[
                      styles.modeChipText,
                      modeIsPayment && styles.modeChipTextActive,
                    ]}
                  >
                    💵 {t.receivePayment}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modeChip, !modeIsPayment && styles.modeChipActive]}
                  onPress={() => setModeIsPayment(false)}
                >
                  <Text
                    style={[
                      styles.modeChipText,
                      !modeIsPayment && styles.modeChipTextActive,
                    ]}
                  >
                    🚜 {t.addEntry}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Farmer Picker */}
              <Text style={styles.subLabel}>{t.voiceSelectFarmer}</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.farmerChipsRow}
              >
                {farmers.map((f) => {
                  const active = f.id === farmerId;
                  return (
                    <TouchableOpacity
                      key={f.id}
                      style={[styles.farmerChip, active && styles.farmerChipActive]}
                      onPress={() => setFarmerId(f.id)}
                    >
                      <Text
                        style={[
                          styles.farmerChipText,
                          active && styles.farmerChipTextActive,
                        ]}
                      >
                        {localizeDisplayText(f.name, language)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
              {!selectedFarmer ? (
                <Text style={styles.warnHint}>{t.voiceNoFarmerMatch}</Text>
              ) : null}

              {/* Amount & Details */}
              <View style={styles.detailsRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.subLabel}>{t.voiceAmountLabel}</Text>
                  <TextInput
                    value={amountText}
                    onChangeText={(v) => setAmountText(v.replace(/[^0-9.]/g, ''))}
                    keyboardType="numeric"
                    placeholder="100"
                    placeholderTextColor="#94a3b8"
                    style={styles.miniInput}
                  />
                </View>

                {!modeIsPayment && serviceKey !== 'remark' ? (
                  <View style={{ width: 95 }}>
                    <Text style={styles.subLabel}>{t.bighaUnit}</Text>
                    <TextInput
                      value={areaText}
                      onChangeText={(v) => setAreaText(v.replace(/[^0-9.]/g, ''))}
                      keyboardType="numeric"
                      style={styles.miniInput}
                    />
                  </View>
                ) : null}
              </View>

              {/* Payment Method OR Service + Crop Tag */}
              {modeIsPayment ? (
                <View style={styles.modeRow}>
                  {(['CASH', 'UPI', 'BANK'] as const).map((m) => (
                    <TouchableOpacity
                      key={m}
                      style={[styles.methodChip, methodKey === m && styles.methodChipActive]}
                      onPress={() => setMethodKey(m)}
                    >
                      <Text
                        style={[
                          styles.methodChipText,
                          methodKey === m && styles.methodChipTextActive,
                        ]}
                      >
                        {localizeStoredTerm(m, language)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : (
                <View style={styles.metaPillRow}>
                  <Text style={styles.metaPill}>
                    {t.serviceLabel}: {localizeStoredTerm(serviceKey, language)}
                  </Text>
                  {serviceKey !== 'remark' ? (
                    <Text style={styles.metaPill}>
                      {t.cropLabel}: {localizeStoredTerm(cropKey, language)}
                    </Text>
                  ) : null}
                </View>
              )}

              <Text style={styles.dateBadgeText}>
                📅 {t.dateLabel}: {formatLocalizedDate(dateIso, language)}
              </Text>
            </View>
          </ScrollView>

          <TouchableOpacity
            style={[styles.confirmBtn, (!farmerId || saving) && { opacity: 0.7 }]}
            onPress={handleConfirmSave}
            disabled={saving}
          >
            <Check size={18} color="#ffffff" />
            <Text style={styles.confirmBtnText}>
              {saving ? t.saving : t.voiceConfirmSave}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  backdropTablet: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  sheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 18,
    maxHeight: '90%',
  },
  sheetTablet: {
    borderRadius: 26,
    width: '100%',
    maxWidth: 560,
    maxHeight: '88%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0f172a',
  },
  sub: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  langRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  langChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
  },
  langChipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  langChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  langChipTextActive: {
    color: '#ffffff',
  },
  micBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#f0fdf4',
    borderWidth: 1.5,
    borderColor: theme.colors.primary,
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
  },
  micBtnListening: {
    backgroundColor: '#fef2f2',
    borderColor: '#dc2626',
  },
  micCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micCircleListening: {
    backgroundColor: '#dc2626',
  },
  micBtnTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0f172a',
  },
  micBtnSub: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '600',
    marginTop: 2,
  },
  errorBox: {
    backgroundColor: '#fef2f2',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#dc2626',
  },
  label: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
    marginBottom: 6,
  },
  transcriptInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 12,
  },
  previewCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 14,
    gap: 10,
    marginBottom: 12,
  },
  previewTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  previewHeading: {
    fontSize: 12,
    fontWeight: '900',
    color: theme.colors.primary,
    textTransform: 'uppercase',
  },
  aiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ede9fe',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  aiBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#7c3aed',
  },
  modeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  modeChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
  },
  modeChipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  modeChipText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
  },
  modeChipTextActive: {
    color: '#ffffff',
  },
  subLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
  },
  farmerChipsRow: {
    gap: 6,
    paddingVertical: 2,
  },
  farmerChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  farmerChipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  farmerChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  farmerChipTextActive: {
    color: '#ffffff',
  },
  warnHint: {
    fontSize: 11,
    color: '#d97706',
    fontWeight: '700',
  },
  detailsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  miniInput: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 16,
    fontWeight: '900',
    color: '#0f172a',
    marginTop: 4,
  },
  methodChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
  },
  methodChipActive: {
    backgroundColor: '#dcfce7',
    borderColor: '#16a34a',
  },
  methodChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  methodChipTextActive: {
    color: '#15803d',
  },
  metaPillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metaPill: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  dateBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  confirmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.colors.primary,
    borderRadius: 16,
    paddingVertical: 14,
  },
  confirmBtnText: {
    fontSize: 15,
    fontWeight: '900',
    color: '#ffffff',
  },
});
