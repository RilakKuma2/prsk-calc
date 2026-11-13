import { readStorageItem, writeStorageItem as writeLocalItem, removeStorageItem as removeLocalItem } from '../login/safeStorage';
import { isAutoAccountStorageKey } from './autoAccountStorage';
import { hasInputChange, storageTab, TAB_TIMES_KEY } from './tabStateMerge';

export * from '../login/safeStorage';

// Record local edits before a refresh; the account poll can run a second later.
const markAccountEdit = (key, previous, next) => {
  if (!isAutoAccountStorageKey(key)) return;
  writeLocalItem('prsk-calc-auto-settings:account-dirty', '1');
  if (['charRankSelectedId', 'calcPreviewCharId'].includes(key) || /^ebc_(active_|last_)/.test(key)) return;
  let before = previous, after = next;
  try { before = JSON.parse(previous); after = JSON.parse(next); } catch { /* Plain text settings. */ }
  if (!hasInputChange(before, after)) return;
  let times = {};
  try { times = JSON.parse(readStorageItem(TAB_TIMES_KEY) || '{}'); } catch { /* Replace invalid metadata only. */ }
  const tab = storageTab(key);
  writeLocalItem(TAB_TIMES_KEY, JSON.stringify({ ...times, [tab]: Math.max(Date.now(), (Number(times[tab]) || 0) + 1) }));
};

export const writeStorageItem = (key, value) => {
  const previous = readStorageItem(key);
  const changed = previous !== String(value);
  const saved = writeLocalItem(key, value);
  if (saved && changed) markAccountEdit(key, previous, String(value));
  return saved;
};

export const writeJsonStorage = (key, value) => writeStorageItem(key, JSON.stringify(value));

export const removeStorageItem = key => {
  const changed = readStorageItem(key) !== null;
  const removed = removeLocalItem(key);
  if (removed && changed && isAutoAccountStorageKey(key)) writeLocalItem('prsk-calc-auto-settings:account-dirty', '1');
  return removed;
};
