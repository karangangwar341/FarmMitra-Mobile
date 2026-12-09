import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  Alert,
} from 'react-native';
import { useLedgerStore } from '../lib/store';
import { translations } from '../lib/translations';
import { theme } from '../lib/theme';
import { AppReleaseInfo, downloadAndInstallApk } from '../lib/updater';
import { DownloadCloud, X, Sparkles } from 'lucide-react-native';

interface UpdateModalProps {
  visible: boolean;
  release: AppReleaseInfo | null;
  onClose: () => void;
}

export default function UpdateModal({ visible, release, onClose }: UpdateModalProps) {
  const language = useLedgerStore((s) => s.language);
  const t = translations[language];
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);

  if (!release) return null;

  const handleInstall = async () => {
    setDownloading(true);
    setProgress(0);
    try {
      const outcome = await downloadAndInstallApk(release, (pct) => setProgress(pct));
      if (outcome === 'fallback_browser') {
        Alert.alert(t.appUpdateTitle, t.updateFailedMsg);
      }
      onClose();
    } catch {
      Alert.alert(t.appUpdateTitle, t.updateFailedMsg);
    } finally {
      setDownloading(false);
      setProgress(0);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.iconWrap}>
              <Sparkles size={20} color={theme.colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>
                {t.updateAvailableTitle.replace('{version}', release.latestVersion)}
              </Text>
              <Text style={styles.sub}>{t.updateAvailableDesc}</Text>
            </View>
            {!downloading && (
              <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                <X size={18} color="#64748b" />
              </TouchableOpacity>
            )}
          </View>

          {release.releaseNotes ? (
            <ScrollView style={styles.notesBox} showsVerticalScrollIndicator={false}>
              <Text style={styles.notesText}>{release.releaseNotes}</Text>
            </ScrollView>
          ) : null}

          {downloading ? (
            <View style={styles.progressBox}>
              <ActivityIndicator size="small" color={theme.colors.primary} />
              <Text style={styles.progressText}>
                {progress >= 100
                  ? t.installingUpdate
                  : t.downloadingUpdate.replace('{progress}', progress.toString())}
              </Text>
              <View style={styles.barBg}>
                <View style={[styles.barFill, { width: `${progress}%` }]} />
              </View>
            </View>
          ) : (
            <View style={styles.actions}>
              <TouchableOpacity style={styles.laterBtn} onPress={onClose}>
                <Text style={styles.laterText}>{t.laterBtn}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.updateBtn} onPress={handleInstall}>
                <DownloadCloud size={16} color="#ffffff" />
                <Text style={styles.updateText}>{t.updateNowBtn}</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 14,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#f0fdf4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '900',
    color: '#0f172a',
  },
  sub: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 10,
    backgroundColor: '#f1f5f9',
  },
  notesBox: {
    maxHeight: 160,
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 16,
  },
  notesText: {
    fontSize: 12,
    lineHeight: 18,
    color: '#334155',
    fontWeight: '500',
  },
  progressBox: {
    backgroundColor: '#f0fdf4',
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    gap: 8,
  },
  progressText: {
    fontSize: 13,
    fontWeight: '800',
    color: theme.colors.primary,
  },
  barBg: {
    width: '100%',
    height: 8,
    borderRadius: 99,
    backgroundColor: '#dcfce7',
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    backgroundColor: theme.colors.primary,
    borderRadius: 99,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  laterBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
  },
  laterText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  updateBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: theme.colors.primary,
  },
  updateText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ffffff',
  },
});
