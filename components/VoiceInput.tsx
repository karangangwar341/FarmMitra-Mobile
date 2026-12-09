import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useLedgerStore } from '../lib/store';
import { translations } from '../lib/translations';
import { theme } from '../lib/theme';
import { parseVoiceCommandLocal } from '../lib/voiceParser';
import { Mic, ArrowRight } from 'lucide-react-native';

export function parseVoiceText(text: string, farmersList: any[]) {
  const { activeRates, sinchaiRates } = useLedgerStore.getState();
  return parseVoiceCommandLocal({
    text,
    farmers: farmersList,
    activeRates,
    sinchaiRates,
  });
}

interface VoiceInputProps {
  onParsedResult: (result: any) => void;
}

export default function VoiceInput({ onParsedResult }: VoiceInputProps) {
  const { farmers, language, openVoiceModal } = useLedgerStore();
  const t = translations[language];

  const presets = [
    'Aaj Ramu ka 100 bhugtan aaya',
    'Ramveer ko 3 bigha dhan sinchai',
  ];

  return (
    <View style={styles.container}>
      <TouchableOpacity style={styles.liveMicBtn} onPress={() => openVoiceModal()}>
        <Mic size={18} color="#ffffff" />
        <Text style={styles.liveMicText}>{t.tapMicToSpeak}</Text>
      </TouchableOpacity>
      <Text style={styles.subText}>{t.voiceEntrySub}</Text>

      {presets.map((preset, index) => (
        <TouchableOpacity
          key={index}
          onPress={() => onParsedResult(parseVoiceText(preset, farmers))}
          style={styles.presetCard}
        >
          <Text style={styles.presetText}>"{preset}"</Text>
          <ArrowRight size={14} color={theme.colors.primary} />
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#f0fdf4',
    borderRadius: 16,
    padding: 14,
    marginVertical: 10,
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  liveMicBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.colors.primary,
    borderRadius: 12,
    paddingVertical: 11,
    marginBottom: 8,
  },
  liveMicText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 13,
  },
  subText: {
    fontSize: 11,
    color: '#475569',
    marginBottom: 10,
  },
  presetCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 6,
  },
  presetText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0f172a',
  },
});
