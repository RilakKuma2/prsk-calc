import { readJsonStorage, readStorageItem, removeStorageItem, writeJsonStorage, writeStorageItem } from './safeStorage';
import { normalizeManualSaveSnapshot } from './manualSaveSnapshot';
import { mergeSurveyData, mergeTabTimes, SURVEY_TAB_TIMES } from './tabStateMerge';

// Keep the live draft local; account autosave already has its own survey state.
export const SURVEY_DRAFT_KEY = 'prskCalcLocalSurveyDraftV1';
export const AUTO_SURVEY_DIRTY_KEY = 'prsk-calc-auto-survey-data:account-dirty';
const isRecord = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export function readSurveyDraftRecord() {
  const stored = readJsonStorage(SURVEY_DRAFT_KEY, null, isRecord)
    ?? readJsonStorage('prskCalcSurveyData', null, isRecord);
  if (!stored) return null;
  if (!Object.hasOwn(stored, 'ownerUserId')) return { ownerUserId: null, data: stored };
  return isRecord(stored.data) ? stored : null;
}

// Only replay changes since this tab's last accepted snapshot. Absence is a deletion.
export function rebaseSurveyDraft(latest, previous, next) {
  if (previous === next) return latest;
  const result = { ...latest };
  for (const key of new Set([...Object.keys(previous), ...Object.keys(next)])) {
    if (JSON.stringify(previous[key]) === JSON.stringify(next[key])) continue;
    if (key === SURVEY_TAB_TIMES) result[key] = mergeTabTimes(latest[key], next[key]);
    else if (Object.hasOwn(next, key)) result[key] = next[key];
    else delete result[key];
  }
  return result;
}

export function writeSurveyDraft(data, ownerUserId, previous, { claimFrom } = {}) {
  const stored = readSurveyDraftRecord();
  const sameOwner = stored?.ownerUserId === ownerUserId;
  if (stored && !sameOwner && stored.ownerUserId !== claimFrom) return null;
  const latest = sameOwner || (stored && stored.ownerUserId === null) ? stored.data : {};
  const merged = rebaseSurveyDraft(latest, previous, data);
  const snapshot = { ownerUserId, data: merged };
  if (readStorageItem(SURVEY_DRAFT_KEY) !== JSON.stringify(snapshot)) {
    if (!writeJsonStorage(SURVEY_DRAFT_KEY, snapshot)) return null;
    if (stored && !sameOwner && stored.ownerUserId !== null) removeStorageItem(AUTO_SURVEY_DIRTY_KEY);
    if (Object.keys(merged).length || sameOwner) writeStorageItem(AUTO_SURVEY_DIRTY_KEY, '1');
  }
  return merged;
}

export function pendingSurveyDraft(ownerUserId) {
  const stored = readSurveyDraftRecord();
  return stored?.ownerUserId === ownerUserId && readStorageItem(AUTO_SURVEY_DIRTY_KEY) === '1' ? stored.data : null;
}

export function createSurveySnapshot(surveyData) {
  const { activeDeckNum, activeResultView, isComparisonMode, ...data } = surveyData;
  return normalizeManualSaveSnapshot({ schemaVersion: 1, data });
}

export function readAutoSurveySnapshot(key, ownerUserId) {
  const stored = readJsonStorage(key, null);
  const snapshot = stored?.ownerUserId === ownerUserId && isRecord(stored?.data)
    ? stored : { schemaVersion: 1, ownerUserId, data: {} };
  const draft = ownerUserId && pendingSurveyDraft(ownerUserId);
  return draft ? { ...snapshot, data: createSurveySnapshot(mergeSurveyData(draft, snapshot.data)).data } : snapshot;
}
