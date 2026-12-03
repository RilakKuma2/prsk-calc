import { CHALLENGE_PROFILE_FIELDS, createChallengeProfiles, mirrorActiveChallengePreset } from './challengeProfiles';

export const TAB_TIMES_KEY = 'prsk-calc-tab-updated-at-v1';
export const SURVEY_TAB_TIMES = '__tabUpdatedAt';
const record = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const controls = new Set(['schemaVersion', 'selectedCharacterId', 'currentPreset', 'activeDeck', 'activeDeckNum', 'activeResultView', 'isComparisonMode']);
const fields = {
  challenge: ['challengeProfiles', ...CHALLENGE_PROFILE_FIELDS],
  fire: ['autoTimeEnergy', 'autoTimeHours', 'autoTimeMinutes', 'currentNaturalFire', 'fireCurrentLevel', 'fireLiveRank', 'fireRemainingExp', 'firea', 'fires2', 'isLevelUpBonusEnabled', 'manualScore3', 'mySekaiScore', 'refreshEventRemainingHours', 'refreshEventRemainingMinutes', 'refreshGaugePercent', 'refreshPlaysPerHour', 'refreshSongId', 'refreshTargetGaugePercent', 'rounds1', 'score1', 'score2', 'score3', 'worldPass'],
  amatsuyu: ['amatsuyuCurrentLevel', 'amatsuyuCurrentPoints', 'amatsuyuTargetLevel', 'gachaSealCount', 'hasCurrentYearCard', 'pastCardsOwned'],
  scoreArt: ['allowNonMod5', 'currentEP', 'maxBonus', 'maxEnvyScore', 'maxPower', 'targetEP', 'zeroScoreOnly'],
  level: ['currentExp', 'currentLevel', 'fires', 'kizunaPresets', 'playerLevelCalculator', 'rank', 'targetLevel'],
  gacha: ['attemptCount', 'crystalCurrentPaid', 'crystalCurrentTotal', 'crystalGachaPlan', 'crystalPassPoints', 'crystalPassRenewalDate', 'crystalSettings', 'crystalUsePaidWhenLow', 'crystalWorldPassRenewalDate', 'pickupCount', 'pickupProb', 'pityCount'],
};
const fieldTabs = new Map(Object.entries(fields).flatMap(([tab, keys]) => keys.map(key => [key, tab])));
export const surveyTab = key => fieldTabs.get(key) || 'deck';
export const storageTab = key => key.startsWith('ebc_') ? 'deck' : key.startsWith('charRank') || key === 'calcPreviewCharId' ? 'rank'
  : key === 'supportDeckState' ? 'support' : key.startsWith('prskEventShop') ? 'fire' : 'settings';

export function normalizeTabTimes(value) {
  return Object.fromEntries(Object.entries(record(value) ? value : {}).filter(([, time]) => Number.isFinite(time) && time >= 0));
}
export function mergeTabTimes(...values) {
  const result = {};
  for (const value of values) for (const [tab, time] of Object.entries(normalizeTabTimes(value))) result[tab] = Math.max(result[tab] || 0, time);
  return result;
}
const time = value => Number.isFinite(Number(value)) ? Number(value) : Date.parse(value) || 0;
const tabTime = (times, tab, fallback) => Object.hasOwn(times, tab) ? times[tab] : time(fallback);
export const filled = value => record(value) ? Object.values(value).some(filled)
  : Array.isArray(value) ? value.some(filled) : value !== null && value !== undefined && (typeof value !== 'string' || value.trim() !== '');

// A tab's newer snapshot wins conflicts; empty leaves still borrow filled data.
export function mergeFilled(preferred, other) {
  if (record(preferred) && record(other)) return Object.fromEntries([...new Set([...Object.keys(other), ...Object.keys(preferred)])]
    .map(key => [key, mergeFilled(preferred[key], other[key])]));
  return filled(preferred) ? preferred : filled(other) ? other : preferred === undefined ? other : preferred;
}

// Ignore generated empty forms and selector changes when recording input time.
export function hasInputChange(previous, next) {
  if (record(next)) {
    const keys = new Set([...Object.keys(record(previous) ? previous : {}), ...Object.keys(next)]);
    return [...keys].some(key => !controls.has(key) && key !== SURVEY_TAB_TIMES
      && (Object.hasOwn(next, key) ? hasInputChange(previous?.[key], next[key]) : filled(previous[key])));
  }
  if (!filled(next) || (previous == null && (next === false || next === 0))) return false;
  return JSON.stringify(previous) !== JSON.stringify(next);
}

export function meaningfulSurveyFields(data = {}) {
  return Object.keys(data).filter(key => key !== SURVEY_TAB_TIMES && !controls.has(key) && filled(inputPayload(data[key])));
}
const tabData = (data, tab) => Object.fromEntries(Object.entries(data).filter(([key]) => key !== SURVEY_TAB_TIMES && surveyTab(key) === tab
  && !(tab === 'challenge' && record(data.challengeProfiles) && CHALLENGE_PROFILE_FIELDS.includes(key))));
const inputPayload = value => record(value) ? Object.fromEntries(Object.entries(value)
  .filter(([key]) => !controls.has(key) && !['pass', 'skillPush', 'skillDrop'].includes(key)).map(([key, child]) => [key, inputPayload(child)])) : value;
const tabFilled = (data, tab) => filled(inputPayload(tabData(data, tab)));

export function stampSurveyTabs(previous, next, now = Date.now()) {
  if (previous === next || !record(next)) return next;
  const times = mergeTabTimes(previous?.[SURVEY_TAB_TIMES], next[SURVEY_TAB_TIMES]);
  const tabs = new Set([...Object.keys(previous || {}), ...Object.keys(next)].filter(key => key !== SURVEY_TAB_TIMES && !controls.has(key)).map(surveyTab));
  for (const tab of tabs) if (hasInputChange(tabData(previous || {}, tab), tabData(next, tab))) times[tab] = Math.max(now, (times[tab] || 0) + 1);
  return Object.keys(times).length ? { ...next, [SURVEY_TAB_TIMES]: times } : next;
}

const withChallengeProfiles = data => record(data.challengeProfiles) || !CHALLENGE_PROFILE_FIELDS.some(key => filled(data[key]))
  ? data : { ...data, challengeProfiles: createChallengeProfiles(data) };

export function mergeSurveyData(local = {}, remote = {}, context = {}) {
  local = withChallengeProfiles(record(local) ? local : {});
  remote = withChallengeProfiles(record(remote) ? remote : {});
  const localTimes = normalizeTabTimes(local[SURVEY_TAB_TIMES]), remoteTimes = normalizeTabTimes(remote[SURVEY_TAB_TIMES]);
  const times = {}, result = {};
  const decisions = new Map();
  for (const key of new Set([...Object.keys(remote), ...Object.keys(local)])) {
    if (key === SURVEY_TAB_TIMES) continue;
    const tab = surveyTab(key), lt = tabTime(localTimes, tab, context.localUpdatedAt), rt = tabTime(remoteTimes, tab, context.remoteUpdatedAt);
    if (!decisions.has(tab)) {
      const localHas = tabFilled(local, tab), remoteHas = tabFilled(remote, tab);
      const localWins = localHas !== remoteHas ? localHas : lt > rt || (!lt && !rt);
      decisions.set(tab, localWins);
      const chosenTime = localHas !== remoteHas ? localWins ? lt : rt : Math.max(lt, rt);
      if (chosenTime) times[tab] = chosenTime;
    }
    const localWins = decisions.get(tab);
    result[key] = localWins ? mergeFilled(local[key], remote[key]) : mergeFilled(remote[key], local[key]);
  }
  if (Object.keys(times).length) result[SURVEY_TAB_TIMES] = times;
  return record(result.challengeProfiles) ? mirrorActiveChallengePreset(result, createChallengeProfiles(result)) : result;
}

const rankInputKeys = ['charRankInputs', 'charRankImported', 'charRankAddInputs'];
const rankResetKey = 'charRankResetAt';
const parseRecord = text => {
  try { const value = JSON.parse(text); return record(value) ? value : {}; } catch { return {}; }
};

function applyRankResets(entries, oppositeMarkers, rankTime) {
  const result = { ...entries };
  for (const key of rankInputKeys) {
    if (!entries[key]) continue;
    const values = parseRecord(entries[key]);
    for (const [id, marker] of Object.entries(oppositeMarkers)) {
      const resetAt = Math.max(marker?.all || 0, key === 'charRankAddInputs' ? marker?.added || 0 : 0);
      if (resetAt && resetAt >= rankTime && Object.hasOwn(values, id)) {
        delete values[id];
        result[key] = JSON.stringify(values);
      }
    }
  }
  return result;
}

export function mergeStorageEntries(local = {}, remote = {}, localTimes = {}, remoteTimes = {}, context = {}) {
  const localResets = parseRecord(local[rankResetKey]), remoteResets = parseRecord(remote[rankResetKey]);
  local = applyRankResets(local, remoteResets, tabTime(localTimes, 'rank', context.localUpdatedAt));
  remote = applyRankResets(remote, localResets, tabTime(remoteTimes, 'rank', context.remoteUpdatedAt));
  const entries = {};
  for (const key of new Set([...Object.keys(remote), ...Object.keys(local)])) {
    if (key === rankResetKey) {
      const ids = [...new Set([...Object.keys(localResets), ...Object.keys(remoteResets)])].sort();
      entries[key] = JSON.stringify(Object.fromEntries(ids.map(id => [id, mergeTabTimes(localResets[id], remoteResets[id])])));
      continue;
    }
    if (!(key in local)) { entries[key] = remote[key]; continue; }
    if (!(key in remote)) { entries[key] = local[key]; continue; }
    const tab = storageTab(key), lt = tabTime(localTimes, tab, context.localUpdatedAt), rt = tabTime(remoteTimes, tab, context.remoteUpdatedAt);
    const localWins = lt > rt || (!lt && !rt);
    let left = local[key], right = remote[key], json = false;
    try { left = JSON.parse(left); right = JSON.parse(right); json = true; } catch { /* Plain string settings remain plain strings. */ }
    const value = key === 'prskCalcSurveyData' && record(left) && record(right) ? mergeSurveyData(left, right, context)
      : localWins ? mergeFilled(left, right) : mergeFilled(right, left);
    entries[key] = json ? JSON.stringify(value) : value;
  }
  return entries;
}

export function storageTabTimes(localTimes, remoteTimes, entries, context = {}) {
  const times = mergeTabTimes(localTimes, remoteTimes);
  for (const key of Object.keys(entries)) {
    const tab = storageTab(key), latest = Math.max(tabTime(localTimes, tab, context.localUpdatedAt), tabTime(remoteTimes, tab, context.remoteUpdatedAt));
    if (latest) times[tab] = latest;
  }
  return times;
}
