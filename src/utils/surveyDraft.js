import { readJsonStorage, readStorageItem, writeJsonStorage, writeStorageItem } from './safeStorage';
import { normalizeManualSaveSnapshot } from './manualSaveSnapshot';
import { mergeSurveyData } from './tabStateMerge';

// Keep the live draft local; account autosave already has its own survey state.
export const SURVEY_DRAFT_KEY = 'prskCalcLocalSurveyDraftV1';
export const AUTO_SURVEY_DIRTY_KEY = 'prsk-calc-auto-survey-data:account-dirty';
const isRecord = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export const readSurveyDraft = () => readJsonStorage(SURVEY_DRAFT_KEY, null, isRecord)
  || readJsonStorage('prskCalcSurveyData', null, isRecord);

export function writeSurveyDraft(data) {
  if (JSON.stringify(readJsonStorage(SURVEY_DRAFT_KEY, null, isRecord)) === JSON.stringify(data)) return true;
  if (!writeJsonStorage(SURVEY_DRAFT_KEY, data)) return false;
  writeStorageItem(AUTO_SURVEY_DIRTY_KEY, '1');
  return true;
}

export function pendingSurveyDraft() {
  return readStorageItem(AUTO_SURVEY_DIRTY_KEY) === '1' ? readSurveyDraft() : null;
}

export function createSurveySnapshot(surveyData) {
  const { activeDeckNum, activeResultView, isComparisonMode, ...data } = surveyData;
  return normalizeManualSaveSnapshot({ schemaVersion: 1, data });
}

export function readAutoSurveySnapshot(key) {
  const snapshot = readJsonStorage(key, null) || { schemaVersion: 1, ownerUserId: null, data: {} };
  const draft = pendingSurveyDraft();
  return snapshot.ownerUserId && draft
    ? { ...snapshot, data: createSurveySnapshot(mergeSurveyData(draft, snapshot.data)).data }
    : snapshot;
}
