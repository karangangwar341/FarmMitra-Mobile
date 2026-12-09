import { AppState } from 'react-native';
import { create } from 'zustand';
import NetInfo from '@react-native-community/netinfo';
import {
  localDB,
  LocalFarmer,
  LocalEntry,
  LocalPayment,
  LocalVillage,
  LocalAllocation,
  SyncQueueItem,
} from './db';
import { reconstructLedgerFIFO } from './fifo';
import { Language } from './translations';
import { createLocalUserId, sha256Hex, verifyPinLocal } from './security';
import { normalizeIndianPhone } from './contacts';
import { alignInputForSave } from './localize';

const BACKEND_URL = 'https://farmmitra-ysq7.onrender.com';

export interface UserSession {
  id: string;
  phone?: string;
  name: string;
  businessName: string;
  language: Language;
  pinEnabled: boolean;
  pinHash?: string;
  securityQuestion?: string;
  securityAnswerHash?: string;
  isCloudLinked?: boolean;
}

export interface ServiceRateConfig {
  name: string;
  rate: number;
}

export interface CustomRateMeta {
  key: string;
  label: string;
}

export interface SinchaiRateSettings {
  byCrop: Record<string, number | null>;
  customCrops: CustomRateMeta[];
}

export const BUILTIN_CROP_KEYS = [
  'wheat',
  'paddy',
  'potato',
  'sugarcane',
  'mustard',
  'maize',
  'mentha',
  'vegetables',
  'other',
] as const;

export const DEFAULT_SINCHAI_RATES: SinchaiRateSettings = {
  byCrop: {
    wheat: null,
    paddy: null,
    potato: null,
    sugarcane: null,
    mustard: null,
    maize: null,
    mentha: null,
    vegetables: null,
    other: null,
  },
  customCrops: [],
};

function normalizeSinchaiRates(raw?: Partial<SinchaiRateSettings> | null): SinchaiRateSettings {
  return {
    byCrop: {
      ...DEFAULT_SINCHAI_RATES.byCrop,
      ...(raw?.byCrop || {}),
    },
    customCrops: Array.isArray(raw?.customCrops) ? raw.customCrops : [],
  };
}

export function resolveSinchaiRate(
  serviceName: string,
  cropName: string,
  activeRates: ServiceRateConfig[],
  sinchaiRates: SinchaiRateSettings
): { rate: number; source: 'crop' | 'default' } {
  const defaultRate = activeRates.find((r) => r.name === serviceName)?.rate ?? 100;
  if (serviceName !== 'water') {
    return { rate: defaultRate, source: 'default' };
  }

  if (cropName) {
    const cropRate = sinchaiRates.byCrop[cropName];
    if (typeof cropRate === 'number' && cropRate > 0) {
      return { rate: cropRate, source: 'crop' };
    }
  }

  return { rate: defaultRate, source: 'default' };
}

function getRecordTimestamp(item: { updatedAt?: string; createdAt?: string; date?: string }): number {
  const raw = item.updatedAt || item.createdAt || item.date;
  const parsed = raw ? Date.parse(raw) : 0;
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Merges cloud and local records without losing unsynced offline edits,
 * remapping conflicting offline village/farmer IDs onto canonical cloud IDs,
 * and recalculating FIFO allocations deterministically across devices.
 */
function mergeLocalAndCloudRecords(params: {
  local: {
    villages: LocalVillage[];
    farmers: LocalFarmer[];
    entries: LocalEntry[];
    payments: LocalPayment[];
  };
  cloud: {
    villages: LocalVillage[];
    farmers: LocalFarmer[];
    entries: LocalEntry[];
    payments: LocalPayment[];
  };
  queue: SyncQueueItem[];
  userId: string;
}) {
  const { local, cloud, queue, userId } = params;

  // 1. Canonicalize villages by case-insensitive name so Postgres unique(name, userId)
  // never causes a foreign key mismatch when two devices create the same village offline.
  const villageIdRemap = new Map<string, string>();
  const cloudVillageByName = new Map<string, LocalVillage>();
  const villageMap = new Map<string, LocalVillage>();

  for (const cv of cloud.villages) {
    const v = { ...cv, userId: cv.userId || userId };
    villageMap.set(v.id, v);
    cloudVillageByName.set(v.name.trim().toLowerCase(), v);
  }

  for (const lv of local.villages) {
    const key = lv.name.trim().toLowerCase();
    const existingCloud = cloudVillageByName.get(key);
    if (existingCloud) {
      if (lv.id !== existingCloud.id) {
        villageIdRemap.set(lv.id, existingCloud.id);
      }
    } else if (!villageMap.has(lv.id)) {
      villageMap.set(lv.id, { ...lv, userId: lv.userId || userId });
    }
  }

  const villages = Array.from(villageMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  const villageNameById = new Map(villages.map((v) => [v.id, v.name]));

  // 2. Merge farmers using Last-Write-Wins on same ID + deduplication on identical
  // offline-created farmer records (same phone or same name+village).
  const farmerIdRemap = new Map<string, string>();
  const farmerMap = new Map<string, LocalFarmer>();
  const cloudFarmerByPhone = new Map<string, LocalFarmer>();
  const cloudFarmerByNameVillage = new Map<string, LocalFarmer>();

  for (const cf of cloud.farmers) {
    const vId = cf.villageId ? villageIdRemap.get(cf.villageId) || cf.villageId : undefined;
    const vName = cf.villageName || (vId ? villageNameById.get(vId) : undefined) || 'अज्ञात';
    const clean: LocalFarmer = {
      ...cf,
      userId: cf.userId || userId,
      villageId: vId,
      villageName: vName,
    };
    farmerMap.set(clean.id, clean);
    const normPhone = cf.phone ? normalizeIndianPhone(cf.phone) : '';
    if (normPhone.length >= 10) {
      cloudFarmerByPhone.set(normPhone, clean);
    }
    cloudFarmerByNameVillage.set(
      `${cf.name.trim().toLowerCase()}::${vName.trim().toLowerCase()}`,
      clean
    );
  }

  for (const lf of local.farmers) {
    const mappedVillageId = lf.villageId ? villageIdRemap.get(lf.villageId) || lf.villageId : undefined;
    const mappedVillageName =
      lf.villageName || (mappedVillageId ? villageNameById.get(mappedVillageId) : undefined) || 'अज्ञात';

    const byId = farmerMap.get(lf.id);
    if (byId) {
      const preferLocal = getRecordTimestamp(lf) > getRecordTimestamp(byId);
      const winner = preferLocal ? lf : byId;
      const other = preferLocal ? byId : lf;
      farmerMap.set(lf.id, {
        ...other,
        ...winner,
        villageId: mappedVillageId || byId.villageId,
        villageName: winner.villageName || other.villageName || mappedVillageName,
        phone: winner.phone || other.phone,
        notes: winner.notes || other.notes,
        userId,
      });
      continue;
    }

    const normPhone = lf.phone ? normalizeIndianPhone(lf.phone) : '';
    const matchByPhone =
      normPhone.length >= 10 ? cloudFarmerByPhone.get(normPhone) : undefined;
    const matchByName = cloudFarmerByNameVillage.get(
      `${lf.name.trim().toLowerCase()}::${mappedVillageName.trim().toLowerCase()}`
    );
    const canonicalMatch =
      matchByPhone && matchByPhone.name.trim().toLowerCase() === lf.name.trim().toLowerCase()
        ? matchByPhone
        : matchByName;

    if (canonicalMatch) {
      farmerIdRemap.set(lf.id, canonicalMatch.id);
      farmerMap.set(canonicalMatch.id, {
        ...canonicalMatch,
        phone: canonicalMatch.phone || lf.phone,
        notes: canonicalMatch.notes || lf.notes,
      });
    } else {
      farmerMap.set(lf.id, {
        ...lf,
        villageId: mappedVillageId,
        villageName: mappedVillageName,
        userId: lf.userId || userId,
      });
    }
  }

  const farmers = Array.from(farmerMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  const farmerNameById = new Map(farmers.map((f) => [f.id, f.name]));

  // 3. Union entries & payments by ID (Last-Write-Wins if same ID was edited on both devices)
  const entryMap = new Map<string, LocalEntry>();
  for (const ce of cloud.entries) {
    const fId = farmerIdRemap.get(ce.farmerId) || ce.farmerId;
    entryMap.set(ce.id, {
      ...ce,
      farmerId: fId,
      farmerName: ce.farmerName || farmerNameById.get(fId) || 'Kisan',
      userId: ce.userId || userId,
    });
  }
  for (const le of local.entries) {
    const fId = farmerIdRemap.get(le.farmerId) || le.farmerId;
    const existing = entryMap.get(le.id);
    if (!existing || getRecordTimestamp(le) > getRecordTimestamp(existing)) {
      entryMap.set(le.id, {
        ...le,
        farmerId: fId,
        farmerName: le.farmerName || farmerNameById.get(fId) || existing?.farmerName || 'Kisan',
        userId: le.userId || userId,
      });
    }
  }

  const paymentMap = new Map<string, LocalPayment>();
  for (const cp of cloud.payments) {
    const fId = farmerIdRemap.get(cp.farmerId) || cp.farmerId;
    paymentMap.set(cp.id, {
      ...cp,
      farmerId: fId,
      farmerName: cp.farmerName || farmerNameById.get(fId) || 'Kisan',
      userId: cp.userId || userId,
    });
  }
  for (const lp of local.payments) {
    const fId = farmerIdRemap.get(lp.farmerId) || lp.farmerId;
    const existing = paymentMap.get(lp.id);
    if (!existing || getRecordTimestamp(lp) > getRecordTimestamp(existing)) {
      paymentMap.set(lp.id, {
        ...lp,
        farmerId: fId,
        farmerName: lp.farmerName || farmerNameById.get(fId) || existing?.farmerName || 'Kisan',
        userId: lp.userId || userId,
      });
    }
  }

  const allEntries = Array.from(entryMap.values());
  const allPayments = Array.from(paymentMap.values());

  // 4. Deterministic FIFO recomputation across merged entries + payments per farmer
  const allAllocations: LocalAllocation[] = [];
  const affectedFarmerIds = new Set([
    ...allEntries.map((e) => e.farmerId),
    ...allPayments.map((p) => p.farmerId),
  ]);

  const nowIso = new Date().toISOString();
  for (const fId of affectedFarmerIds) {
    const fEntries = allEntries.filter((e) => e.farmerId === fId);
    const fPayments = allPayments.filter((p) => p.farmerId === fId);
    const rec = reconstructLedgerFIFO(fEntries, fPayments);

    for (const ue of rec.updatedEntries) {
      const target = fEntries.find((e) => e.id === ue.id);
      if (target) {
        target.remainingAmount = ue.remainingAmount;
        target.status = ue.status;
      }
    }
    for (const pay of fPayments) {
      const unalloc = rec.unallocatedPayments.find((up) => up.paymentId === pay.id);
      pay.remainingAmount = unalloc ? unalloc.remainingAmount : 0;
    }
    for (const alloc of rec.allocations) {
      allAllocations.push({
        id: alloc.id,
        entryId: alloc.entryId,
        paymentId: alloc.paymentId,
        amount: alloc.amount,
        createdAt: nowIso,
      });
    }
  }

  allEntries.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  allPayments.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  // 5. Remap pending queue items so IDs match canonical cloud villages/farmers
  const remappedQueue: SyncQueueItem[] = [];
  for (const item of queue) {
    if (!item?.payload) continue;
    if (item.action === 'CREATE_VILLAGE') {
      if (villageIdRemap.has(item.payload.id)) continue;
      remappedQueue.push({ ...item, payload: { ...item.payload, userId } });
    } else if (item.action === 'CREATE_FARMER') {
      if (farmerIdRemap.has(item.payload.id)) continue;
      const vId = item.payload.villageId
        ? villageIdRemap.get(item.payload.villageId) || item.payload.villageId
        : undefined;
      remappedQueue.push({
        ...item,
        payload: { ...item.payload, villageId: vId, userId },
      });
    } else if (item.action === 'CREATE_ENTRY' || item.action === 'CREATE_PAYMENT') {
      const fId = farmerIdRemap.get(item.payload.farmerId) || item.payload.farmerId;
      remappedQueue.push({
        ...item,
        payload: { ...item.payload, farmerId: fId, userId },
      });
    } else {
      remappedQueue.push({ ...item, payload: { ...item.payload, userId } });
    }
  }

  return {
    villages,
    farmers,
    entries: allEntries,
    payments: allPayments,
    allocations: allAllocations,
    remappedQueue,
  };
}

const DEFAULT_RATES: ServiceRateConfig[] = [
  { name: 'water', rate: 100 },
  { name: 'tractor', rate: 800 },
  { name: 'spray', rate: 150 },
  { name: 'seeds', rate: 400 },
  { name: 'labor', rate: 350 },
];

function hydrateCloudRecords(
  raw: {
    villages?: LocalVillage[];
    farmers?: LocalFarmer[];
    entries?: LocalEntry[];
    payments?: LocalPayment[];
    allocations?: LocalAllocation[];
  },
  userId: string
) {
  const villages = (raw.villages || []).map((v) => ({ ...v, userId: v.userId || userId }));
  const villageMap = new Map(villages.map((v) => [v.id, v.name]));

  const farmers = (raw.farmers || []).map((f) => ({
    ...f,
    userId: f.userId || userId,
    villageName: f.villageName || (f.villageId ? villageMap.get(f.villageId) : undefined) || 'अज्ञात',
  }));
  const farmerMap = new Map(farmers.map((f) => [f.id, f.name]));

  const entries = (raw.entries || []).map((e) => ({
    ...e,
    userId: e.userId || userId,
    farmerName: e.farmerName || farmerMap.get(e.farmerId) || 'Kisan',
  }));

  const payments = (raw.payments || []).map((p) => ({
    ...p,
    userId: p.userId || userId,
    farmerName: p.farmerName || farmerMap.get(p.farmerId) || 'Kisan',
  }));

  const allocations = raw.allocations || [];

  return { villages, farmers, entries, payments, allocations };
}

interface LedgerState {
  currentUser: UserSession | null;
  language: Language;
  theme: 'light' | 'dark';
  activeRates: ServiceRateConfig[];
  sinchaiRates: SinchaiRateSettings;
  villages: LocalVillage[];
  farmers: LocalFarmer[];
  entries: LocalEntry[];
  payments: LocalPayment[];
  allocations: LocalAllocation[];

  // App UI/Sync/Lock States
  isOffline: boolean;
  isSyncing: boolean;
  isOnboarded: boolean;
  isPinLocked: boolean;
  autoBackupEnabled: boolean;
  lastBackupAt: string | null;
  lastBackupError: string | null;
  syncQueueLength: number;
  isInitialized: boolean;
  voiceModalOpen: boolean;
  voiceDraftText: string;
  geminiApiKey: string;

  // Lifecycle & Profile Actions
  initialize: () => Promise<void>;
  openVoiceModal: (prefillText?: string) => void;
  closeVoiceModal: () => void;
  setGeminiApiKey: (key: string) => Promise<void>;
  completeOnboarding: (params: {
    language: Language;
    rates: ServiceRateConfig[];
    name?: string;
    businessName?: string;
    phone?: string;
  }) => Promise<void>;
  setOnboarded: (onboarded: boolean) => Promise<void>;
  setLanguage: (lang: Language) => Promise<void>;
  setTheme: (theme: 'light' | 'dark') => Promise<void>;
  updateRates: (rates: ServiceRateConfig[]) => Promise<void>;
  updateSinchaiRates: (rates: SinchaiRateSettings) => Promise<void>;
  updateProfile: (updates: { name?: string; businessName?: string; phone?: string }) => Promise<void>;
  setCurrentUser: (user: UserSession | null) => Promise<void>;
  setOfflineStatus: (offline: boolean) => void;
  setAutoBackupEnabled: (enabled: boolean) => Promise<void>;

  // Optional App Lock (OFF by default)
  enablePin: (pin: string, securityQuestion?: string, securityAnswer?: string) => Promise<void>;
  disablePin: () => Promise<void>;
  unlockWithPin: (pin: string) => boolean;
  lockApp: () => void;
  resetPinOffline: (securityAnswer: string, newPin: string) => Promise<boolean>;

  // Ledger operations (always saved locally first)
  addFarmer: (name: string, villageName: string, phone?: string, notes?: string) => Promise<LocalFarmer>;
  addEntry: (
    farmerId: string,
    serviceName: string,
    cropName: string,
    area: number,
    ratePerBigha: number,
    date?: string,
    notes?: string,
    totalAmountOverride?: number
  ) => Promise<LocalEntry>;
  addPayment: (
    farmerId: string,
    amount: number,
    method: string,
    date?: string,
    notes?: string
  ) => Promise<LocalPayment>;

  // Cloud Backup & Optional Restore
  syncWithCloud: () => Promise<boolean>;
  backupFullSnapshot: () => Promise<boolean>;
  fetchDataFromCloud: (userId: string) => Promise<boolean>;
  checkCloudPhone: (phone: string) => Promise<{ ok: boolean; exists?: boolean; securityQuestion?: string; error?: string }>;
  linkCloudBackupAccount: (params: {
    phone: string;
    pin: string;
    securityQuestion?: string;
    securityAnswer?: string;
  }) => Promise<{ ok: boolean; mode?: 'created' | 'merged'; error?: string }>;
  resetCloudBackupPin: (phone: string, securityAnswer: string, newPin: string) => Promise<{ ok: boolean; error?: string }>;
  restoreCloudAccountByPhone: (phone: string, pin: string) => Promise<{ ok: boolean; error?: string }>;
}

export const useLedgerStore = create<LedgerState>((set, get) => {
  let syncInFlight = false;
  let syncPendingAfter = false;
  let autoSyncTimer: ReturnType<typeof setInterval> | null = null;

  const ensureAutoSyncStarted = () => {
    if (autoSyncTimer) return;
    AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && !get().isOffline && get().autoBackupEnabled && get().isInitialized) {
        get().syncWithCloud();
      }
    });
    autoSyncTimer = setInterval(() => {
      const st = get();
      if (
        AppState.currentState === 'active' &&
        !st.isOffline &&
        st.autoBackupEnabled &&
        st.isInitialized &&
        st.currentUser?.id &&
        (st.currentUser.isCloudLinked || st.syncQueueLength > 0)
      ) {
        st.syncWithCloud();
      }
    }, 20000);
  };

  // Automatically sync whenever internet returns
  NetInfo.addEventListener((state) => {
    const isOffline = !(state.isConnected && state.isInternetReachable !== false);
    const wasOffline = get().isOffline;
    set({ isOffline });

    if (wasOffline && !isOffline && get().autoBackupEnabled && get().isInitialized) {
      get().syncWithCloud();
    }
  });

  return {
    currentUser: null,
    language: 'hinglish',
    theme: 'light',
    activeRates: DEFAULT_RATES,
    sinchaiRates: DEFAULT_SINCHAI_RATES,
    villages: [],
    farmers: [],
    entries: [],
    payments: [],
    allocations: [],

    isOffline: false,
    isSyncing: false,
    isOnboarded: false,
    isPinLocked: false,
    autoBackupEnabled: true,
    lastBackupAt: null,
    lastBackupError: null,
    syncQueueLength: 0,
    isInitialized: false,
    voiceModalOpen: false,
    voiceDraftText: '',
    geminiApiKey: '',

    openVoiceModal: (prefillText) => {
      set({
        voiceModalOpen: true,
        voiceDraftText: prefillText !== undefined ? prefillText : '',
      });
    },

    closeVoiceModal: () => {
      set({ voiceModalOpen: false, voiceDraftText: '' });
    },

    setGeminiApiKey: async (key: string) => {
      const clean = key.trim();
      await localDB.saveSetting('geminiApiKey', clean);
      set({ geminiApiKey: clean });
    },

    initialize: async () => {
      if (get().isInitialized) return;
      try {
        let currentUser: UserSession | null = await localDB.getSetting('currentUser');
        const language: Language = (await localDB.getSetting('language')) || 'hinglish';
        const theme = (await localDB.getSetting('theme')) || 'light';
        const activeRates = await localDB.getSetting('activeRates');
        const storedSinchaiRates = await localDB.getSetting('sinchaiRates');
        const sinchaiRates = normalizeSinchaiRates(storedSinchaiRates);
        const isOnboarded = (await localDB.getSetting('isOnboarded')) || false;
        const lastBackupAt = await localDB.getSetting('lastBackupAt');
        const storedAutoBackup = await localDB.getSetting('autoBackupEnabled');
        const autoBackupEnabled = storedAutoBackup === null ? true : Boolean(storedAutoBackup);
        const geminiApiKey = (await localDB.getSetting('geminiApiKey')) || '';
        const queue = await localDB.getQueue();

        // If user already onboarded (or has local records) without a user session, auto-provision locally
        const allLocal = await localDB.getAllRecords();
        const hasAnyLocalData =
          allLocal.farmers.length > 0 ||
          allLocal.entries.length > 0 ||
          allLocal.payments.length > 0;

        if (!currentUser && (isOnboarded || hasAnyLocalData)) {
          currentUser = {
            id: createLocalUserId(),
            name: 'Mitra Operator',
            businessName: 'मेरा खेती खाता',
            language,
            pinEnabled: false,
          };
          await localDB.saveSetting('currentUser', currentUser);
          if (!isOnboarded && hasAnyLocalData) {
            await localDB.saveSetting('isOnboarded', true);
          }
        }

        // Normalize legacy sessions so PIN is never forced unless explicitly enabled
        if (currentUser && currentUser.pinEnabled === undefined) {
          currentUser = {
            ...currentUser,
            pinEnabled: false,
          };
          await localDB.saveSetting('currentUser', currentUser);
        }

        let farmers = allLocal.farmers;
        let entries = allLocal.entries;
        let payments = allLocal.payments;
        let villages = allLocal.villages;
        let allocations = allLocal.allocations;

        if (currentUser) {
          const userId = currentUser.id;
          // Keep records belonging to currentUser or legacy single-device local records
          const userFarmers = farmers.filter((f) => f.userId === userId || !f.userId || f.userId === 'demo-user');
          const userEntries = entries.filter((e) => e.userId === userId || !e.userId || e.userId === 'demo-user');
          const userPayments = payments.filter((p) => p.userId === userId || !p.userId || p.userId === 'demo-user');
          const userVillages = villages.filter((v) => v.userId === userId || !v.userId || v.userId === 'demo-user');

          farmers = userFarmers.length > 0 ? userFarmers : farmers;
          entries = userEntries.length > 0 ? userEntries : entries;
          payments = userPayments.length > 0 ? userPayments : payments;
          villages = userVillages.length > 0 ? userVillages : villages;
        }

        const shouldLock = Boolean(currentUser?.pinEnabled && currentUser?.pinHash);

        set({
          currentUser,
          language,
          theme,
          activeRates: activeRates || DEFAULT_RATES,
          sinchaiRates,
          isOnboarded: isOnboarded || hasAnyLocalData,
          isPinLocked: shouldLock,
          autoBackupEnabled,
          lastBackupAt,
          farmers,
          entries,
          payments,
          villages,
          allocations,
          syncQueueLength: queue.length,
          geminiApiKey,
          isInitialized: true,
        });

        ensureAutoSyncStarted();

        const netState = await NetInfo.fetch();
        const isOnline = !!(netState.isConnected && netState.isInternetReachable !== false);
        set({ isOffline: !isOnline });

        // Silently two-way sync on launch if online (pushes local queue + pulls other device changes)
        if (isOnline && autoBackupEnabled && currentUser && (currentUser.isCloudLinked || queue.length > 0)) {
          get().syncWithCloud();
        }
      } catch (err) {
        console.error('Failed to initialize local store', err);
        set({ isInitialized: true });
      }
    },

    completeOnboarding: async ({ language, rates, name, businessName, phone }) => {
      const existingUser = get().currentUser;
      const alignedName = name?.trim() ? alignInputForSave(name, language) : undefined;
      const alignedBusiness = businessName?.trim()
        ? alignInputForSave(businessName, language)
        : undefined;
      const user: UserSession = existingUser
        ? {
            ...existingUser,
            language,
            name: alignedName || existingUser.name || 'Mitra Operator',
            businessName: alignedBusiness || existingUser.businessName || 'मेरा खेती खाता',
            phone: phone?.trim() || existingUser.phone,
          }
        : {
            id: createLocalUserId(),
            name: alignedName || 'Mitra Operator',
            businessName: alignedBusiness || 'मेरा खेती खाता',
            phone: phone?.trim() || undefined,
            language,
            pinEnabled: false,
          };

      await localDB.saveSetting('language', language);
      await localDB.saveSetting('activeRates', rates);
      await localDB.saveSetting('currentUser', user);
      await localDB.saveSetting('isOnboarded', true);

      set({
        currentUser: user,
        language,
        activeRates: rates,
        isOnboarded: true,
        isPinLocked: false,
      });
    },

    setOnboarded: async (onboarded) => {
      await localDB.saveSetting('isOnboarded', onboarded);
      set({ isOnboarded: onboarded });
    },

    setLanguage: async (lang) => {
      await localDB.saveSetting('language', lang);
      const user = get().currentUser;
      if (user) {
        const updatedUser = { ...user, language: lang };
        await localDB.saveSetting('currentUser', updatedUser);
        set({ language: lang, currentUser: updatedUser });
      } else {
        set({ language: lang });
      }
    },

    setTheme: async (theme) => {
      await localDB.saveSetting('theme', theme);
      set({ theme });
    },

    updateRates: async (rates) => {
      await localDB.saveSetting('activeRates', rates);
      set({ activeRates: rates });

      const { currentUser, autoBackupEnabled, sinchaiRates } = get();
      if (currentUser) {
        await localDB.enqueue({
          action: 'UPDATE_SETTINGS',
          payload: { rates, sinchaiRates, userId: currentUser.id },
          timestamp: Date.now(),
        });
        set({ syncQueueLength: (await localDB.getQueue()).length });
        if (autoBackupEnabled) {
          get().syncWithCloud();
        }
      }
    },

    updateSinchaiRates: async (nextSinchaiRates) => {
      const normalized = normalizeSinchaiRates(nextSinchaiRates);
      await localDB.saveSetting('sinchaiRates', normalized);
      set({ sinchaiRates: normalized });

      const { currentUser, autoBackupEnabled, activeRates } = get();
      if (currentUser) {
        await localDB.enqueue({
          action: 'UPDATE_SETTINGS',
          payload: { rates: activeRates, sinchaiRates: normalized, userId: currentUser.id },
          timestamp: Date.now(),
        });
        set({ syncQueueLength: (await localDB.getQueue()).length });
        if (autoBackupEnabled) {
          get().syncWithCloud();
        }
      }
    },

    updateProfile: async (updates) => {
      const existing = get().currentUser;
      const lang = get().language;
      const baseUser: UserSession = existing || {
        id: createLocalUserId(),
        name: 'Mitra Operator',
        businessName: 'मेरा खेती खाता',
        language: lang,
        pinEnabled: false,
      };
      const updatedUser: UserSession = {
        ...baseUser,
        name:
          updates.name !== undefined
            ? alignInputForSave(updates.name, lang) || 'Mitra Operator'
            : baseUser.name,
        businessName:
          updates.businessName !== undefined
            ? alignInputForSave(updates.businessName, lang) || 'मेरा खेती खाता'
            : baseUser.businessName,
        phone: updates.phone !== undefined ? updates.phone.trim() || undefined : baseUser.phone,
      };
      await localDB.saveSetting('currentUser', updatedUser);
      set({ currentUser: updatedUser });
    },

    setCurrentUser: async (user) => {
      await localDB.saveSetting('currentUser', user);
      set({ currentUser: user });
      if (user) {
        const allLocal = await localDB.getAllRecords();
        const queue = await localDB.getQueue();
        set({
          farmers: allLocal.farmers,
          entries: allLocal.entries,
          payments: allLocal.payments,
          villages: allLocal.villages,
          allocations: allLocal.allocations,
          syncQueueLength: queue.length,
        });
      }
    },

    setOfflineStatus: (offline) => {
      set({ isOffline: offline });
    },

    setAutoBackupEnabled: async (enabled) => {
      await localDB.saveSetting('autoBackupEnabled', enabled);
      set({ autoBackupEnabled: enabled });
      if (enabled && !get().isOffline) {
        get().syncWithCloud();
      }
    },

    enablePin: async (pin, securityQuestion, securityAnswer) => {
      const existing = get().currentUser || {
        id: createLocalUserId(),
        name: 'Mitra Operator',
        businessName: 'मेरा खेती खाता',
        language: get().language,
        pinEnabled: false,
      };
      const updatedUser: UserSession = {
        ...existing,
        pinEnabled: true,
        pinHash: sha256Hex(pin),
        securityQuestion: securityQuestion || existing.securityQuestion,
        securityAnswerHash: securityAnswer
          ? sha256Hex(securityAnswer.trim().toLowerCase())
          : existing.securityAnswerHash,
      };
      await localDB.saveSetting('currentUser', updatedUser);
      set({ currentUser: updatedUser, isPinLocked: false });
    },

    disablePin: async () => {
      const existing = get().currentUser;
      if (!existing) return;
      const updatedUser: UserSession = {
        ...existing,
        pinEnabled: false,
        pinHash: undefined,
      };
      await localDB.saveSetting('currentUser', updatedUser);
      set({ currentUser: updatedUser, isPinLocked: false });
    },

    unlockWithPin: (pin) => {
      const user = get().currentUser;
      if (!user || !user.pinEnabled || !user.pinHash) {
        set({ isPinLocked: false });
        return true;
      }
      const ok = verifyPinLocal(pin, user.pinHash);
      if (ok) {
        set({ isPinLocked: false });
      }
      return ok;
    },

    lockApp: () => {
      const user = get().currentUser;
      if (user?.pinEnabled && user?.pinHash) {
        set({ isPinLocked: true });
      }
    },

    resetPinOffline: async (securityAnswer, newPin) => {
      const user = get().currentUser;
      if (!user || !user.securityAnswerHash) return false;
      const answerHash = sha256Hex(securityAnswer.trim().toLowerCase());
      if (answerHash !== user.securityAnswerHash) return false;

      const updatedUser: UserSession = {
        ...user,
        pinEnabled: true,
        pinHash: sha256Hex(newPin),
      };
      await localDB.saveSetting('currentUser', updatedUser);
      set({ currentUser: updatedUser, isPinLocked: false });
      return true;
    },

    addFarmer: async (name, villageName, phone, notes) => {
      const { currentUser, autoBackupEnabled, language } = get();
      const userId = currentUser?.id || 'local-default';
      const alignedName = alignInputForSave(name, language);
      const alignedVillage = alignInputForSave(villageName, language);
      const alignedNotes = notes ? alignInputForSave(notes, language) : undefined;

      let village = get().villages.find(
        (v) => v.name.toLowerCase() === alignedVillage.trim().toLowerCase()
      );
      if (!village) {
        village = {
          id: `vil-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`,
          name: alignedVillage.trim(),
          userId,
          createdAt: new Date().toISOString(),
        };
        await localDB.saveVillage(village);
        set((state) => ({ villages: [...state.villages, village!] }));

        await localDB.enqueue({
          action: 'CREATE_VILLAGE',
          payload: village,
          timestamp: Date.now(),
        });
      }

      const newFarmer: LocalFarmer = {
        id: `far-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`,
        name: alignedName.trim(),
        phone: phone?.trim() || undefined,
        villageId: village.id,
        villageName: village.name,
        notes: alignedNotes || undefined,
        userId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await localDB.saveFarmer(newFarmer);
      set((state) => ({ farmers: [...state.farmers, newFarmer] }));

      await localDB.enqueue({
        action: 'CREATE_FARMER',
        payload: newFarmer,
        timestamp: Date.now(),
      });

      set({ syncQueueLength: (await localDB.getQueue()).length });
      if (autoBackupEnabled) {
        get().syncWithCloud();
      }

      return newFarmer;
    },

    addEntry: async (
      farmerId,
      serviceName,
      cropName,
      area,
      ratePerBigha,
      dateString,
      notes,
      totalAmountOverride
    ) => {
      const { currentUser, farmers, autoBackupEnabled, language } = get();
      const userId = currentUser?.id || 'local-default';
      const farmer = farmers.find((f) => f.id === farmerId);
      const alignedNotes = notes ? alignInputForSave(notes, language) : undefined;

      const totalAmount =
        totalAmountOverride !== undefined
          ? totalAmountOverride
          : Number((area * ratePerBigha).toFixed(2));
      const newEntry: LocalEntry = {
        id: `ent-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`,
        farmerId,
        farmerName: farmer?.name || 'Kisan',
        serviceName,
        cropName,
        area,
        ratePerBigha,
        totalAmount,
        remainingAmount: totalAmount,
        status: 'PENDING',
        date: dateString || new Date().toISOString(),
        notes: alignedNotes || undefined,
        userId,
        createdAt: new Date().toISOString(),
      };

      await localDB.saveEntry(newEntry);

      const farmerEntries = [...get().entries.filter((e) => e.farmerId === farmerId), newEntry];
      const farmerPayments = get().payments.filter((p) => p.farmerId === farmerId);

      const reconstruction = reconstructLedgerFIFO(farmerEntries, farmerPayments);

      await localDB.clearAllocationsForFarmer(farmerId);
      for (const allocation of reconstruction.allocations) {
        await localDB.saveAllocation({
          id: allocation.id,
          entryId: allocation.entryId,
          paymentId: allocation.paymentId,
          amount: allocation.amount,
          createdAt: new Date().toISOString(),
        });
      }

      for (const entry of reconstruction.updatedEntries) {
        const localEntry = farmerEntries.find((e) => e.id === entry.id)!;
        localEntry.remainingAmount = entry.remainingAmount;
        localEntry.status = entry.status;
        await localDB.saveEntry(localEntry);
      }

      const updatedPayments = get().payments.map((p) => {
        const unalloc = reconstruction.unallocatedPayments.find((up) => up.paymentId === p.id);
        return unalloc ? { ...p, remainingAmount: unalloc.remainingAmount } : p;
      });
      for (const pay of updatedPayments) {
        if (pay.farmerId === farmerId) {
          await localDB.savePayment(pay);
        }
      }

      const allRecords = await localDB.getAllRecords();
      set({
        entries: allRecords.entries,
        payments: allRecords.payments,
        allocations: allRecords.allocations,
      });

      await localDB.enqueue({
        action: 'CREATE_ENTRY',
        payload: {
          id: newEntry.id,
          farmerId: newEntry.farmerId,
          serviceName: newEntry.serviceName,
          cropName: newEntry.cropName,
          area: newEntry.area,
          ratePerBigha: newEntry.ratePerBigha,
          totalAmount: newEntry.totalAmount,
          date: newEntry.date,
          notes: newEntry.notes,
          userId: newEntry.userId,
        },
        timestamp: Date.now(),
      });

      set({ syncQueueLength: (await localDB.getQueue()).length });
      if (autoBackupEnabled) {
        get().syncWithCloud();
      }

      return newEntry;
    },

    addPayment: async (farmerId, amount, method, dateString, notes) => {
      const { currentUser, farmers, autoBackupEnabled, language } = get();
      const userId = currentUser?.id || 'local-default';
      const farmer = farmers.find((f) => f.id === farmerId);
      const alignedNotes = notes ? alignInputForSave(notes, language) : undefined;

      const newPayment: LocalPayment = {
        id: `pay-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`,
        farmerId,
        farmerName: farmer?.name || 'Kisan',
        amount,
        remainingAmount: amount,
        date: dateString || new Date().toISOString(),
        method,
        notes: alignedNotes || undefined,
        userId,
        createdAt: new Date().toISOString(),
      };

      await localDB.savePayment(newPayment);

      const farmerEntries = get().entries.filter((e) => e.farmerId === farmerId);
      const farmerPayments = [...get().payments.filter((p) => p.farmerId === farmerId), newPayment];

      const reconstruction = reconstructLedgerFIFO(farmerEntries, farmerPayments);

      await localDB.clearAllocationsForFarmer(farmerId);
      for (const allocation of reconstruction.allocations) {
        await localDB.saveAllocation({
          id: allocation.id,
          entryId: allocation.entryId,
          paymentId: allocation.paymentId,
          amount: allocation.amount,
          createdAt: new Date().toISOString(),
        });
      }

      for (const entry of reconstruction.updatedEntries) {
        const localEntry = farmerEntries.find((e) => e.id === entry.id)!;
        localEntry.remainingAmount = entry.remainingAmount;
        localEntry.status = entry.status;
        await localDB.saveEntry(localEntry);
      }

      for (const pay of farmerPayments) {
        const unalloc = reconstruction.unallocatedPayments.find((up) => up.paymentId === pay.id);
        pay.remainingAmount = unalloc ? unalloc.remainingAmount : 0;
        await localDB.savePayment(pay);
      }

      const allRecords = await localDB.getAllRecords();
      set({
        entries: allRecords.entries,
        payments: allRecords.payments,
        allocations: allRecords.allocations,
      });

      await localDB.enqueue({
        action: 'CREATE_PAYMENT',
        payload: {
          id: newPayment.id,
          farmerId: newPayment.farmerId,
          amount: newPayment.amount,
          date: newPayment.date,
          method: newPayment.method,
          notes: newPayment.notes,
          userId: newPayment.userId,
        },
        timestamp: Date.now(),
      });

      set({ syncQueueLength: (await localDB.getQueue()).length });
      if (autoBackupEnabled) {
        get().syncWithCloud();
      }

      return newPayment;
    },

    syncWithCloud: async () => {
      if (get().isOffline) return false;
      if (syncInFlight) {
        syncPendingAfter = true;
        return true;
      }

      const userId = get().currentUser?.id;
      let queue = await localDB.getQueue();
      if (!userId && queue.length === 0) return true;

      syncInFlight = true;
      set({ isSyncing: true, lastBackupError: null });

      try {
        // Step 1: Pull remote updates & resolve conflicts before pushing pending queue
        if (userId) {
          try {
            const pullRes = await fetch(
              `${BACKEND_URL}/api/sync?userId=${encodeURIComponent(userId)}`
            );
            if (pullRes.ok) {
              const pullJson = await pullRes.json();
              if (pullJson?.success && pullJson?.data) {
                const cloudHydrated = hydrateCloudRecords(pullJson.data, userId);
                const latestLocal = await localDB.getAllRecords();
                const latestQueue = await localDB.getQueue();
                const merged = mergeLocalAndCloudRecords({
                  local: latestLocal,
                  cloud: cloudHydrated,
                  queue: latestQueue,
                  userId,
                });

                await localDB.syncCloudData({
                  villages: merged.villages,
                  farmers: merged.farmers,
                  entries: merged.entries,
                  payments: merged.payments,
                  allocations: merged.allocations,
                });
                await localDB.replaceQueue(merged.remappedQueue);

                set({
                  villages: merged.villages,
                  farmers: merged.farmers,
                  entries: merged.entries,
                  payments: merged.payments,
                  allocations: merged.allocations,
                  syncQueueLength: merged.remappedQueue.length,
                });
                queue = merged.remappedQueue;
              }
            }
          } catch (pullErr) {
            console.warn('Pull before push skipped:', pullErr);
          }
        }

        // Step 2: Push pending local changes if any
        if (queue.length > 0) {
          const response = await fetch(`${BACKEND_URL}/api/sync`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ batch: queue }),
          });

          if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            const msg = errData.error || response.statusText || 'Sync failed';
            console.warn('Background sync failed:', msg);
            set({
              isSyncing: false,
              syncQueueLength: (await localDB.getQueue()).length,
              lastBackupError: msg,
            });
            return false;
          }

          for (const item of queue) {
            if (item.id !== undefined) {
              await localDB.dequeue(item.id);
            }
          }
        }

        const now = new Date().toISOString();
        await localDB.saveSetting('lastBackupAt', now);
        const remainingQueue = await localDB.getQueue();

        set({
          isSyncing: false,
          syncQueueLength: remainingQueue.length,
          lastBackupAt: now,
          lastBackupError: null,
        });
        return true;
      } catch (err: any) {
        console.error('Background sync failed:', err);
        set({
          isSyncing: false,
          syncQueueLength: (await localDB.getQueue()).length,
          lastBackupError: err?.message || 'Network error',
        });
        return false;
      } finally {
        syncInFlight = false;
        if (syncPendingAfter && !get().isOffline && get().autoBackupEnabled) {
          syncPendingAfter = false;
          get().syncWithCloud();
        }
      }
    },

    backupFullSnapshot: async () => {
      if (get().isOffline) return false;
      // First run two-way conflict-resolving merge so we never push stale IDs or miss remote data
      await get().syncWithCloud();

      const { currentUser, villages, farmers, entries, payments, activeRates, sinchaiRates } = get();
      const userId = currentUser?.id || createLocalUserId();

      // Build an idempotent snapshot batch so even previously-untracked local records get backed up
      const batch: SyncQueueItem[] = [
        ...villages.map((v, idx) => ({
          id: idx + 1,
          action: 'CREATE_VILLAGE' as const,
          payload: { ...v, userId },
          timestamp: Date.now(),
        })),
        ...farmers.map((f, idx) => ({
          id: villages.length + idx + 1,
          action: 'CREATE_FARMER' as const,
          payload: { ...f, userId },
          timestamp: Date.now(),
        })),
        ...entries.map((e, idx) => ({
          id: villages.length + farmers.length + idx + 1,
          action: 'CREATE_ENTRY' as const,
          payload: {
            id: e.id,
            farmerId: e.farmerId,
            serviceName: e.serviceName,
            cropName: e.cropName,
            area: e.area,
            ratePerBigha: e.ratePerBigha,
            totalAmount: e.totalAmount,
            date: e.date,
            notes: e.notes,
            userId,
          },
          timestamp: Date.now(),
        })),
        ...payments.map((p, idx) => ({
          id: villages.length + farmers.length + entries.length + idx + 1,
          action: 'CREATE_PAYMENT' as const,
          payload: {
            id: p.id,
            farmerId: p.farmerId,
            amount: p.amount,
            date: p.date,
            method: p.method,
            notes: p.notes,
            userId,
          },
          timestamp: Date.now(),
        })),
        {
          id: 999999,
          action: 'UPDATE_SETTINGS' as const,
          payload: { rates: activeRates, sinchaiRates, userId },
          timestamp: Date.now(),
        },
      ];

      set({ isSyncing: true, lastBackupError: null });
      try {
        const response = await fetch(`${BACKEND_URL}/api/sync`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ batch }),
        });

        if (response.ok) {
          await localDB.clearQueue();
          const now = new Date().toISOString();
          await localDB.saveSetting('lastBackupAt', now);
          set({
            isSyncing: false,
            syncQueueLength: 0,
            lastBackupAt: now,
            lastBackupError: null,
          });
          return true;
        } else {
          const errData = await response.json().catch(() => ({}));
          set({
            isSyncing: false,
            lastBackupError: errData.error || response.statusText,
          });
          return false;
        }
      } catch (err: any) {
        set({
          isSyncing: false,
          lastBackupError: err?.message || 'Network error',
        });
        return false;
      }
    },

    fetchDataFromCloud: async (userId: string) => {
      if (get().isOffline) return false;
      try {
        const response = await fetch(`${BACKEND_URL}/api/sync?userId=${encodeURIComponent(userId)}`);
        if (!response.ok) {
          throw new Error(`Cloud fetch failed: ${response.statusText}`);
        }
        const res = await response.json();
        if (res.success && res.data) {
          const hydrated = hydrateCloudRecords(res.data, userId);
          const localAll = await localDB.getAllRecords();
          const queue = await localDB.getQueue();
          const merged = mergeLocalAndCloudRecords({
            local: localAll,
            cloud: hydrated,
            queue,
            userId,
          });

          await localDB.syncCloudData({
            villages: merged.villages,
            farmers: merged.farmers,
            entries: merged.entries,
            payments: merged.payments,
            allocations: merged.allocations,
          });
          await localDB.replaceQueue(merged.remappedQueue);

          const now = new Date().toISOString();
          await localDB.saveSetting('lastBackupAt', now);

          set({
            villages: merged.villages,
            farmers: merged.farmers,
            entries: merged.entries,
            payments: merged.payments,
            allocations: merged.allocations,
            syncQueueLength: merged.remappedQueue.length,
            lastBackupAt: now,
          });
          return true;
        }
        return false;
      } catch (err) {
        console.error('Failed to pull data from cloud:', err);
        return false;
      }
    },

    checkCloudPhone: async (phone: string) => {
      if (get().isOffline) {
        return { ok: false, error: 'Internet connection required to check cloud account.' };
      }
      const cleanPhone = phone.replace(/\D/g, '');
      if (cleanPhone.length < 10) {
        return { ok: false, error: 'Enter a valid 10-digit mobile number.' };
      }
      try {
        const res = await fetch(`${BACKEND_URL}/api/auth/check-phone`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: cleanPhone }),
        });
        const data = await res.json();
        if (!res.ok) {
          return { ok: false, error: data.error || 'Could not verify phone number.' };
        }
        return { ok: true, exists: Boolean(data.exists), securityQuestion: data.securityQuestion };
      } catch (err: any) {
        return { ok: false, error: err?.message || 'Network error.' };
      }
    },

    linkCloudBackupAccount: async ({ phone, pin, securityQuestion, securityAnswer }) => {
      if (get().isOffline) {
        return { ok: false, error: 'Internet connection is required to link a cloud backup account.' };
      }
      const cleanPhone = phone.replace(/\D/g, '');
      if (cleanPhone.length < 10 || pin.trim().length !== 4) {
        return { ok: false, error: 'Enter a 10-digit phone number and 4-digit Backup PIN.' };
      }

      try {
        const checkRes = await fetch(`${BACKEND_URL}/api/auth/check-phone`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: cleanPhone }),
        });
        const checkData = await checkRes.json();
        if (!checkRes.ok) {
          return { ok: false, error: checkData.error || 'Failed to check mobile number.' };
        }

        const existingSession = get().currentUser;
        let serverUser: any = null;
        let mode: 'created' | 'merged' = 'created';

        if (!checkData.exists) {
          if (!securityAnswer || !securityAnswer.trim()) {
            return { ok: false, error: 'Please enter a security answer for backup recovery.' };
          }
          const setupRes = await fetch(`${BACKEND_URL}/api/auth/setup-pin`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              phone: cleanPhone,
              pin: pin.trim(),
              name: existingSession?.name || 'Mitra Operator',
              businessName: existingSession?.businessName || 'मेरा खेती खाता',
              securityQuestion: securityQuestion || "What was your first school name?",
              securityAnswer: securityAnswer.trim(),
            }),
          });
          const setupData = await setupRes.json();
          if (!setupRes.ok || !setupData.user) {
            return { ok: false, error: setupData.error || 'Failed to create cloud backup account.' };
          }
          serverUser = setupData.user;
          mode = 'created';
        } else {
          const loginRes = await fetch(`${BACKEND_URL}/api/auth/login-pin`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone: cleanPhone, pin: pin.trim() }),
          });
          const loginData = await loginRes.json();
          if (!loginRes.ok || !loginData.user) {
            return { ok: false, error: loginData.error || 'Incorrect Backup PIN for this number.' };
          }
          serverUser = loginData.user;
          mode = 'merged';
        }

        const cloudUserId = serverUser.id as string;
        const updatedSession: UserSession = {
          id: cloudUserId,
          phone: cleanPhone,
          name: existingSession?.name || serverUser.name || 'Mitra Operator',
          businessName: existingSession?.businessName || serverUser.businessName || 'मेरा खेती खाता',
          language: existingSession?.language || (serverUser.language as Language) || get().language,
          pinEnabled: existingSession?.pinEnabled ?? false,
          pinHash: existingSession?.pinHash,
          securityQuestion: existingSession?.securityQuestion || securityQuestion,
          securityAnswerHash: existingSession?.securityAnswerHash,
          isCloudLinked: true,
        };

        // Re-tag local records with the permanent cloud userId
        const { villages, farmers, entries, payments, allocations } = get();
        const retaggedVillages = villages.map((v) => ({ ...v, userId: cloudUserId }));
        const retaggedFarmers = farmers.map((f) => ({ ...f, userId: cloudUserId }));
        const retaggedEntries = entries.map((e) => ({ ...e, userId: cloudUserId }));
        const retaggedPayments = payments.map((p) => ({ ...p, userId: cloudUserId }));

        await localDB.syncCloudData({
          villages: retaggedVillages,
          farmers: retaggedFarmers,
          entries: retaggedEntries,
          payments: retaggedPayments,
          allocations,
        });
        await localDB.saveSetting('currentUser', updatedSession);

        set({
          currentUser: updatedSession,
          villages: retaggedVillages,
          farmers: retaggedFarmers,
          entries: retaggedEntries,
          payments: retaggedPayments,
        });

        // Push local records to cloud and if merging an existing cloud account, pull any extra records
        await get().backupFullSnapshot();
        if (mode === 'merged') {
          await get().fetchDataFromCloud(cloudUserId);
        }

        return { ok: true, mode };
      } catch (err: any) {
        return { ok: false, error: err?.message || 'Network error while linking cloud backup.' };
      }
    },

    resetCloudBackupPin: async (phone: string, securityAnswer: string, newPin: string) => {
      if (get().isOffline) {
        return { ok: false, error: 'Internet connection is required to reset cloud Backup PIN.' };
      }
      try {
        const res = await fetch(`${BACKEND_URL}/api/auth/reset-pin`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone: phone.replace(/\D/g, ''),
            securityAnswer: securityAnswer.trim(),
            newPin: newPin.trim(),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          return { ok: false, error: data.error || 'Could not reset Backup PIN.' };
        }
        return { ok: true };
      } catch (err: any) {
        return { ok: false, error: err?.message || 'Network error.' };
      }
    },

    restoreCloudAccountByPhone: async (phone: string, pin: string) => {
      if (get().isOffline) {
        return { ok: false, error: 'Internet connection is required to restore cloud backup.' };
      }
      try {
        const response = await fetch(`${BACKEND_URL}/api/auth/login-pin`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: phone.replace(/\D/g, ''), pin: pin.trim() }),
        });
        const data = await response.json();
        if (!response.ok || !data.user) {
          return { ok: false, error: data.error || 'Account not found or incorrect PIN.' };
        }

        const restoredSession: UserSession = {
          id: data.user.id,
          phone: data.user.phone,
          name: data.user.name || 'Mitra Operator',
          businessName: data.user.businessName || 'मेरा खेती खाता',
          language: (data.user.language as Language) || get().language,
          pinEnabled: false, // Keep App Lock PIN optional on device even after cloud restore
          pinHash: undefined,
          isCloudLinked: true,
        };

        await localDB.saveSetting('currentUser', restoredSession);
        await localDB.saveSetting('isOnboarded', true);
        set({
          currentUser: restoredSession,
          isOnboarded: true,
          isPinLocked: false,
        });

        const hasLocalRecords =
          get().farmers.length > 0 || get().entries.length > 0 || get().payments.length > 0;
        if (hasLocalRecords) {
          await get().backupFullSnapshot();
        } else {
          await get().fetchDataFromCloud(restoredSession.id);
        }
        return { ok: true };
      } catch (err: any) {
        return { ok: false, error: err?.message || 'Network error while restoring backup.' };
      }
    },
  };
});

export { BACKEND_URL };
