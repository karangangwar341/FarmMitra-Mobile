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

  // Lifecycle & Profile Actions
  initialize: () => Promise<void>;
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
  // Automatically back up queued changes whenever internet returns
  NetInfo.addEventListener((state) => {
    const isOffline = !(state.isConnected && state.isInternetReachable !== false);
    const wasOffline = get().isOffline;
    set({ isOffline });

    if (wasOffline && !isOffline && get().autoBackupEnabled) {
      get().syncWithCloud();
    }
  });

  return {
    currentUser: null,
    language: 'hinglish',
    theme: 'light',
    activeRates: DEFAULT_RATES,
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

    initialize: async () => {
      if (get().isInitialized) return;
      try {
        let currentUser: UserSession | null = await localDB.getSetting('currentUser');
        const language: Language = (await localDB.getSetting('language')) || 'hinglish';
        const theme = (await localDB.getSetting('theme')) || 'light';
        const activeRates = await localDB.getSetting('activeRates');
        const isOnboarded = (await localDB.getSetting('isOnboarded')) || false;
        const lastBackupAt = await localDB.getSetting('lastBackupAt');
        const storedAutoBackup = await localDB.getSetting('autoBackupEnabled');
        const autoBackupEnabled = storedAutoBackup === null ? true : Boolean(storedAutoBackup);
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
          isInitialized: true,
        });

        const netState = await NetInfo.fetch();
        const isOnline = !!(netState.isConnected && netState.isInternetReachable !== false);
        set({ isOffline: !isOnline });

        // Silently back up any pending items if online and autoBackup is enabled
        if (isOnline && autoBackupEnabled && queue.length > 0) {
          get().syncWithCloud();
        }
      } catch (err) {
        console.error('Failed to initialize local store', err);
        set({ isInitialized: true });
      }
    },

    completeOnboarding: async ({ language, rates, name, businessName, phone }) => {
      const existingUser = get().currentUser;
      const user: UserSession = existingUser
        ? {
            ...existingUser,
            language,
            name: name?.trim() || existingUser.name || 'Mitra Operator',
            businessName: businessName?.trim() || existingUser.businessName || 'मेरा खेती खाता',
            phone: phone?.trim() || existingUser.phone,
          }
        : {
            id: createLocalUserId(),
            name: name?.trim() || 'Mitra Operator',
            businessName: businessName?.trim() || 'मेरा खेती खाता',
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

      const { currentUser, autoBackupEnabled } = get();
      if (currentUser) {
        await localDB.enqueue({
          action: 'UPDATE_SETTINGS',
          payload: { rates, userId: currentUser.id },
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
      const baseUser: UserSession = existing || {
        id: createLocalUserId(),
        name: 'Mitra Operator',
        businessName: 'मेरा खेती खाता',
        language: get().language,
        pinEnabled: false,
      };
      const updatedUser: UserSession = {
        ...baseUser,
        name: updates.name !== undefined ? updates.name.trim() || 'Mitra Operator' : baseUser.name,
        businessName:
          updates.businessName !== undefined
            ? updates.businessName.trim() || 'मेरा खेती खाता'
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
      const { currentUser, autoBackupEnabled } = get();
      const userId = currentUser?.id || 'local-default';

      let village = get().villages.find(
        (v) => v.name.toLowerCase() === villageName.trim().toLowerCase()
      );
      if (!village) {
        village = {
          id: `vil-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`,
          name: villageName.trim(),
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
        name: name.trim(),
        phone: phone?.trim() || undefined,
        villageId: village.id,
        villageName: village.name,
        notes: notes?.trim() || undefined,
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
      const { currentUser, farmers, autoBackupEnabled } = get();
      const userId = currentUser?.id || 'local-default';
      const farmer = farmers.find((f) => f.id === farmerId);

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
        notes: notes || undefined,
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
      const { currentUser, farmers, autoBackupEnabled } = get();
      const userId = currentUser?.id || 'local-default';
      const farmer = farmers.find((f) => f.id === farmerId);

      const newPayment: LocalPayment = {
        id: `pay-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`,
        farmerId,
        farmerName: farmer?.name || 'Kisan',
        amount,
        remainingAmount: amount,
        date: dateString || new Date().toISOString(),
        method,
        notes: notes || undefined,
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
      if (get().isSyncing || get().isOffline) return false;

      const queue = await localDB.getQueue();
      if (queue.length === 0) return true;

      set({ isSyncing: true, lastBackupError: null });

      try {
        const response = await fetch(`${BACKEND_URL}/api/sync`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ batch: queue }),
        });

        if (response.ok) {
          for (const item of queue) {
            if (item.id !== undefined) {
              await localDB.dequeue(item.id);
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
        } else {
          const errData = await response.json().catch(() => ({}));
          const msg = errData.error || response.statusText || 'Backup failed';
          console.warn('Background backup failed:', msg);
          set({
            isSyncing: false,
            syncQueueLength: (await localDB.getQueue()).length,
            lastBackupError: msg,
          });
          return false;
        }
      } catch (err: any) {
        console.error('Background backup failed:', err);
        set({
          isSyncing: false,
          syncQueueLength: (await localDB.getQueue()).length,
          lastBackupError: err?.message || 'Network error',
        });
        return false;
      }
    },

    backupFullSnapshot: async () => {
      if (get().isSyncing || get().isOffline) return false;
      const { currentUser, villages, farmers, entries, payments, activeRates } = get();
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
          payload: { rates: activeRates, userId },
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
      // Never wipe unsynced local changes
      const pending = await localDB.getQueue();
      if (pending.length > 0) {
        await get().syncWithCloud();
      }

      try {
        const response = await fetch(`${BACKEND_URL}/api/sync?userId=${encodeURIComponent(userId)}`);
        if (!response.ok) {
          throw new Error(`Cloud fetch failed: ${response.statusText}`);
        }
        const res = await response.json();
        if (res.success && res.data) {
          const hydrated = hydrateCloudRecords(res.data, userId);
          await localDB.syncCloudData(hydrated);
          const now = new Date().toISOString();
          await localDB.saveSetting('lastBackupAt', now);

          set({
            villages: hydrated.villages,
            farmers: hydrated.farmers,
            entries: hydrated.entries,
            payments: hydrated.payments,
            allocations: hydrated.allocations,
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

        await get().fetchDataFromCloud(restoredSession.id);
        return { ok: true };
      } catch (err: any) {
        return { ok: false, error: err?.message || 'Network error while restoring backup.' };
      }
    },
  };
});

export { BACKEND_URL };
