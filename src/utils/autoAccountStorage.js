import { mergeStorageEntries, mergeTabTimes, storageTabTimes, TAB_TIMES_KEY } from './tabStateMerge';

export const AUTO_ACCOUNT_STORAGE_KEYS = new Set([
  'language',
  'amatsuyu_notify_settings',
  'roomSearchEngine',
  'showRecentHourlySpeed',
  // savedFriendCode is intentionally excluded: it has a separate, explicit
  // account-profile opt-in and must not create an automatic-sync conflict.
  'charRankInputs',
  'charRankResetAt',
  'charRankImported',
  'charRankAddInputs',
  'charRankSelectedId',
  'calcPreviewCharId',
  'supportDeckState',
  'prskCalcSurveyData',
  'prskEventShopSimulatorStateV1',
  'prskEventShopSimulatorPresetsV1',
  'prskEventShopSimulatorItemCountsV1',
]);

export const isAutoAccountStorageKey = (key) => (
  AUTO_ACCOUNT_STORAGE_KEYS.has(key) || key.startsWith('ebc_')
);

export const normalizeAutoAccountSnapshot = (value) => {
  const source = value && typeof value.entries === 'object' && !Array.isArray(value.entries)
    ? value.entries
    : {};
  const entries = {};
  Object.keys(source).sort().forEach((key) => {
    if (isAutoAccountStorageKey(key) && typeof source[key] === 'string') {
      entries[key] = source[key];
    }
  });
  let storedTimes = {};
  try { storedTimes = JSON.parse(source[TAB_TIMES_KEY] || '{}'); } catch { /* Older snapshots have no tab times. */ }
  const times = mergeTabTimes(storedTimes, value?.tabUpdatedAt);
  const tabUpdatedAt = Object.fromEntries(Object.keys(times).sort().map(tab => [tab, times[tab]]));
  return { schemaVersion: 1, entries, tabUpdatedAt };
};
export function mergeAutoAccountSnapshots(rawLocal, rawRemote, context = {}) {
  const local = normalizeAutoAccountSnapshot(rawLocal), remote = normalizeAutoAccountSnapshot(rawRemote);
  const entries = mergeStorageEntries(local.entries, remote.entries, local.tabUpdatedAt, remote.tabUpdatedAt, context);
  return normalizeAutoAccountSnapshot({ entries, tabUpdatedAt: storageTabTimes(local.tabUpdatedAt, remote.tabUpdatedAt, entries, context) });
}
