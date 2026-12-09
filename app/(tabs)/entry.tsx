import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  useLedgerStore,
  BUILTIN_IRRIGATION_TYPES,
  BUILTIN_CROP_KEYS,
  resolveSinchaiRate,
} from '../../lib/store';
import { translations } from '../../lib/translations';
import { theme } from '../../lib/theme';
import { useResponsiveLayout } from '../../lib/responsive';
import {
  ArrowLeft,
  Check,
  Search,
  NotebookPen,
  X,
  Droplet,
  Tractor,
  ShieldAlert,
  Wheat,
  Users,
} from 'lucide-react-native';

const SERVICES = [
  { key: 'water', emoji: '💧', Icon: Droplet, color: '#1d4ed8', bg: '#dbeafe' },
  { key: 'tractor', emoji: '🚜', Icon: Tractor, color: '#b45309', bg: '#fef3c7' },
  { key: 'spray', emoji: '🌿', Icon: ShieldAlert, color: '#15803d', bg: '#dcfce7' },
  { key: 'seeds', emoji: '🌾', Icon: Wheat, color: '#7c3aed', bg: '#ede9fe' },
  { key: 'labor', emoji: '👷', Icon: Users, color: '#0f766e', bg: '#ccfbf1' },
];

const BUILTIN_CROPS = [
  { key: 'wheat', emoji: '🌾' },
  { key: 'paddy', emoji: '🌿' },
  { key: 'potato', emoji: '🥔' },
  { key: 'sugarcane', emoji: '🎋' },
  { key: 'mustard', emoji: '🌻' },
  { key: 'maize', emoji: '🌽' },
  { key: 'mentha', emoji: '🌱' },
  { key: 'vegetables', emoji: '🥬' },
  { key: 'other', emoji: '🪴' },
];

export default function AddServiceEntryPage() {
  const router = useRouter();
  const { farmerId: paramFarmerId } = useLocalSearchParams<{ farmerId?: string }>();
  const { isSplitView } = useResponsiveLayout();
  const { farmers, activeRates, sinchaiRates, addEntry, language } = useLedgerStore();
  const t = translations[language];

  const [selectedFarmerId, setSelectedFarmerId] = useState(paramFarmerId || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedService, setSelectedService] = useState('');
  const [selectedIrrigationType, setSelectedIrrigationType] = useState('default');
  const [selectedCrop, setSelectedCrop] = useState('wheat');
  const [area, setArea] = useState(1);
  const [customRate, setCustomRate] = useState<number | null>(null);
  const [entryDate, setEntryDate] = useState(new Date());
  const [notes, setNotes] = useState('');
  const [showNotes, setShowNotes] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [entryMode, setEntryMode] = useState<'service' | 'remark'>('service');
  const [manualAmount, setManualAmount] = useState('');

  useEffect(() => {
    if (paramFarmerId) {
      setSelectedFarmerId(paramFarmerId);
    }
  }, [paramFarmerId]);

  useEffect(() => {
    if (activeRates.length > 0 && !selectedService) {
      setSelectedService(activeRates[0].name);
    }
  }, [activeRates, selectedService]);

  const irrigationOptions = useMemo(() => {
    const builtIn = BUILTIN_IRRIGATION_TYPES.map((k) => ({
      key: k,
      label: (t[k as keyof typeof t] as string) || k,
      rate: sinchaiRates.byIrrigationType[k],
    }));
    const custom = (sinchaiRates.customIrrigationTypes || []).map((c) => ({
      key: c.key,
      label: c.label,
      rate: sinchaiRates.byIrrigationType[c.key],
    }));
    return [
      { key: 'default', label: t.sinchaiDefault, rate: null as number | null },
      ...builtIn,
      ...custom,
    ];
  }, [sinchaiRates, t]);

  const cropOptions = useMemo(() => {
    const builtIn = BUILTIN_CROP_KEYS.map((k) => {
      const meta = BUILTIN_CROPS.find((c) => c.key === k);
      return {
        key: k,
        emoji: meta?.emoji || '🌾',
        label: (t[k as keyof typeof t] as string) || k,
        rate: sinchaiRates.byCrop[k],
      };
    });
    const custom = (sinchaiRates.customCrops || []).map((c) => ({
      key: c.key,
      emoji: '🌱',
      label: c.label,
      rate: sinchaiRates.byCrop[c.key],
    }));
    return [...builtIn, ...custom];
  }, [sinchaiRates, t]);

  const selectedFarmer = useMemo(
    () => farmers.find((f) => f.id === selectedFarmerId),
    [farmers, selectedFarmerId]
  );

  const filteredFarmers = useMemo(
    () =>
      farmers.filter(
        (f) =>
          f.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (f.villageName || '').toLowerCase().includes(searchQuery.toLowerCase())
      ),
    [farmers, searchQuery]
  );

  const resolvedRate = resolveSinchaiRate(
    selectedService,
    selectedIrrigationType,
    selectedCrop,
    activeRates,
    sinchaiRates
  );
  const rate = customRate ?? resolvedRate.rate;
  const totalAmount =
    entryMode === 'service'
      ? Number((area * rate).toFixed(2))
      : Number(manualAmount) || 0;

  const selectedServiceInfo =
    SERVICES.find((s) => s.key === selectedService) || SERVICES[0];
  const selectedServiceLabel =
    (t[selectedService as keyof typeof t] as string) || selectedService;
  const selectedCropInfo = cropOptions.find((c) => c.key === selectedCrop) || cropOptions[0];
  const selectedCropLabel = selectedCropInfo?.label || selectedCrop;
  const selectedIrrigationInfo = irrigationOptions.find(
    (item) => item.key === selectedIrrigationType
  );

  const handleAreaChange = (delta: number) =>
    setArea((prev) => Math.max(0.5, Number((prev + delta).toFixed(1))));

  const handleDateChange = (days: number) => {
    const d = new Date(entryDate);
    d.setDate(d.getDate() + days);
    setEntryDate(d);
  };

  const handleSave = async () => {
    if (!selectedFarmerId) {
      Alert.alert(t.selectFarmer, t.selectFarmerAlert);
      return;
    }
    if (entryMode === 'remark' && !notes.trim()) {
      Alert.alert(t.remarkNoteLabel, t.remarkRequiredAlert);
      return;
    }
    if (entryMode === 'remark' && (!manualAmount || Number(manualAmount) <= 0)) {
      Alert.alert(t.totalAmountLabel, t.amountRequiredAlert);
      return;
    }
    try {
      setIsSaving(true);
      if (entryMode === 'remark') {
        const amt = Number(manualAmount);
        await addEntry(
          selectedFarmerId,
          t.remarkModeLabel,
          t.other,
          1,
          amt,
          entryDate.toISOString(),
          notes.trim(),
          amt
        );
      } else {
        const typeNote =
          selectedService === 'water' && selectedIrrigationType !== 'default'
            ? `${selectedIrrigationInfo?.label || selectedIrrigationType}`
            : '';
        const finalNotes = [typeNote, notes.trim()].filter(Boolean).join(' • ');
        await addEntry(
          selectedFarmerId,
          selectedService,
          selectedCrop,
          area,
          rate,
          entryDate.toISOString(),
          finalNotes || undefined
        );
      }
      if (isSplitView) {
        router.push({
          pathname: '/(tabs)/farmers',
          params: { selectedFarmerId },
        });
      } else {
        router.push(`/farmer/${selectedFarmerId}`);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSaving(false);
    }
  };

  const renderFarmerSelector = () =>
    !selectedFarmer ? (
      <View style={styles.searchCard}>
        <View style={styles.searchHeader}>
          <Search size={18} color="#94a3b8" />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={t.searchFarmer}
            placeholderTextColor="#94a3b8"
            style={styles.searchInput}
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <X size={16} color="#94a3b8" />
            </TouchableOpacity>
          ) : null}
        </View>

        <ScrollView
          nestedScrollEnabled
          style={[styles.resultsList, isSplitView && { maxHeight: 280 }]}
        >
          {filteredFarmers.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyResultsText}>{t.noFarmerFound}</Text>
              <TouchableOpacity
                style={styles.quickAddFarmerBtn}
                onPress={() =>
                  router.push({
                    pathname: '/(tabs)/farmers',
                    params: { openAdd: '1' },
                  })
                }
              >
                <Text style={styles.quickAddFarmerText}>{t.addFarmerQuickBtn}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            filteredFarmers.map((farmer) => (
              <TouchableOpacity
                key={farmer.id}
                onPress={() => setSelectedFarmerId(farmer.id)}
                style={styles.farmerSelectBtn}
              >
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{farmer.name.charAt(0)}</Text>
                </View>
                <View>
                  <Text style={styles.farmerName}>{farmer.name}</Text>
                  <Text style={styles.farmerVillage}>
                    📍 {farmer.villageName || t.unknownVillage}
                  </Text>
                </View>
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      </View>
    ) : (
      <View style={styles.selectedFarmerCard}>
        <View style={styles.selectedLeft}>
          <View style={styles.avatarLarge}>
            <Text style={styles.avatarTextLarge}>{selectedFarmer.name.charAt(0)}</Text>
          </View>
          <View>
            <Text style={styles.selectedName}>{selectedFarmer.name}</Text>
            <Text style={styles.selectedVillage}>
              📍 {selectedFarmer.villageName || t.unknownVillage}
            </Text>
          </View>
        </View>
        <TouchableOpacity style={styles.changeBtn} onPress={() => setSelectedFarmerId('')}>
          <Text style={styles.changeBtnText}>{t.changeBtn}</Text>
        </TouchableOpacity>
      </View>
    );

  // ── TABLET TWO-COLUMN WORKBENCH ──
  if (isSplitView) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'right', 'bottom']}>
        <View style={styles.tabletTopBar}>
          <View>
            <Text style={styles.headerTitle}>{t.addEntry}</Text>
            <Text style={styles.headerSubtitle}>
              {entryMode === 'service' ? t.newWorkSub : t.remarkModeSub}
            </Text>
          </View>

          <View style={[styles.toggleRow, { width: 340, marginBottom: 0 }]}>
            <TouchableOpacity
              style={[styles.toggleBtn, entryMode === 'service' && styles.toggleBtnActive]}
              onPress={() => setEntryMode('service')}
            >
              <Text
                style={[styles.toggleText, entryMode === 'service' && styles.toggleTextActive]}
              >
                🚜 {t.serviceModeLabel}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.toggleBtn, entryMode === 'remark' && styles.toggleBtnActive]}
              onPress={() => setEntryMode('remark')}
            >
              <Text
                style={[styles.toggleText, entryMode === 'remark' && styles.toggleTextActive]}
              >
                📝 {t.remarkModeLabel}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView
          contentContainerStyle={styles.tabletScroll}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.tabletColumns}>
            <View style={styles.tabletLeftCol}>
              <Text style={styles.label}>1. {t.selectFarmer}</Text>
              {renderFarmerSelector()}

              {entryMode === 'service' && activeRates.length > 0 && (
                <View style={styles.card}>
                  <Text style={styles.label}>2. {t.whichWork}</Text>
                  <View style={styles.tabletGridWrap}>
                    {activeRates.map((service) => {
                      const info = SERVICES.find((s) => s.key === service.name) || SERVICES[0];
                      const isActive = selectedService === service.name;
                      const label = (t[service.name as keyof typeof t] as string) || service.name;
                      return (
                        <TouchableOpacity
                          key={service.name}
                          style={[
                            styles.tabletServiceTile,
                            isActive && { borderColor: info.color, backgroundColor: info.bg },
                          ]}
                          onPress={() => {
                            setSelectedService(service.name);
                            setCustomRate(null);
                          }}
                        >
                          <Text style={styles.serviceEmoji}>{info.emoji}</Text>
                          <Text
                            style={[styles.serviceChipLabel, isActive && { color: info.color }]}
                            numberOfLines={1}
                          >
                            {label}
                          </Text>
                          <Text
                            style={[styles.serviceChipRate, isActive && { color: info.color }]}
                          >
                            ₹{service.rate}
                            {t.perBigha}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}

              {entryMode === 'service' && selectedService === 'water' && (
                <View style={styles.card}>
                  <Text style={styles.label}>{t.irrigationTypeLabel}</Text>
                  <View style={styles.tabletGridWrap}>
                    {irrigationOptions.map((opt) => {
                      const isActive = selectedIrrigationType === opt.key;
                      return (
                        <TouchableOpacity
                          key={opt.key}
                          onPress={() => {
                            setSelectedIrrigationType(opt.key);
                            setCustomRate(null);
                          }}
                          style={[styles.tabletCropTile, isActive && styles.cropChipActive]}
                        >
                          <Text style={[styles.cropLabel, isActive && styles.cropLabelActive]}>
                            💧 {opt.label}
                            {opt.rate ? ` (₹${opt.rate})` : ''}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}

              {entryMode === 'service' && (
                <View style={styles.card}>
                  <Text style={styles.label}>3. {t.whichCrop}</Text>
                  <View style={styles.tabletGridWrap}>
                    {cropOptions.map((crop) => {
                      const isActive = selectedCrop === crop.key;
                      const showCustomBadge = selectedService === 'water' && crop.rate;
                      return (
                        <TouchableOpacity
                          key={crop.key}
                          onPress={() => {
                            setSelectedCrop(crop.key);
                            setCustomRate(null);
                          }}
                          style={[
                            styles.tabletCropTile,
                            isActive && styles.cropChipActive,
                          ]}
                        >
                          <Text style={styles.cropEmoji}>{crop.emoji}</Text>
                          <Text style={[styles.cropLabel, isActive && styles.cropLabelActive]}>
                            {crop.label}
                            {showCustomBadge ? ` • ₹${crop.rate}` : ''}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}

              {entryMode === 'remark' && (
                <View style={styles.card}>
                  <Text style={styles.label}>{t.totalAmountLabel}</Text>
                  <View style={styles.amountInputWrap}>
                    <Text style={styles.rupeePrefix}>₹</Text>
                    <TextInput
                      keyboardType="numeric"
                      value={manualAmount}
                      onChangeText={setManualAmount}
                      placeholder="0"
                      placeholderTextColor="#94a3b8"
                      style={styles.amountInput}
                    />
                  </View>
                </View>
              )}
            </View>

            <View style={styles.tabletRightCol}>
              {entryMode === 'service' && (
                <View style={styles.card}>
                  <Text style={styles.labelCenter}>{t.howMuchBigha}</Text>
                  <View style={styles.stepperContainer}>
                    <TouchableOpacity
                      style={styles.stepBtn}
                      onPress={() => handleAreaChange(-1)}
                    >
                      <Text style={styles.stepBtnText}>−</Text>
                    </TouchableOpacity>

                    <View style={styles.valWrap}>
                      <Text style={styles.stepperVal}>{area}</Text>
                      <Text style={styles.stepperSub}>{t.bighaUnit}</Text>

                      <View style={styles.rateEditRow}>
                        <Text style={styles.rateEditText}>{t.rateLabel}: ₹</Text>
                        <TextInput
                          keyboardType="numeric"
                          value={rate.toString()}
                          onChangeText={(val) =>
                            setCustomRate(Math.max(0, parseFloat(val) || 0))
                          }
                          style={styles.rateEditInput}
                        />
                        <Text style={styles.rateEditText}>{t.perBigha}</Text>
                      </View>
                    </View>

                    <TouchableOpacity
                      style={[styles.stepBtn, styles.stepBtnActive]}
                      onPress={() => handleAreaChange(1)}
                    >
                      <Text style={[styles.stepBtnText, { color: '#ffffff' }]}>+</Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.presetsRow}>
                    {[0.5, 1, 2, 3, 5].map((val) => (
                      <TouchableOpacity
                        key={val}
                        onPress={() => setArea(val)}
                        style={[styles.presetChip, area === val && styles.presetChipActive]}
                      >
                        <Text
                          style={[
                            styles.presetChipText,
                            area === val && styles.presetChipTextActive,
                          ]}
                        >
                          {val}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}

              <View style={styles.card}>
                <Text style={styles.label}>{t.entryDateLabel}</Text>
                <View style={[styles.stepperContainer, { marginBottom: 12 }]}>
                  <TouchableOpacity
                    style={styles.stepBtn}
                    onPress={() => handleDateChange(-1)}
                  >
                    <Text style={styles.stepBtnText}>←</Text>
                  </TouchableOpacity>

                  <View style={styles.valWrap}>
                    <Text style={styles.dateValText}>
                      {entryDate.toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                      })}
                    </Text>
                    <Text style={styles.dateSubText}>
                      {entryDate.toLocaleDateString('en-IN', {
                        weekday: 'long',
                        year: 'numeric',
                      })}
                    </Text>
                  </View>

                  <TouchableOpacity
                    style={styles.stepBtn}
                    onPress={() => handleDateChange(1)}
                  >
                    <Text style={styles.stepBtnText}>→</Text>
                  </TouchableOpacity>
                </View>

                <TextInput
                  value={notes}
                  onChangeText={setNotes}
                  placeholder={t.addNoteBtn}
                  placeholderTextColor="#94a3b8"
                  style={styles.notesArea}
                  multiline
                  numberOfLines={2}
                />
              </View>

              <View style={styles.receiptCard}>
                <Text style={styles.receiptHeading}>{t.billSummaryTitle}</Text>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptKey}>{t.farmerLabel}</Text>
                  <Text style={styles.receiptVal}>
                    {selectedFarmer?.name || t.notSelectedYet}
                  </Text>
                </View>
                {entryMode === 'service' ? (
                  <>
                    <View style={styles.receiptRow}>
                      <Text style={styles.receiptKey}>{t.workAndCrop}</Text>
                      <Text style={styles.receiptVal}>
                        {selectedServiceInfo.emoji} {selectedServiceLabel} •{' '}
                        {selectedCropInfo.emoji} {selectedCropLabel}
                      </Text>
                    </View>
                    <View style={styles.receiptRow}>
                      <Text style={styles.receiptKey}>{t.calculationLabel}</Text>
                      <Text style={styles.receiptVal}>
                        {area} {t.bighaUnit} × ₹{rate}
                      </Text>
                    </View>
                  </>
                ) : null}

                <View style={styles.receiptDivider} />

                <View style={styles.receiptTotalRow}>
                  <Text style={styles.receiptTotalLabel}>{t.totalAmountLabel}</Text>
                  <Text style={styles.receiptTotalVal}>
                    ₹{totalAmount.toLocaleString('en-IN')}
                  </Text>
                </View>

                <TouchableOpacity
                  style={[
                    styles.tabletSaveBtn,
                    (!selectedFarmerId || isSaving) && { opacity: 0.55 },
                  ]}
                  onPress={handleSave}
                  disabled={!selectedFarmerId || isSaving}
                >
                  <Check size={20} color={theme.colors.primary} />
                  <Text style={styles.tabletSaveBtnText}>
                    {isSaving ? t.savingShort : t.saveEntry}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ── MOBILE PHONE LAYOUT ──
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <ArrowLeft size={20} color="#0f172a" />
        </TouchableOpacity>
        <View>
          <Text style={styles.headerTitle}>{t.addEntry}</Text>
          <Text style={styles.headerSubtitle}>
            {entryMode === 'service' ? t.newWorkSub : t.remarkModeSub}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.toggleRow}>
          <TouchableOpacity
            style={[styles.toggleBtn, entryMode === 'service' && styles.toggleBtnActive]}
            onPress={() => setEntryMode('service')}
          >
            <Text style={[styles.toggleText, entryMode === 'service' && styles.toggleTextActive]}>
              🚜 {t.serviceModeLabel}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toggleBtn, entryMode === 'remark' && styles.toggleBtnActive]}
            onPress={() => setEntryMode('remark')}
          >
            <Text style={[styles.toggleText, entryMode === 'remark' && styles.toggleTextActive]}>
              📝 {t.remarkModeLabel}
            </Text>
          </TouchableOpacity>
        </View>

        {renderFarmerSelector()}

        {selectedFarmer && entryMode === 'remark' ? (
          <View style={styles.card}>
            <Text style={styles.label}>{t.totalAmountLabel}</Text>
            <View style={styles.amountInputWrap}>
              <Text style={styles.rupeePrefix}>₹</Text>
              <TextInput
                keyboardType="numeric"
                value={manualAmount}
                onChangeText={setManualAmount}
                placeholder="0"
                placeholderTextColor="#94a3b8"
                style={styles.amountInput}
              />
            </View>
          </View>
        ) : null}

        {selectedFarmer && activeRates.length > 0 && entryMode === 'service' ? (
          <View style={styles.serviceSection}>
            <Text style={styles.label}>{t.whichWork}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.serviceRow}>
              {activeRates.map((service) => {
                const info = SERVICES.find((s) => s.key === service.name) || SERVICES[0];
                const isActive = selectedService === service.name;
                const label = (t[service.name as keyof typeof t] as string) || service.name;
                return (
                  <TouchableOpacity
                    key={service.name}
                    style={[
                      styles.serviceChip,
                      isActive && { borderColor: info.color, backgroundColor: info.bg },
                    ]}
                    onPress={() => {
                      setSelectedService(service.name);
                      setCustomRate(null);
                    }}
                  >
                    <Text style={styles.serviceEmoji}>{info.emoji}</Text>
                    <Text style={[styles.serviceChipLabel, isActive && { color: info.color }]}>
                      {label}
                    </Text>
                    <Text style={[styles.serviceChipRate, isActive && { color: info.color }]}>
                      ₹{service.rate}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {selectedFarmer && entryMode === 'service' ? (
          <View style={styles.card}>
            <Text style={styles.labelCenter}>{t.howMuchBigha}</Text>
            <View style={styles.stepperContainer}>
              <TouchableOpacity style={styles.stepBtn} onPress={() => handleAreaChange(-1)}>
                <Text style={styles.stepBtnText}>−</Text>
              </TouchableOpacity>

              <View style={styles.valWrap}>
                <Text style={styles.stepperVal}>{area}</Text>
                <Text style={styles.stepperSub}>{t.bighaUnit}</Text>

                <View style={styles.rateEditRow}>
                  <Text style={styles.rateEditText}>{t.rateLabel}: ₹</Text>
                  <TextInput
                    keyboardType="numeric"
                    value={rate.toString()}
                    onChangeText={(val) => setCustomRate(Math.max(0, parseFloat(val) || 0))}
                    style={styles.rateEditInput}
                  />
                  <Text style={styles.rateEditText}>{t.perBigha}</Text>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.stepBtn, styles.stepBtnActive]}
                onPress={() => handleAreaChange(1)}
              >
                <Text style={[styles.stepBtnText, { color: '#ffffff' }]}>+</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.presetsRow}>
              {[0.5, 1, 2, 3, 5].map((val) => (
                <TouchableOpacity
                  key={val}
                  onPress={() => setArea(val)}
                  style={[styles.presetChip, area === val && styles.presetChipActive]}
                >
                  <Text
                    style={[styles.presetChipText, area === val && styles.presetChipTextActive]}
                  >
                    {val}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ) : null}

        {selectedFarmer && entryMode === 'service' && selectedService === 'water' ? (
          <View style={styles.serviceSection}>
            <Text style={styles.label}>{t.irrigationTypeLabel}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.serviceRow}>
              {irrigationOptions.map((opt) => {
                const isActive = selectedIrrigationType === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    onPress={() => {
                      setSelectedIrrigationType(opt.key);
                      setCustomRate(null);
                    }}
                    style={[styles.cropChip, isActive && styles.cropChipActive]}
                  >
                    <Text style={styles.cropEmoji}>💧</Text>
                    <Text style={[styles.cropLabel, isActive && styles.cropLabelActive]}>
                      {opt.label}
                      {opt.rate ? ` ₹${opt.rate}` : ''}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {selectedFarmer && entryMode === 'service' ? (
          <View style={styles.serviceSection}>
            <Text style={styles.label}>{t.whichCrop}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.serviceRow}>
              {cropOptions.map((crop) => {
                const isActive = selectedCrop === crop.key;
                const showCustomBadge = selectedService === 'water' && crop.rate;
                return (
                  <TouchableOpacity
                    key={crop.key}
                    onPress={() => {
                      setSelectedCrop(crop.key);
                      setCustomRate(null);
                    }}
                    style={[styles.cropChip, isActive && styles.cropChipActive]}
                  >
                    <Text style={styles.cropEmoji}>{crop.emoji}</Text>
                    <Text style={[styles.cropLabel, isActive && styles.cropLabelActive]}>
                      {crop.label}
                      {showCustomBadge ? ` ₹${crop.rate}` : ''}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {selectedFarmer ? (
          <View style={styles.card}>
            <Text style={styles.label}>{t.entryDateLabel}</Text>
            <View style={styles.stepperContainer}>
              <TouchableOpacity style={styles.stepBtn} onPress={() => handleDateChange(-1)}>
                <Text style={styles.stepBtnText}>←</Text>
              </TouchableOpacity>

              <View style={styles.valWrap}>
                <Text style={styles.dateValText}>
                  {entryDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                </Text>
                <Text style={styles.dateSubText}>
                  {entryDate.toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric' })}
                </Text>
              </View>

              <TouchableOpacity style={styles.stepBtn} onPress={() => handleDateChange(1)}>
                <Text style={styles.stepBtnText}>→</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {selectedFarmer ? (
          <View style={styles.notesSection}>
            {entryMode === 'service' && !showNotes ? (
              <TouchableOpacity style={styles.addNotesBtn} onPress={() => setShowNotes(true)}>
                <NotebookPen size={16} color="#94a3b8" />
                <Text style={styles.addNotesText}>{t.addNoteBtn}</Text>
              </TouchableOpacity>
            ) : (
              <View>
                <Text style={styles.label}>
                  {t.remarkNoteLabel}{' '}
                  {entryMode === 'remark' && <Text style={{ color: theme.colors.danger }}>*</Text>}
                </Text>
                <TextInput
                  value={notes}
                  onChangeText={setNotes}
                  placeholder={t.addNoteBtn}
                  placeholderTextColor="#94a3b8"
                  style={styles.notesArea}
                  multiline
                  numberOfLines={3}
                />
              </View>
            )}
          </View>
        ) : null}
      </ScrollView>

      {selectedFarmerId ? (
        <View style={styles.saveBarContainer}>
          <View style={styles.saveBar}>
            <View>
              <Text style={styles.saveBarLabel}>{t.totalAmountLabel}</Text>
              <Text style={styles.saveBarVal}>₹{totalAmount.toLocaleString('en-IN')}</Text>
              <Text style={styles.saveBarSub} numberOfLines={1}>
                {entryMode === 'service'
                  ? `${area} ${t.bighaUnit} × ₹${rate}`
                  : notes || t.remarkModeLabel}
              </Text>
            </View>

            <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={isSaving}>
              <Check size={20} color={theme.colors.primary} />
              <Text style={styles.saveBtnText}>{isSaving ? t.savingShort : t.saveNow}</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f0fdf4',
  },
  tabletTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#dcfce7',
  },
  tabletScroll: {
    padding: 20,
    paddingBottom: 36,
  },
  tabletColumns: {
    flexDirection: 'row',
    gap: 18,
    alignItems: 'flex-start',
  },
  tabletLeftCol: {
    flex: 1.15,
  },
  tabletRightCol: {
    flex: 1,
  },
  tabletGridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  tabletServiceTile: {
    width: '31%',
    minWidth: 105,
    borderRadius: 14,
    padding: 12,
    backgroundColor: '#f8fafc',
    borderColor: '#cbd5e1',
    borderWidth: 1.5,
    alignItems: 'center',
    gap: 4,
  },
  tabletCropTile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: '#f8fafc',
    borderColor: '#cbd5e1',
    borderWidth: 1,
    borderRadius: 12,
  },
  receiptCard: {
    backgroundColor: theme.colors.primaryDark,
    borderRadius: 22,
    padding: 20,
    gap: 10,
  },
  receiptHeading: {
    fontSize: 11,
    fontWeight: '800',
    color: 'rgba(204,251,241,0.8)',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  receiptKey: {
    fontSize: 12,
    color: 'rgba(204,251,241,0.75)',
  },
  receiptVal: {
    fontSize: 13,
    fontWeight: '800',
    color: '#ffffff',
  },
  receiptDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.18)',
    marginVertical: 4,
  },
  receiptTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  receiptTotalLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ccfbf1',
  },
  receiptTotalVal: {
    fontSize: 28,
    fontWeight: '900',
    color: '#ffffff',
  },
  tabletSaveBtn: {
    marginTop: 6,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  tabletSaveBtnText: {
    fontSize: 14,
    fontWeight: '900',
    color: theme.colors.primary,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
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
    paddingHorizontal: 16,
    paddingBottom: 160,
  },
  toggleRow: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 14,
    padding: 4,
    marginBottom: 16,
    gap: 4,
  },
  toggleBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 10,
  },
  toggleBtnActive: {
    backgroundColor: theme.colors.primary,
  },
  toggleText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#475569',
  },
  toggleTextActive: {
    color: '#ffffff',
  },
  searchCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 20,
    overflow: 'hidden',
    marginBottom: 16,
  },
  searchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    height: 54,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
  },
  resultsList: {
    maxHeight: 220,
    padding: 8,
  },
  emptyBox: {
    alignItems: 'center',
    padding: 18,
    gap: 10,
  },
  emptyResultsText: {
    textAlign: 'center',
    color: '#64748b',
    fontSize: 13,
  },
  quickAddFarmerBtn: {
    backgroundColor: theme.colors.primaryLight,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  quickAddFarmerText: {
    color: theme.colors.primary,
    fontWeight: '800',
    fontSize: 13,
  },
  farmerSelectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderColor: '#f1f5f9',
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginBottom: 6,
    gap: 12,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  farmerName: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  farmerVillage: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  selectedFarmerCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 20,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  selectedLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarLarge: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarTextLarge: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: 'bold',
  },
  selectedName: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0f172a',
  },
  selectedVillage: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  changeBtn: {
    backgroundColor: theme.colors.primaryLight,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  changeBtnText: {
    color: theme.colors.primary,
    fontWeight: 'bold',
    fontSize: 12,
  },
  card: {
    backgroundColor: '#ffffff',
    borderColor: '#cbd5e1',
    borderWidth: 1,
    borderRadius: 20,
    padding: 18,
    marginBottom: 16,
  },
  label: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 8,
  },
  amountInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 16,
    paddingHorizontal: 14,
  },
  rupeePrefix: {
    fontSize: 24,
    fontWeight: '900',
    color: '#475569',
    marginRight: 6,
  },
  amountInput: {
    flex: 1,
    fontSize: 24,
    fontWeight: '900',
    color: '#0f172a',
    paddingVertical: 12,
  },
  serviceSection: {
    marginBottom: 16,
  },
  serviceRow: {
    flexDirection: 'row',
  },
  serviceChip: {
    minWidth: 94,
    borderRadius: 16,
    padding: 10,
    backgroundColor: '#ffffff',
    borderColor: '#cbd5e1',
    borderWidth: 1.5,
    alignItems: 'center',
    marginRight: 8,
    gap: 4,
  },
  serviceEmoji: {
    fontSize: 22,
  },
  serviceChipLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
  },
  serviceChipRate: {
    fontSize: 10,
    color: '#64748b',
  },
  labelCenter: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
    textTransform: 'uppercase',
    textAlign: 'center',
    marginBottom: 16,
  },
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#f1f5f9',
    borderColor: '#cbd5e1',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  stepBtnText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  valWrap: {
    alignItems: 'center',
  },
  stepperVal: {
    fontSize: 52,
    fontWeight: '900',
    color: '#0f172a',
  },
  stepperSub: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '700',
    marginTop: 2,
  },
  rateEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
  },
  rateEditText: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
  },
  rateEditInput: {
    width: 64,
    backgroundColor: theme.colors.primaryLight,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 6,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: 'bold',
    color: theme.colors.primary,
  },
  presetsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 18,
  },
  presetChip: {
    flex: 1,
    height: 38,
    marginHorizontal: 3,
    backgroundColor: '#f1f5f9',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  presetChipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
  },
  presetChipTextActive: {
    color: '#ffffff',
  },
  cropChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    backgroundColor: '#ffffff',
    borderColor: '#cbd5e1',
    borderWidth: 1,
    borderRadius: 12,
    marginRight: 8,
  },
  cropChipActive: {
    backgroundColor: '#0f172a',
    borderColor: '#0f172a',
  },
  cropEmoji: {
    fontSize: 16,
  },
  cropLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
  },
  cropLabelActive: {
    color: '#ffffff',
  },
  dateValText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  dateSubText: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  notesSection: {
    marginBottom: 16,
  },
  addNotesBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#cbd5e1',
    gap: 8,
  },
  addNotesText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#64748b',
  },
  notesArea: {
    backgroundColor: '#ffffff',
    borderColor: '#cbd5e1',
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    fontSize: 13,
    fontWeight: '500',
    color: '#0f172a',
    marginTop: 6,
    textAlignVertical: 'top',
  },
  saveBarContainer: {
    position: 'absolute',
    bottom: 20,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
  },
  saveBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.primaryDark,
    borderRadius: 24,
    paddingVertical: 14,
    paddingHorizontal: 18,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 6,
  },
  saveBarLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: 'rgba(204,251,241,0.8)',
    textTransform: 'uppercase',
  },
  saveBarVal: {
    fontSize: 26,
    fontWeight: '900',
    color: '#ffffff',
    marginTop: 2,
  },
  saveBarSub: {
    fontSize: 10,
    color: 'rgba(204,251,241,0.75)',
    marginTop: 2,
    maxWidth: 160,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  saveBtnText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: theme.colors.primary,
  },
});
