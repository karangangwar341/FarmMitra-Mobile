import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLedgerStore } from '../lib/store';
import { translations } from '../lib/translations';
import { theme } from '../lib/theme';
import { useResponsiveLayout } from '../lib/responsive';
import { Lock, ShieldCheck, ArrowLeft, HelpCircle } from 'lucide-react-native';

export default function PinLockScreen() {
  const { currentUser, unlockWithPin, resetPinOffline, disablePin, language } = useLedgerStore();
  const { isTablet } = useResponsiveLayout();
  const t = translations[language];

  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [mode, setMode] = useState<'pin' | 'forgot'>('pin');
  const [answer, setAnswer] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  const handleDigit = (digit: string) => {
    if (pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    setErrorMsg('');

    if (next.length === 4) {
      const ok = unlockWithPin(next);
      if (!ok) {
        setErrorMsg(
          language === 'hindi'
            ? 'गलत पिन। फिर कोशिश करें।'
            : language === 'hinglish'
              ? 'Galat PIN. Dobara koshish karein.'
              : 'Incorrect PIN. Please try again.'
        );
        setPin('');
      }
    }
  };

  const handleResetPin = async () => {
    if (!answer.trim()) {
      setErrorMsg(
        language === 'hindi'
          ? 'कृपया अपना उत्तर लिखें।'
          : 'Please enter your answer.'
      );
      return;
    }
    if (newPin.length !== 4 || newPin !== confirmPin) {
      setErrorMsg(
        language === 'hindi'
          ? 'दोनों ४-अंकों के पिन एक जैसे होने चाहिए।'
          : 'Enter matching 4-digit PINs.'
      );
      return;
    }
    const ok = await resetPinOffline(answer, newPin);
    if (!ok) {
      setErrorMsg(
        language === 'hindi'
          ? 'उत्तर सही नहीं है।'
          : 'Answer did not match.'
      );
    }
  };

  const handleRemovePinViaAnswer = async () => {
    if (!answer.trim()) {
      setErrorMsg(
        language === 'hindi'
          ? 'कृपया अपना उत्तर लिखें।'
          : 'Please enter your answer.'
      );
      return;
    }
    const ok = await resetPinOffline(answer, '0000');
    if (ok) {
      await disablePin();
    } else {
      setErrorMsg(
        language === 'hindi'
          ? 'उत्तर सही नहीं है।'
          : 'Answer did not match.'
      );
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={[styles.scroll, isTablet && styles.scrollTablet]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.card, isTablet && styles.cardTablet]}>
          <View style={styles.brandHeader}>
            <View style={styles.lockBadge}>
              <Lock size={24} color={theme.colors.primary} />
            </View>
            <Text style={styles.brandTitle}>🌾 {t.appName}</Text>
            <Text style={styles.businessName}>
              {currentUser?.businessName || t.myKhataTitle}
            </Text>
          </View>

          {errorMsg ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}

          {mode === 'pin' ? (
            <View style={styles.pinSection}>
              <Text style={styles.title}>
                {language === 'hindi'
                  ? 'ऐप खोलें'
                  : language === 'hinglish'
                    ? 'App Unlock Karein'
                    : 'Unlock App'}
              </Text>
              <Text style={styles.subtitle}>
                {language === 'hindi'
                  ? 'अपना ४-अंकों का लॉक पिन डालें'
                  : language === 'hinglish'
                    ? 'Apna 4-digit lock PIN daalein'
                    : 'Enter your 4-digit lock PIN'}
              </Text>

              <View style={styles.dotsRow}>
                {[0, 1, 2, 3].map((idx) => (
                  <View
                    key={idx}
                    style={[styles.dot, idx < pin.length && styles.dotActive]}
                  />
                ))}
              </View>

              <View style={styles.grid}>
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
                  <TouchableOpacity
                    key={num}
                    style={styles.keyBtn}
                    onPress={() => handleDigit(num)}
                  >
                    <Text style={styles.keyText}>{num}</Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity
                  style={[styles.keyBtn, styles.clearBtn]}
                  onPress={() => setPin((p) => p.slice(0, -1))}
                >
                  <Text style={styles.clearText}>DEL</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.keyBtn}
                  onPress={() => handleDigit('0')}
                >
                  <Text style={styles.keyText}>0</Text>
                </TouchableOpacity>
                <View style={styles.emptyKey} />
              </View>

              {currentUser?.securityQuestion && currentUser?.securityAnswerHash ? (
                <TouchableOpacity
                  style={styles.forgotBtn}
                  onPress={() => {
                    setErrorMsg('');
                    setMode('forgot');
                  }}
                >
                  <HelpCircle size={14} color={theme.colors.primary} />
                  <Text style={styles.forgotText}>
                    {language === 'hindi'
                      ? 'पिन भूल गए?'
                      : language === 'hinglish'
                        ? 'PIN bhool gaye?'
                        : 'Forgot PIN?'}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : (
            <View style={styles.forgotSection}>
              <TouchableOpacity
                style={styles.backRow}
                onPress={() => {
                  setErrorMsg('');
                  setMode('pin');
                }}
              >
                <ArrowLeft size={18} color="#475569" />
                <Text style={styles.backText}>{t.backToPin}</Text>
              </TouchableOpacity>

              <View style={styles.questionBox}>
                <Text style={styles.questionLabel}>{t.recoveryQuestionLabel}</Text>
                <Text style={styles.questionText}>{currentUser?.securityQuestion}</Text>
              </View>

              <TextInput
                value={answer}
                onChangeText={setAnswer}
                placeholder={t.recoveryAnswerPlaceholder}
                placeholderTextColor="#94a3b8"
                style={styles.input}
              />

              <View style={styles.pinInputsRow}>
                <TextInput
                  value={newPin}
                  onChangeText={(v) => setNewPin(v.replace(/\D/g, ''))}
                  placeholder={t.enterPinPlaceholder}
                  placeholderTextColor="#94a3b8"
                  keyboardType="numeric"
                  maxLength={4}
                  secureTextEntry
                  style={[styles.input, { flex: 1 }]}
                />
                <TextInput
                  value={confirmPin}
                  onChangeText={(v) => setConfirmPin(v.replace(/\D/g, ''))}
                  placeholder={t.confirmPinPlaceholder}
                  placeholderTextColor="#94a3b8"
                  keyboardType="numeric"
                  maxLength={4}
                  secureTextEntry
                  style={[styles.input, { flex: 1 }]}
                />
              </View>

              <TouchableOpacity style={styles.primaryBtn} onPress={handleResetPin}>
                <Text style={styles.primaryBtnText}>{t.save}</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.secondaryBtn} onPress={handleRemovePinViaAnswer}>
                <Text style={styles.secondaryBtnText}>{t.turnOffPinTitle}</Text>
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.footer}>
            <ShieldCheck size={14} color="#64748b" />
            <Text style={styles.footerText}>{t.safeOnPhone}</Text>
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
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  scrollTablet: {
    alignItems: 'center',
    padding: 40,
  },
  card: {
    width: '100%',
  },
  cardTablet: {
    maxWidth: 460,
    backgroundColor: '#ffffff',
    borderRadius: 28,
    padding: 32,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 6,
  },
  brandHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  lockBadge: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: theme.colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  brandTitle: {
    fontSize: 24,
    fontWeight: '900',
    color: theme.colors.primary,
  },
  businessName: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748b',
    marginTop: 4,
  },
  errorBox: {
    backgroundColor: '#fee2e2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    borderRadius: 12,
    padding: 10,
    marginBottom: 14,
  },
  errorText: {
    color: '#dc2626',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  pinSection: {
    alignItems: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
  },
  subtitle: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 4,
    marginBottom: 20,
    textAlign: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 18,
    marginBottom: 24,
  },
  dot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#cbd5e1',
  },
  dotActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 14,
    maxWidth: 260,
  },
  keyBtn: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: {
    fontSize: 22,
    fontWeight: '800',
    color: '#1e293b',
  },
  clearBtn: {
    backgroundColor: '#f1f5f9',
  },
  clearText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#64748b',
  },
  emptyKey: {
    width: 68,
    height: 68,
  },
  forgotBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 20,
    padding: 8,
  },
  forgotText: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.primary,
  },
  forgotSection: {
    gap: 12,
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  backText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  questionBox: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 12,
    padding: 12,
  },
  questionLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.colors.primary,
    textTransform: 'uppercase',
  },
  questionText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
    marginTop: 4,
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
  pinInputsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  primaryBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 14,
  },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: '#475569',
    fontWeight: '700',
    fontSize: 13,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 28,
  },
  footerText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
  },
});
