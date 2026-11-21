import { isAutoAccountStorageKey } from './autoAccountStorage';
import { meaningfulSurveyFields, mergeStorageEntries, mergeSurveyData, normalizeTabTimes, storageTabTimes, TAB_TIMES_KEY } from './tabStateMerge';
import {
  createMysekaiStorageAdapter,
  getMysekaiSnapshotStats,
  mergeMysekaiSnapshots,
  MYSEKAI_DIRTY_KEY,
  normalizeMysekaiSnapshot,
} from './mysekaiChecklist';
import {
  readStorageItem,
  removeStorageItem,
  writeStorageItem,
} from './safeStorage';
import { uiText } from './uiText';

export const MANUAL_SAVE_STORAGE_KEY = 'prskCalcManualSavedSnapshotV2';

const EXTRA_MANUAL_STORAGE_KEYS = new Set([
  'savedFriendCode',
  'sekai-theme',
  'mysekai_ownedTamagotchi',
  'mysekai_hideDuplicateFurniture',
]);

const isRecord = (value) => (
  Boolean(value)
  && typeof value === 'object'
  && !Array.isArray(value)
);

export const isManualSaveStorageKey = (key) => (
  isAutoAccountStorageKey(key) || EXTRA_MANUAL_STORAGE_KEYS.has(key)
);

const normalizeManualEntries = (value) => {
  if (!isRecord(value)) return null;
  const entries = {};
  Object.keys(value).sort().forEach((key) => {
    if (isManualSaveStorageKey(key) && typeof value[key] === 'string') {
      entries[key] = value[key];
    }
  });
  return entries;
};

export const normalizeManualSaveSnapshot = (rawValue) => {
  const value = rawValue?.__wrapped === true ? rawValue.payload : rawValue;
  const data = isRecord(value?.data) ? value.data : {};
  const entries = normalizeManualEntries(value?.entries);
  const mysekai = isRecord(value?.mysekai)
    ? normalizeMysekaiSnapshot(value.mysekai)
    : null;

  return {
    schemaVersion: 2,
    data,
    entries,
    mysekai,
    tabUpdatedAt: normalizeTabTimes(value?.tabUpdatedAt),
  };
};

export const isManualSaveSnapshot = (value) => {
  if (!isRecord(value)) return false;
  if (value.schemaVersion !== 1 && value.schemaVersion !== 2) return false;
  if (!isRecord(value.data)) return false;
  if (value.entries !== undefined && value.entries !== null && !isRecord(value.entries)) {
    return false;
  }
  if (value.mysekai !== undefined && value.mysekai !== null && !isRecord(value.mysekai)) {
    return false;
  }
  return true;
};

export const readManualStorageEntries = () => {
  if (typeof window === 'undefined') return {};
  const entries = {};
  try {
    const storage = window.localStorage;
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (!key || !isManualSaveStorageKey(key)) continue;
      const value = storage.getItem(key);
      if (value !== null) entries[key] = value;
    }
  } catch {
    return {};
  }
  return normalizeManualEntries(entries) || {};
};

export const restoreManualStorageEntries = (rawEntries) => {
  if (typeof window === 'undefined') return;
  const entries = normalizeManualEntries(rawEntries);
  if (entries === null) return;

  let storage;
  try {
    storage = window.localStorage;
  } catch (error) {
    throw new Error(uiText(uiText('로컬 저장소에 접근할 수 없습니다.')), { cause: error });
  }

  const previousEntries = {};
  const existingKeys = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key && isManualSaveStorageKey(key)) existingKeys.push(key);
    if (key && isManualSaveStorageKey(key)) {
      const value = storage.getItem(key);
      if (value !== null) previousEntries[key] = value;
    }
  }

  try {
    // Write the replacement values first. If quota is exhausted, old keys have
    // not been deleted and the best-effort rollback below can restore changes.
    Object.entries(entries).forEach(([key, value]) => {
      storage.setItem(key, value);
    });
    existingKeys.forEach((key) => {
      if (!(key in entries)) storage.removeItem(key);
    });
  } catch (error) {
    try {
      const currentKeys = [];
      for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index);
        if (key && isManualSaveStorageKey(key)) currentKeys.push(key);
      }
      currentKeys.forEach((key) => {
        if (!(key in previousEntries)) storage.removeItem(key);
      });
      Object.entries(previousEntries).forEach(([key, value]) => {
        storage.setItem(key, value);
      });
    } catch {
      // Preserve the original storage error; rollback is only best effort when
      // the browser refuses all writes.
    }
    throw error;
  }
};

export const createManualSaveSnapshot = (data) => {
  const mysekaiStorage = createMysekaiStorageAdapter();
  return normalizeManualSaveSnapshot({
    schemaVersion: 2,
    data,
    entries: readManualStorageEntries(),
    tabUpdatedAt: (() => { try { return JSON.parse(readStorageItem(TAB_TIMES_KEY) || '{}'); } catch { return {}; } })(),
    mysekai: mysekaiStorage.read(),
  });
};

export const restoreManualSaveSnapshot = (rawSnapshot) => {
  const snapshot = normalizeManualSaveSnapshot(rawSnapshot);
  const previousEntries = readManualStorageEntries();
  const mysekaiStorage = createMysekaiStorageAdapter();
  const previousMysekai = mysekaiStorage.read();
  const previousMysekaiDirty = readStorageItem(MYSEKAI_DIRTY_KEY);
  const previousTabTimes = readStorageItem(TAB_TIMES_KEY);

  try {
    restoreManualStorageEntries(snapshot.entries);
    if (!writeStorageItem(TAB_TIMES_KEY, JSON.stringify(snapshot.tabUpdatedAt))) throw new Error(uiText(uiText('수정 시각을 저장하지 못했습니다.')));
    if (snapshot.mysekai && typeof window !== 'undefined') {
      if (!mysekaiStorage.write(snapshot.mysekai) || !writeStorageItem(MYSEKAI_DIRTY_KEY, '1')) {
        throw new Error(uiText(uiText('로컬 저장소에 불러온 데이터를 저장하지 못했습니다.')));
      }
    }
  } catch (error) {
    try {
      restoreManualStorageEntries(previousEntries);
      if (previousTabTimes === null) removeStorageItem(TAB_TIMES_KEY);
      else writeStorageItem(TAB_TIMES_KEY, previousTabTimes);
      mysekaiStorage.write(previousMysekai);
      if (previousMysekaiDirty === null) removeStorageItem(MYSEKAI_DIRTY_KEY);
      else writeStorageItem(MYSEKAI_DIRTY_KEY, previousMysekaiDirty);
    } catch {
      // The original failure is more useful than a best-effort rollback error.
    }
    throw error;
  }
  return snapshot.data;
};

export const mergeManualSaveSnapshots = (rawLocal, rawRemote, context = {}) => {
  const local = normalizeManualSaveSnapshot(rawLocal);
  const remote = normalizeManualSaveSnapshot(rawRemote);
  return normalizeManualSaveSnapshot({
    schemaVersion: 2,
    data: mergeSurveyData(local.data, remote.data, context),
    entries: local.entries === null && remote.entries === null
      ? null
      : mergeStorageEntries(local.entries || {}, remote.entries || {}, local.tabUpdatedAt, remote.tabUpdatedAt, context),
    tabUpdatedAt: storageTabTimes(local.tabUpdatedAt, remote.tabUpdatedAt, { ...remote.entries, ...local.entries }, context),
    mysekai: local.mysekai && remote.mysekai
      ? mergeMysekaiSnapshots(local.mysekai, remote.mysekai)
      : local.mysekai || remote.mysekai,
  });
};

export const getManualSaveSnapshotStats = (rawSnapshot) => {
  const snapshot = normalizeManualSaveSnapshot(rawSnapshot);
  const mysekaiStats = snapshot.mysekai
    ? getMysekaiSnapshotStats(snapshot.mysekai)
    : { total: 0 };
  return {
    surveyFields: meaningfulSurveyFields(snapshot.data).length,
    localEntries: Object.keys(snapshot.entries || {}).length,
    mysekaiItems: mysekaiStats.total,
    total: meaningfulSurveyFields(snapshot.data).length
      + Object.keys(snapshot.entries || {}).length
      + mysekaiStats.total,
  };
};
