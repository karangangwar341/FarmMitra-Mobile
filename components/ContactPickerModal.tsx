import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  Alert,
} from 'react-native';
import * as Contacts from 'expo-contacts';
import { useLedgerStore } from '../lib/store';
import { translations } from '../lib/translations';
import { theme } from '../lib/theme';
import { useResponsiveLayout } from '../lib/responsive';
import { Search, X, Check, Phone as PhoneIcon, Users, UserPlus } from 'lucide-react-native';

export interface SimpleContact {
  id: string;
  name: string;
  phone: string;
}

interface ContactPickerModalProps {
  visible: boolean;
  onClose: () => void;
  onPickSingle: (contact: { name: string; phone: string }) => void;
  onImportMany: (contacts: { name: string; phone: string }[], villageName: string) => Promise<void>;
  existingPhones: string[];
  recentVillages: string[];
}

export function normalizeIndianPhone(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length > 10) {
    return digits.slice(-10);
  }
  return digits;
}

export default function ContactPickerModal({
  visible,
  onClose,
  onPickSingle,
  onImportMany,
  existingPhones,
  recentVillages,
}: ContactPickerModalProps) {
  const { language } = useLedgerStore();
  const { isTablet } = useResponsiveLayout();
  const t = translations[language];

  const [loading, setLoading] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [contacts, setContacts] = useState<SimpleContact[]>([]);
  const [search, setSearch] = useState('');
  const [multiMode, setMultiMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [villageName, setVillageName] = useState(recentVillages[0] || '');
  const [importing, setImporting] = useState(false);

  const existingPhoneSet = useMemo(
    () => new Set(existingPhones.map((p) => normalizeIndianPhone(p)).filter(Boolean)),
    [existingPhones]
  );

  useEffect(() => {
    if (!visible) return;
    setSearch('');
    setSelectedIds([]);
    setMultiMode(false);
    if (!villageName && recentVillages.length > 0) {
      setVillageName(recentVillages[0]);
    }
    loadContacts();
  }, [visible]);

  const loadContacts = async () => {
    setLoading(true);
    setPermissionDenied(false);
    try {
      const { status } = await Contacts.requestPermissionsAsync();
      if (status !== 'granted') {
        setPermissionDenied(true);
        setLoading(false);
        return;
      }

      const { data } = await Contacts.getContactsAsync({
        fields: [Contacts.Fields.Name, Contacts.Fields.PhoneNumbers],
        sort: Contacts.SortTypes.FirstName,
      });

      const seenPhones = new Set<string>();
      const cleaned: SimpleContact[] = [];

      for (const c of data) {
        const name = (c.name || '').trim();
        const firstNumber = c.phoneNumbers?.[0]?.number;
        const phone = firstNumber ? normalizeIndianPhone(firstNumber) : '';
        if (!name || !phone || phone.length < 7) continue;
        if (seenPhones.has(phone)) continue;
        seenPhones.add(phone);

        cleaned.push({
          id: c.id || phone,
          name,
          phone,
        });
      }

      setContacts(cleaned);
    } catch (err) {
      console.error('Failed to load phone contacts', err);
    } finally {
      setLoading(false);
    }
  };

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) => c.name.toLowerCase().includes(q) || c.phone.includes(q)
    );
  }, [contacts, search]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBulkImport = async () => {
    if (selectedIds.length === 0) return;
    if (!villageName.trim()) {
      Alert.alert(t.village, t.defaultVillagePlaceholder);
      return;
    }
    const chosen = contacts
      .filter((c) => selectedIds.includes(c.id))
      .map((c) => ({ name: c.name, phone: c.phone }));

    setImporting(true);
    try {
      await onImportMany(chosen, villageName.trim());
      onClose();
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType={isTablet ? 'fade' : 'slide'}
      onRequestClose={onClose}
    >
      <View style={[styles.backdrop, isTablet && styles.backdropTablet]}>
        <View style={[styles.sheet, isTablet && styles.sheetTablet]}>
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{t.syncContactsTitle}</Text>
              <Text style={styles.subtitle}>{t.syncContactsSub}</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <X size={20} color="#475569" />
            </TouchableOpacity>
          </View>

          {/* Mode Toggle + Search */}
          <View style={styles.controlsRow}>
            <View style={styles.searchWrap}>
              <Search size={16} color="#94a3b8" />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder={t.searchContacts}
                placeholderTextColor="#94a3b8"
                style={styles.searchInput}
              />
              {search ? (
                <TouchableOpacity onPress={() => setSearch('')}>
                  <X size={15} color="#94a3b8" />
                </TouchableOpacity>
              ) : null}
            </View>

            <TouchableOpacity
              style={[styles.modeBtn, multiMode && styles.modeBtnActive]}
              onPress={() => {
                setMultiMode(!multiMode);
                setSelectedIds([]);
              }}
            >
              <Users size={15} color={multiMode ? '#ffffff' : theme.colors.primary} />
              <Text style={[styles.modeBtnText, multiMode && { color: '#ffffff' }]}>
                {multiMode ? t.cancel : 'Multi'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Bulk Village Input when Multi-Select is active */}
          {multiMode && (
            <View style={styles.villageBox}>
              <Text style={styles.villageLabel}>{t.defaultVillageLabel} *</Text>
              <TextInput
                value={villageName}
                onChangeText={setVillageName}
                placeholder={t.defaultVillagePlaceholder}
                placeholderTextColor="#94a3b8"
                style={styles.villageInput}
              />
              {recentVillages.length > 0 && (
                <View style={styles.villageChips}>
                  {recentVillages.slice(0, 6).map((v) => (
                    <TouchableOpacity
                      key={v}
                      style={[styles.vChip, villageName === v && styles.vChipActive]}
                      onPress={() => setVillageName(v)}
                    >
                      <Text
                        style={[styles.vChipText, villageName === v && styles.vChipTextActive]}
                      >
                        {v}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>
          )}

          {/* Contacts List */}
          {loading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color={theme.colors.primary} />
            </View>
          ) : permissionDenied ? (
            <View style={styles.centerBox}>
              <Text style={styles.emptyEmoji}>🔒</Text>
              <Text style={styles.emptyText}>{t.permissionDeniedContacts}</Text>
              <TouchableOpacity style={styles.retryBtn} onPress={loadContacts}>
                <Text style={styles.retryBtnText}>{t.continueBtn}</Text>
              </TouchableOpacity>
            </View>
          ) : filteredContacts.length === 0 ? (
            <View style={styles.centerBox}>
              <Text style={styles.emptyEmoji}>📒</Text>
              <Text style={styles.emptyText}>{t.noContactsFound}</Text>
            </View>
          ) : (
            <FlatList
              data={filteredContacts}
              keyExtractor={(item) => item.id}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.listContent}
              renderItem={({ item }) => {
                const alreadyExists = existingPhoneSet.has(item.phone);
                const isChecked = selectedIds.includes(item.id);

                return (
                  <TouchableOpacity
                    style={[
                      styles.contactRow,
                      isChecked && styles.contactRowSelected,
                      alreadyExists && styles.contactRowDim,
                    ]}
                    disabled={alreadyExists && multiMode}
                    onPress={() => {
                      if (multiMode) {
                        if (!alreadyExists) toggleSelect(item.id);
                      } else {
                        onPickSingle({ name: item.name, phone: item.phone });
                        onClose();
                      }
                    }}
                  >
                    {multiMode && (
                      <View style={[styles.checkbox, isChecked && styles.checkboxActive]}>
                        {isChecked && <Check size={14} color="#ffffff" />}
                      </View>
                    )}

                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>{item.name.charAt(0).toUpperCase()}</Text>
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text style={styles.contactName} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <View style={styles.phoneRow}>
                        <PhoneIcon size={11} color="#64748b" />
                        <Text style={styles.contactPhone}>{item.phone}</Text>
                      </View>
                    </View>

                    {alreadyExists ? (
                      <View style={styles.addedBadge}>
                        <Text style={styles.addedBadgeText}>{t.alreadyAdded}</Text>
                      </View>
                    ) : !multiMode ? (
                      <View style={styles.pickPill}>
                        <UserPlus size={14} color={theme.colors.primary} />
                        <Text style={styles.pickPillText}>{t.addBtn}</Text>
                      </View>
                    ) : null}
                  </TouchableOpacity>
                );
              }}
            />
          )}

          {/* Footer CTA in Multi-Select Mode */}
          {multiMode && selectedIds.length > 0 && (
            <View style={styles.footerBar}>
              <TouchableOpacity
                style={styles.importBtn}
                onPress={handleBulkImport}
                disabled={importing}
              >
                <Check size={18} color="#ffffff" />
                <Text style={styles.importBtnText}>
                  {importing
                    ? t.saving
                    : t.importSelected.replace('{count}', selectedIds.length.toString())}
                </Text>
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
    backgroundColor: 'rgba(0,0,0,0.5)',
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
    height: '86%',
    paddingTop: 18,
  },
  sheetTablet: {
    width: '100%',
    maxWidth: 580,
    height: '82%',
    borderRadius: 26,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    gap: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0f172a',
  },
  subtitle: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  searchWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0f172a',
    fontWeight: '600',
  },
  modeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 44,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.primaryLight,
  },
  modeBtnActive: {
    backgroundColor: theme.colors.primary,
  },
  modeBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: theme.colors.primary,
  },
  villageBox: {
    marginHorizontal: 18,
    marginBottom: 10,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  villageLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: theme.colors.primary,
  },
  villageInput: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: '#0f172a',
    fontWeight: '700',
  },
  villageChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  vChip: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  vChipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  vChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  vChipTextActive: {
    color: '#ffffff',
  },
  listContent: {
    paddingHorizontal: 18,
    paddingBottom: 24,
    gap: 8,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 14,
    padding: 12,
  },
  contactRowSelected: {
    borderColor: theme.colors.primary,
    backgroundColor: '#f0fdf4',
  },
  contactRowDim: {
    opacity: 0.65,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#94a3b8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: theme.colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 16,
    fontWeight: '900',
    color: theme.colors.primary,
  },
  contactName: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  contactPhone: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
  },
  pickPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.colors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  pickPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: theme.colors.primary,
  },
  addedBadge: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  addedBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748b',
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  emptyEmoji: {
    fontSize: 40,
    marginBottom: 10,
  },
  emptyText: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    fontWeight: '600',
  },
  retryBtn: {
    marginTop: 14,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },
  retryBtnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 13,
  },
  footerBar: {
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    backgroundColor: '#ffffff',
  },
  importBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  importBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900',
  },
});
