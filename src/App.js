import React, { useState, useEffect, useCallback, useMemo, useRef, useLayoutEffect, Suspense, lazy } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import './App.css';
import Tabs from './components/Tabs';
import ScheduleCalendarHeader from './components/ScheduleCalendarHeader';
import CustomSelectDropdown from './components/common/CustomSelectDropdown';
import { ServerProvider, useServer } from './contexts/ServerContext';
import { LanguageProvider, useTranslation } from './contexts/LanguageContext';
import { ThemeProvider, useTheme } from './contexts/ThemeContext';
import LanguageSwitcher from './components/common/LanguageSwitcher';
import RecognitionStateSync from './components/recognition/RecognitionStateSync';
import { applyRecognizedChallengeProgress,applyMissingChallengeProgress } from './utils/recognitionImport';
import { AUTH_BASE_URL, STORAGE_BASE_URL, GOOGLE_CLIENT_ID, joinUrl } from './config/env';
import {
  AUTO_ACCOUNT_STORAGE_KEYS,
  isAutoAccountStorageKey,
  mergeAutoAccountSnapshots,
  normalizeAutoAccountSnapshot,
} from './utils/autoAccountStorage';
import {
  createManualSaveSnapshot,
  getManualSaveSnapshotStats,
  isManualSaveSnapshot,
  MANUAL_SAVE_STORAGE_KEY,
  mergeManualSaveSnapshots,
  normalizeManualSaveSnapshot,
  restoreManualSaveSnapshot,
} from './utils/manualSaveSnapshot';
import {
  AccountPanel,
  AccountStateConflictDialog,
  LoginProvider,
  useAuth,
  useAccountState,
  useUserStateApi,
  createJsonLocalStorageAdapter,
} from './login';
import {
  readJsonStorage,
  readStorageItem,
  readStorageEntries,
  removeStorageItem,
  writeJsonStorage,
  writeStorageItem,
} from './utils/safeStorage';
import { createSurveySnapshot, pendingSurveyDraft, readAutoSurveySnapshot, readSurveyDraftRecord, rebaseSurveyDraft, SURVEY_DRAFT_KEY, writeSurveyDraft } from './utils/surveyDraft';
import { setUnreleasedSongsVisible } from './utils/songAvailability';
import { meaningfulSurveyFields, mergeSurveyData, stampSurveyTabs, TAB_TIMES_KEY } from './utils/tabStateMerge';
import { writeStorageItem as writeAccountLocalItem, removeStorageItem as removeAccountLocalItem } from './login/safeStorage';

const AUTO_SURVEY_STORAGE_KEY = 'prskCalcAutoSurveyDataV1';
const AUTO_SAVE_PREFERENCE_STORAGE_KEY = 'prskCalcAutoSavePreferenceV1';

const normalizeSurveySnapshot = normalizeManualSaveSnapshot;

const autoLoadStorage = createJsonLocalStorageAdapter({
  key: 'autoLoad',
  fallback: true,
});

const createSurveyAccountStorage = (ownerUserId, legacyOwner) => ({
  keys: ['surveyData', MANUAL_SAVE_STORAGE_KEY],
  dirtyKey: 'prsk-calc-survey-data:account-dirty',
  read: () => {
    const savedSnapshot = readJsonStorage(MANUAL_SAVE_STORAGE_KEY, null);
    if (savedSnapshot) {
      const owner = Object.hasOwn(savedSnapshot, 'ownerUserId') ? savedSnapshot.ownerUserId : legacyOwner;
      if (owner !== ownerUserId) return normalizeSurveySnapshot({});
      return normalizeSurveySnapshot(savedSnapshot);
    }
    const data = legacyOwner === ownerUserId ? readJsonStorage('surveyData', {}) : {};
    return normalizeSurveySnapshot({ schemaVersion: 1, data });
  },
  write: (snapshot) => {
    const normalized = normalizeSurveySnapshot(snapshot);
    const previous = readStorageItem(MANUAL_SAVE_STORAGE_KEY);
    const stored = { ...normalized, ownerUserId };
    if (previous === JSON.stringify(stored) && readStorageItem('surveyData') === JSON.stringify(normalized.data)) return true;
    if (!writeJsonStorage(MANUAL_SAVE_STORAGE_KEY, stored)) return false;
    if (writeJsonStorage('surveyData', normalized.data)) return true;
    if (previous === null) removeStorageItem(MANUAL_SAVE_STORAGE_KEY);
    else writeStorageItem(MANUAL_SAVE_STORAGE_KEY, previous);
    return false;
  },
});

const createAutoSurveyAccountStorage = ownerUserId => ({
  keys: [AUTO_SURVEY_STORAGE_KEY],
  dirtyKey: 'prsk-calc-auto-survey-data:account-dirty',
  read: () => readAutoSurveySnapshot(AUTO_SURVEY_STORAGE_KEY, ownerUserId),
  write: (snapshot) => {
    writeJsonStorage(AUTO_SURVEY_STORAGE_KEY, snapshot);
  },
});

const autoSavePreferenceStorage = {
  keys: [AUTO_SAVE_PREFERENCE_STORAGE_KEY],
  dirtyKey: 'prsk-calc-auto-save-preference:account-dirty',
  read: () => {
    return readJsonStorage(AUTO_SAVE_PREFERENCE_STORAGE_KEY, null)
      || { schemaVersion: 1, ownerUserId: null, enabled: false };
  },
  write: (preference) => {
    writeJsonStorage(AUTO_SAVE_PREFERENCE_STORAGE_KEY, preference);
  },
};

const readLocalAutoSurveyData = (userId) => {
  if (!userId) return null;
  const preference = autoSavePreferenceStorage.read();
  const snapshot = readAutoSurveySnapshot(AUTO_SURVEY_STORAGE_KEY, userId);
  if (
    preference.ownerUserId !== userId
    || preference.enabled !== true
    || snapshot.ownerUserId !== userId
    || !snapshot.data
    || typeof snapshot.data !== 'object'
    || Array.isArray(snapshot.data)
    || Object.keys(snapshot.data).length === 0
  ) {
    return null;
  }
  return snapshot.data;
};

const autoAccountStorage = {
  keys: [...AUTO_ACCOUNT_STORAGE_KEYS, 'ebc_*'],
  dirtyKey: 'prsk-calc-auto-settings:account-dirty',
  read: () => {
    const entries = {};
    Object.entries(readStorageEntries()).forEach(([key, value]) => {
      if (isAutoAccountStorageKey(key)) entries[key] = value;
    });
    return normalizeAutoAccountSnapshot({ schemaVersion: 1, entries, tabUpdatedAt: readJsonStorage(TAB_TIMES_KEY, {}) });
  },
  write: (snapshot) => {
    const normalized = normalizeAutoAccountSnapshot(snapshot);
    const existingKeys = Object.keys(readStorageEntries()).filter(isAutoAccountStorageKey);
    existingKeys.forEach((key) => {
      if (!(key in normalized.entries)) removeAccountLocalItem(key);
    });
    Object.entries(normalized.entries).forEach(([key, value]) => {
      writeAccountLocalItem(key, value);
    });
    writeAccountLocalItem(TAB_TIMES_KEY, JSON.stringify(normalized.tabUpdatedAt));
  },
};

const reloadAfterAccountRestore = () => window.location.reload();

const unwrapAccountStatePayload = (value) => (
  value && typeof value === 'object' && value.__wrapped
    ? value.payload
    : value
);

const LevelTab = lazy(() => import('./components/LevelTab'));
const FireTab = lazy(() => import('./components/FireTab'));
const ChallengeTab = lazy(() => import('./components/ChallengeTab'));
const AmatsuyuTab = lazy(() => import('./components/AmatsuyuTab'));
const DeckTab = lazy(() => import('./components/DeckTab'));
const ScoreArtTab = lazy(() => import('./components/ScoreArtTab'));
const GachaTab = lazy(() => import('./components/GachaTab'));
const CharacterRankTab = lazy(() => import('./components/CharacterRankTab'));
const SupportDeckTab = lazy(() => import('./components/SupportDeckTab'));
const MysekaiTalksTab = lazy(() => import('./components/mysekaiTalks/MysekaiTalksTab'));
const AccountImportModal = lazy(() => import('./components/recognition/AccountImportModal'));
const AccountImportButton = lazy(() => import('./components/recognition/AccountImportButton'));

// Main tab to path mapping
const TAB_PATHS = {
  internal: '/skill',
  amatsuyu: '/amatsuyu',
  challenge: '/chall',
  deck: '/event',
  fire: '/eventrun',
  scoreArt: '/scoreart',
  level: '/level',
  gacha: '/gacha',
  rank: '/CR',
  support: '/support',
  talks: '/talks',
};

const PATH_TO_TAB = Object.entries(TAB_PATHS).reduce((acc, [tab, path]) => {
  acc[path] = tab;
  return acc;
}, {});

const ACCOUNT_UI_TEXT = {
  ko: {
    language: '언어',
    theme: '화면 테마',
    account: '계정',
    server: '서버 선택',
    serverJP: 'JP · 일본 서버',
    serverKR: 'KR · 한국 서버',
    languageSettingsAria: '언어 설정',
    themeSettingsAria: '화면 테마 설정',
    themeSystem: '시스템 설정',
    themeLight: '라이트',
    themeDark: '다크',
    accountButtonLoggedOut: '로그인 및 계정 설정',
    accountButtonTitleLoggedOut: '로그인하지 않음',
    accountButtonTitleLoggedIn: '로그인됨',
    savedDataTitle: '프로세카 계산기 저장 데이터',
    autoDataTitle: '프로세카 계산기 자동 저장 데이터',
    combinedDataTitle: '프로세카 계산기 동기화 알림',
    itemCount: (count) => `${count}개 항목`,
    mergeHintSaved: '같은 항목은 이 브라우저의 로컬 값이 우선합니다.',
    mergeHintAuto: '같은 설정은 이 브라우저의 값이 우선하며, 적용 후 화면을 한 번 새로고침합니다.',
    combinedMergeHint: '같은 항목 및 설정은 이 브라우저의 값이 우선하며, 적용 후 화면을 한 번 새로고침합니다.',
  },
  ja: {
    language: '言語',
    theme: '表示テーマ',
    account: 'アカウント',
    server: 'サーバー選択',
    serverJP: 'JP · 日本サーバー',
    serverKR: 'KR · 韓国サーバー',
    languageSettingsAria: '言語設定',
    themeSettingsAria: '表示テーマ設定',
    themeSystem: 'システム設定',
    themeLight: 'ライト',
    themeDark: 'ダーク',
    accountButtonLoggedOut: 'ログインとアカウント設定',
    accountButtonTitleLoggedOut: '未ログイン',
    accountButtonTitleLoggedIn: 'ログイン中',
    savedDataTitle: 'プロセカ計算機の保存データ',
    autoDataTitle: 'プロセカ計算機の自動保存データ',
    combinedDataTitle: 'プロセカ計算機の同期通知',
    itemCount: (count) => `${count}件`,
    mergeHintSaved: '同じ項目はこのブラウザのローカル値が優先されます。',
    mergeHintAuto: '同じ設定はこのブラウザの値が優先され、適用後に画面を一度再読み込みします。',
    combinedMergeHint: '同じ項目および設定はこのブラウザの値が優先され、適用後に画面を一度再読み込みします。',
  },
  en: {
    language: 'Language',
    theme: 'Theme',
    account: 'Account',
    server: 'Server',
    serverJP: 'JP · Japan',
    serverKR: 'KR · Korea',
    languageSettingsAria: 'Language settings',
    themeSettingsAria: 'Theme settings',
    themeSystem: 'System',
    themeLight: 'Light',
    themeDark: 'Dark',
    accountButtonLoggedOut: 'Sign in and account settings',
    accountButtonTitleLoggedOut: 'Signed out',
    accountButtonTitleLoggedIn: 'Signed in',
    savedDataTitle: 'Prsk Calc saved data',
    autoDataTitle: 'Prsk Calc auto-save data',
    combinedDataTitle: 'Prsk Calc Sync Notification',
    itemCount: (count) => `${count} items`,
    mergeHintSaved: 'For matching entries, this browser’s local value takes priority.',
    mergeHintAuto: 'For matching settings, this browser’s value takes priority and the page reloads once after applying.',
    combinedMergeHint: 'For matching entries and settings, this browser’s value takes priority and the page reloads once after applying.',
  },
};

const normalizeAccountLocale = (language) => (
  language === 'ja' ? 'ja' : language === 'en' ? 'en' : 'ko'
);

const getTabFromPathname = (path) => {
  // Check for exact match first
  if (PATH_TO_TAB[path]) {
    return { mainTab: PATH_TO_TAB[path], subPath: null };
  }
  // Check for sub-tab paths (e.g., /chall/score, /level/kizuna)
  for (const [mainPath, tabId] of Object.entries(PATH_TO_TAB)) {
    if (path.startsWith(mainPath + '/')) {
      const subPath = path.substring(mainPath.length + 1);
      return { mainTab: tabId, subPath };
    }
  }
  // Default to deck (Event Deck)
  return { mainTab: 'deck', subPath: null };
};

const TabFallback = () => (
  <div className="flex justify-center items-center h-64">
    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-500"></div>
  </div>
);

// 곡 목록을 동기 캐시(getSongOptionsSync)로 읽는 탭만 초기 곡 로딩을 기다린다.
const SONG_DATA_TABS = new Set(['deck', 'fire', 'challenge']);

const AppContent = () => {
  const { t, language, changeLanguage } = useTranslation();
  const { themePreference, setThemePreference } = useTheme();
  const { server, setServer } = useServer();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  // 탭이 곡 목록을 읽기 전에 반영해야 하므로 렌더 중에 설정한다(값이 같으면 무해).
  setUnreleasedSongsVisible(isAdmin);
  const { getUserState, needsLinkedAccountRestore, restoreLinkedAccountState } = useUserStateApi();
  const navigate = useNavigate();
  const location = useLocation();

  const [isLoading, setIsLoading] = useState(true);

  // Preload Data
  useEffect(() => {
    const preload = async () => {
      try {
        const dataLoader = await import('./utils/dataLoader');
        await dataLoader.getSongOptions();
      } catch (e) {
        console.error("Data preload failed", e);
      } finally {
        setIsLoading(false);
      }
    };
    preload();

    const urlParams = new URLSearchParams(window.location.search);
    const unbanToken = urlParams.get('unban_token');
    if (unbanToken) {
      urlParams.delete('unban_token');
      const cleanQuery = urlParams.toString();
      navigate({
        pathname: window.location.pathname,
        search: cleanQuery ? `?${cleanQuery}` : '',
        hash: window.location.hash,
      }, { replace: true });
      fetch(`${joinUrl(AUTH_BASE_URL, 'api/unban/verify')}?token=${encodeURIComponent(unbanToken)}`)
        .then(res => res.json())
        .then(data => {
          if (data.valid) {
            document.cookie = "__cf_banned=;path=/;max-age=0";
            document.cookie = "__cf_banned_v2=;path=/;max-age=0";
          }
        })
        .catch(() => { });
    }
  }, [navigate]);

  const routeTabInfo = useMemo(() => getTabFromPathname(location.pathname), [location.pathname]);
  const [currentTab, setCurrentTab] = useState(routeTabInfo.mainTab);
  const subPath = currentTab === routeTabInfo.mainTab ? routeTabInfo.subPath : null;

  // Keep tab state in sync with URL changes such as direct entry or browser back/forward.
  useEffect(() => {
    setCurrentTab(routeTabInfo.mainTab);
  }, [routeTabInfo.mainTab]);

  useEffect(() => {
    const handlePopState = () => {
      setCurrentTab(getTabFromPathname(window.location.pathname).mainTab);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Handle tab change - update URL
  const handleTabChange = useCallback((tabId) => {
    const path = TAB_PATHS[tabId] || '/event';
    setCurrentTab(tabId);
    if (location.pathname !== path) {
      navigate(path);
    }
  }, [location.pathname, navigate]);

  const autoLoadSync = useAccountState({
    namespace: 'prsk-calc-autoload-preference',
    storage: autoLoadStorage,
    normalize: (val) => typeof val === 'boolean' ? val : true,
    validate: (val) => typeof val === 'boolean',
    isEmpty: () => false,
    hasLocalOnly: () => false,
    isConflict: () => false,
    merge: (local, remote) => remote,
    enabled: Boolean(user),
    saveDelayMs: 0,
    logLabel: '자동 불러오기 설정',
  });
  const autoLoadEnabled = autoLoadSync.value;

  const ownerUserId = user?.id ?? null;
  const [initialDraft] = useState(() => readSurveyDraftRecord());
  const legacyOwner = initialDraft?.ownerUserId ?? ownerUserId;
  const surveyAccountStorage = useMemo(() => createSurveyAccountStorage(ownerUserId, legacyOwner), [ownerUserId, legacyOwner]);
  const autoSurveyAccountStorage = useMemo(() => createAutoSurveyAccountStorage(ownerUserId), [ownerUserId]);
  const canUseInitialDraft = initialDraft && (initialDraft.ownerUserId === ownerUserId || initialDraft.ownerUserId === null);
  const [draft, setDraft] = useState(() => {
    const base = canUseInitialDraft ? initialDraft.data : {};
    const automatic = readLocalAutoSurveyData(ownerUserId);
    const data = automatic ? mergeSurveyData(base, automatic) : canUseInitialDraft ? base
      : !initialDraft && autoLoadEnabled ? surveyAccountStorage.read().data : {};
    return { base, data };
  });
  const surveyData = draft.data;
  const setSurveyDataState = useCallback(action => setDraft(current => {
    const data = typeof action === 'function' ? action(current.data) : action;
    return data === current.data ? current : { ...current, data };
  }), []);
  const setSurveyData = useCallback(action => setSurveyDataState(previous => stampSurveyTabs(previous,
    typeof action === 'function' ? action(previous) : action)), [setSurveyDataState]);

  const acceptDraft = useCallback((latest, written) => setDraft(current => {
    const base = written ?? current.base;
    const data = rebaseSurveyDraft(latest, base, current.data);
    return { base: latest, data: JSON.stringify(data) === JSON.stringify(latest) ? latest : data };
  }), []);
  // Establish ownership before account hooks bootstrap or a child starts editing.
  useLayoutEffect(() => {
    const oldManual = readJsonStorage(MANUAL_SAVE_STORAGE_KEY, null);
    if (oldManual && !Object.hasOwn(oldManual, 'ownerUserId')) {
      writeJsonStorage(MANUAL_SAVE_STORAGE_KEY, { ...oldManual, ownerUserId: legacyOwner });
    } else if (!oldManual && readStorageItem('surveyData') !== null) {
      writeJsonStorage(MANUAL_SAVE_STORAGE_KEY, { ...normalizeSurveySnapshot({ data: readJsonStorage('surveyData', {}) }), ownerUserId: legacyOwner });
    }
    const stored = writeSurveyDraft(draft.data, ownerUserId, draft.base, { claimFrom: initialDraft?.ownerUserId });
    if (stored) acceptDraft(stored, draft.data);
  }, []); // AppContent is keyed by authenticated identity.
  useEffect(() => {
    const receive = event => {
      if (event.key !== SURVEY_DRAFT_KEY) return;
      const latest = readSurveyDraftRecord();
      if (latest?.ownerUserId === ownerUserId) acceptDraft(latest.data);
    };
    window.addEventListener('storage', receive);
    return () => window.removeEventListener('storage', receive);
  }, [ownerUserId, acceptDraft]);
  const committedDraft = useRef(draft);
  useLayoutEffect(() => { committedDraft.current = draft; }, [draft]);
  useLayoutEffect(() => {
    // The last edit can still be waiting for a Web Lock when login or navigation unmounts this session.
    const flush = () => {
      const { base, data } = committedDraft.current;
      if (base !== data) writeSurveyDraft(data, ownerUserId, base);
    };
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [ownerUserId]);
  useEffect(() => {
    if (draft.base === draft.data) return;
    let cancelled = false;
    const persist = () => {
      if (cancelled) return;
      const stored = writeSurveyDraft(draft.data, ownerUserId, draft.base);
      if (stored) acceptDraft(stored, draft.data);
    };
    if (navigator.locks?.request) navigator.locks.request(SURVEY_DRAFT_KEY, persist).catch(persist);
    else persist();
    return () => { cancelled = true; };
  }, [draft, ownerUserId, acceptDraft]);
  const [loadVersion, setLoadVersion] = useState(0);
  const normalizeOwnedAutoSavePreference = useCallback((value) => {
    const ownerUserId = user?.id || null;
    if (
      !ownerUserId
      || value?.ownerUserId !== ownerUserId
      || typeof value?.enabled !== 'boolean'
    ) {
      return { schemaVersion: 1, ownerUserId, enabled: false };
    }
    return {
      schemaVersion: 1,
      ownerUserId,
      enabled: value.enabled,
    };
  }, [user?.id]);
  const autoSavePreferenceSync = useAccountState({
    namespace: 'prsk-calc-auto-save-preference',
    storage: autoSavePreferenceStorage,
    normalize: normalizeOwnedAutoSavePreference,
    validate: (value) => (
      Boolean(value)
      && value.schemaVersion === 1
      && typeof value.ownerUserId === 'string'
      && typeof value.enabled === 'boolean'
    ),
    isEmpty: () => false,
    hasLocalOnly: () => false,
    isConflict: () => false,
    merge: (local) => local,
    enabled: Boolean(user),
    saveDelayMs: 0,
    logLabel: '프로세카 계산기 자동 저장 사용 설정',
  });
  const {
    value: autoSavePreference,
    setValue: setAutoSavePreference,
    status: autoSavePreferenceStatus,
  } = autoSavePreferenceSync;
  const autoSaveEnabled = Boolean(
    user
    && autoSavePreferenceStatus === 'ready'
    && autoSavePreference.ownerUserId === user.id
    && autoSavePreference.enabled
  );
  const localAutoSaveEnabled = Boolean(
    user
    && autoSavePreference.ownerUserId === user.id
    && autoSavePreference.enabled
  );
  const handleAutoSavePreferenceChange = useCallback((enabled) => {
    if (!user) return;
    setAutoSavePreference({
      schemaVersion: 1,
      ownerUserId: user.id,
      enabled,
    });
  }, [setAutoSavePreference, user]);

  useEffect(() => {
    if (
      !user
      || autoSavePreferenceStatus !== 'ready'
      || autoSaveEnabled
    ) return undefined;

    let cancelled = false;
    const restoreExistingAutoSettings = async () => {
      try {
        const remoteState = await getUserState('prsk-calc-auto-settings', user.id);
        if (cancelled) return;
        if (needsLinkedAccountRestore('prsk-calc-auto-settings', user.id)) {
          restoreLinkedAccountState(
            'prsk-calc-auto-settings', user.id, autoAccountStorage,
            remoteState ? normalizeAutoAccountSnapshot(unwrapAccountStatePayload(remoteState.data)) : undefined,
          );
          reloadAfterAccountRestore();
          return;
        }
        if (!remoteState) return;

        const remote = normalizeAutoAccountSnapshot(
          unwrapAccountStatePayload(remoteState.data),
        );
        if (Object.keys(remote.entries).length === 0) return;

        const local = autoAccountStorage.read(); // Both read and merge return canonical snapshots.
        const merged = mergeAutoAccountSnapshots(local, remote, { remoteUpdatedAt: remoteState.updatedAt });
        if (JSON.stringify(merged) === JSON.stringify(local)) return;

        autoAccountStorage.write(merged);
        if (Object.keys(local.entries).length === 0) {
          removeStorageItem(autoAccountStorage.dirtyKey);
        } else {
          writeStorageItem(autoAccountStorage.dirtyKey, '1');
        }
        reloadAfterAccountRestore();
      } catch (error) {
        if (!cancelled) {
          console.warn('프로세카 계산기 기존 자동 저장 설정 복원 실패:', error);
        }
      }
    };

    void restoreExistingAutoSettings();
    return () => {
      cancelled = true;
    };
  }, [
    autoSaveEnabled,
    autoSavePreferenceStatus,
    getUserState,
    needsLinkedAccountRestore,
    restoreLinkedAccountState,
    user,
  ]);

  const savedSurveySync = useAccountState({
    namespace: 'prsk-calc-survey-data',
    storage: surveyAccountStorage,
    normalize: normalizeSurveySnapshot,
    validate: isManualSaveSnapshot,
    isEmpty: (snapshot) => getManualSaveSnapshotStats(snapshot).total === 0,
    hasLocalOnly: (local, remote, dirty) => {
      if (!dirty) return false;
      return getManualSaveSnapshotStats(local).total > 0
        && JSON.stringify(local) !== JSON.stringify(remote);
    },
    isConflict: (local, remote, dirty) => {
      if (!dirty) return false;
      const localKeys = Object.keys(local.data);
      if (localKeys.length === 0) return false;
      const remoteKeys = Object.keys(remote.data);
      if (localKeys.length !== remoteKeys.length) return true;

      let diffCount = 0;
      for (const key of localKeys) {
        if (local.data[key] !== remote.data[key]) {
          diffCount++;
          if (diffCount >= 5) return true;
        }
      }
      return false;
    },
    merge: mergeManualSaveSnapshots,
    mergeBeforeSync: true,
    logLabel: '프로세카 계산기 저장 데이터',
  });
  const autoSettingsSync = useAccountState({
    namespace: 'prsk-calc-auto-settings',
    storage: autoAccountStorage,
    normalize: normalizeAutoAccountSnapshot,
    validate: (value) => (
      Boolean(value)
      && value.schemaVersion === 1
      && Boolean(value.entries)
      && typeof value.entries === 'object'
      && !Array.isArray(value.entries)
      && Object.values(value.entries).every((entry) => typeof entry === 'string')
    ),
    isEmpty: (snapshot) => Object.keys(snapshot.entries).length === 0,
    hasLocalOnly: (local, remote, dirty) => {
      if (!dirty) return false;
      return Object.entries(local.entries)
        .some(([key, value]) => remote.entries[key] !== value);
    },
    isConflict: (local, remote, dirty) => {
      if (!dirty) return false;
      let diffCount = 0;
      const allKeys = new Set([...Object.keys(local.entries), ...Object.keys(remote.entries)]);
      for (const key of allKeys) {
        if (local.entries[key] !== remote.entries[key]) {
          diffCount++;
          if (diffCount >= 5) return true;
        }
      }
      return false;
    },
    merge: mergeAutoAccountSnapshots,
    mergeBeforeSync: true,
    enabled: autoSaveEnabled,
    saveDelayMs: 1_000,
    localPollMs: autoSaveEnabled ? 1_000 : 0,
    flushOnHide: true,
    onExternalStateApplied: reloadAfterAccountRestore,
    logLabel: '프로세카 계산기 자동 저장 설정',
  });
  const setAutoSettingsValue = autoSettingsSync.setValue;
  const handleAutoStorageChange = useCallback((changedEntries) => {
    // Feed edits directly into the existing account snapshot, without waiting
    // for a storage poll or creating a second rank-specific save namespace.
    const snapshot = autoAccountStorage.read();
    setAutoSettingsValue(normalizeAutoAccountSnapshot({
      ...snapshot,
      entries: { ...snapshot.entries, ...changedEntries },
    }));
  }, [setAutoSettingsValue]);
  const normalizeOwnedAutoSurveySnapshot = useCallback((value) => {
    const ownerUserId = user?.id || null;
    if (
      !ownerUserId
      || value?.ownerUserId !== ownerUserId
      || typeof value?.data !== 'object'
      || Array.isArray(value.data)
    ) {
      return { schemaVersion: 1, ownerUserId, data: {} };
    }
    return {
      schemaVersion: 1,
      ownerUserId,
      data: value.data,
    };
  }, [user?.id]);
  const autoSurveySync = useAccountState({
    namespace: 'prsk-calc-auto-survey-data',
    storage: autoSurveyAccountStorage,
    normalize: normalizeOwnedAutoSurveySnapshot,
    validate: (value) => (
      Boolean(value)
      && value.schemaVersion === 1
      && typeof value.ownerUserId === 'string'
      && typeof value.data === 'object'
      && !Array.isArray(value.data)
    ),
    isEmpty: (snapshot) => meaningfulSurveyFields(snapshot.data).length === 0,
    hasLocalOnly: () => false,
    isConflict: () => false,
    merge: (local, remote, context) => ({ ...local, data: mergeSurveyData(local.data, remote.data, context) }),
    mergeBeforeSync: true,
    enabled: autoSaveEnabled,
    saveDelayMs: 15_000,
    logLabel: '프로세카 계산기 계산 데이터 자동 저장',
  });
  const {
    value: autoSurveyValue,
    setValue: setAutoSurveyValue,
    status: autoSurveyStatus,
  } = autoSurveySync;
  const [autoSurveyRestoredUserId, setAutoSurveyRestoredUserId] = useState(null);

  useEffect(() => {
    // A profile refresh temporarily changes sync status to loading. Keep the
    // restoration marker until auto-save is actually disabled or the user changes.
    if (!localAutoSaveEnabled) {
      setAutoSurveyRestoredUserId(null);
      return;
    }
    if (
      !autoSaveEnabled
      || !user
      || autoSurveyStatus !== 'ready'
      || autoSurveyRestoredUserId === user.id
    ) return;

    const restoredData = mergeSurveyData(pendingSurveyDraft(user.id) || {}, autoSurveyValue.ownerUserId === user.id ? autoSurveyValue.data : {});
    if (restoredData && Object.keys(restoredData).length > 0) {
      setDraft(current => ({ ...current, data: rebaseSurveyDraft(restoredData, current.base, current.data) }));
      setLoadVersion((version) => version + 1);
    }
    setAutoSurveyRestoredUserId(user.id);
  }, [
    autoSaveEnabled,
    localAutoSaveEnabled,
    autoSurveyRestoredUserId,
    autoSurveyStatus,
    autoSurveyValue,
    user,
  ]);

  useEffect(() => {
    if (
      !autoSaveEnabled
      || !user
      || autoSurveyRestoredUserId !== user.id
      || autoSurveyStatus === 'loading'
      || autoSurveyStatus === 'conflict'
    ) return;

    const surveySnap = createSurveySnapshot(surveyData);
    const snapshot = {
      schemaVersion: 1,
      ownerUserId: user.id,
      data: surveySnap.data,
    };
    if (JSON.stringify(snapshot) !== JSON.stringify(autoSurveyValue)) {
      setAutoSurveyValue(snapshot);
    }
  }, [
    autoSaveEnabled,
    autoSurveyRestoredUserId,
    autoSurveyStatus,
    autoSurveyValue,
    setAutoSurveyValue,
    surveyData,
    user,
  ]);
  const savedSurveyRef = useRef(savedSurveySync.value);
  savedSurveyRef.current = savedSurveySync.value;
  const accountMenuRef = useRef(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [accountImport, setAccountImport] = useState(null);
  const closeAccountImport = useCallback(() => setAccountImport(null), []);
  useEffect(() => {
    const open = event => { setAccountMenuOpen(false); setAccountImport(event.detail || {}); };
    window.addEventListener('open-account-import', open);
    return () => window.removeEventListener('open-account-import', open);
  }, []);

  useEffect(() => {
    const handlePointerDown = (event) => {
      if (event.target instanceof Element && event.target.closest('[data-auth-overlay="true"]')) {
        return;
      }
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target) && !event.target.closest?.('.calc-server-options')) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, []);

  // Info Bubble State
  const [showInfo, setShowInfo] = useState(false);
  const [isInfoLocked, setIsInfoLocked] = useState(false);
  const infoRef = useRef(null);

  // Close Info Bubble when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (isInfoLocked && infoRef.current && !infoRef.current.contains(event.target)) {
        setIsInfoLocked(false);
        setShowInfo(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isInfoLocked]);

  // Info Button Handlers
  const handleInfoEnter = () => {
    if (!isInfoLocked) setShowInfo(true);
  };

  const handleInfoLeave = () => {
    if (!isInfoLocked) setShowInfo(false);
  };

  const handleInfoClick = () => {
    if (isInfoLocked) {
      setIsInfoLocked(false);
      setShowInfo(false);
    } else {
      setIsInfoLocked(true);
      setShowInfo(true);
    }
  };

  const activeTabElement = useMemo(() => {
    switch (currentTab) {
      case 'level':
        return <LevelTab surveyData={surveyData} setSurveyData={setSurveyData} subPath={subPath} />;
      case 'fire':
        return <FireTab key={server} surveyData={surveyData} setSurveyData={setSurveyData} />;
      case 'challenge':
        return <ChallengeTab surveyData={surveyData} setSurveyData={setSurveyData} subPath={subPath} onAutoStorageChange={handleAutoStorageChange}/>;
      case 'amatsuyu':
        return <AmatsuyuTab surveyData={surveyData} setSurveyData={setSurveyData} />;
      case 'scoreArt':
        return <ScoreArtTab surveyData={surveyData} setSurveyData={setSurveyData} />;
      case 'gacha':
        return <GachaTab surveyData={surveyData} setSurveyData={setSurveyData} subPath={subPath} />;
      case 'rank':
        return <CharacterRankTab key={server} surveyData={surveyData} setSurveyData={setSurveyData} onAutoStorageChange={handleAutoStorageChange} />;
      case 'support':
        return <SupportDeckTab />;
      case 'talks':
        return <MysekaiTalksTab />;
      case 'deck':
      default:
        return <DeckTab key={server} surveyData={surveyData} setSurveyData={setSurveyData} subPath={subPath} />;
    }
  }, [currentTab, surveyData, setSurveyData, subPath, handleAutoStorageChange, server]);

  const [toast, setToast] = useState({ show: false, message: '', fadingOut: false });
  const timerRef1 = React.useRef(null);
  const timerRef2 = React.useRef(null);

  const showToastMessage = useCallback((notification) => {
    const { message, type = 'success', duration = 1500 } = typeof notification === 'string' ? { message: notification } : notification;
    if (timerRef1.current) clearTimeout(timerRef1.current);
    if (timerRef2.current) clearTimeout(timerRef2.current);

    setToast({ show: true, message, type, id: notification.id, fadingOut: false });
    if (duration === 0) return;

    timerRef1.current = setTimeout(() => {
      setToast(prev => ({ ...prev, fadingOut: true }));
    }, Math.max(0, duration - 500));

    timerRef2.current = setTimeout(() => {
      setToast({ show: false, message: '', fadingOut: false });
    }, duration);
  }, []);

  useEffect(() => {
    const handleShowToast = (e) => {
      if (e.detail) showToastMessage(e.detail);
    };
    window.addEventListener('show-toast', handleShowToast);
    const dismiss = event => setToast(current => current.id === event.detail ? { ...current, show: false } : current);
    window.addEventListener('dismiss-toast', dismiss);
    return () => {
      window.removeEventListener('show-toast', handleShowToast);
      window.removeEventListener('dismiss-toast', dismiss);
    };
  }, [showToastMessage]);

  useEffect(() => () => {
    if (timerRef1.current) clearTimeout(timerRef1.current);
    if (timerRef2.current) clearTimeout(timerRef2.current);
  }, []);

  const saveData = () => {
    const surveySnapshot = createSurveySnapshot(surveyData);
    const snapshot = createManualSaveSnapshot(surveySnapshot.data);
    if (!surveyAccountStorage.write(snapshot)) {
      showToastMessage({ type: 'error', message: t('app.toast.save_failed') });
      return;
    }
    savedSurveySync.setValue(snapshot);
    showToastMessage(t('app.toast.saved'));
  };

  const applySavedSnapshot = useCallback((rawSnapshot, showToast = true) => {
    const snapshot = normalizeSurveySnapshot(rawSnapshot);
    if (getManualSaveSnapshotStats(snapshot).total === 0) {
      if (showToast) showToastMessage(t('app.toast.no_data'));
      return false;
    }

    let restoredData;
    try {
      restoredData = restoreManualSaveSnapshot(snapshot);
      if (snapshot.mysekai) {
        window.dispatchEvent(new CustomEvent('mysekai-checklist-restored', { detail: snapshot.mysekai }));
      }
    } catch (error) {
      console.warn('저장 데이터 불러오기 실패:', error);
      if (showToast) showToastMessage(t('app.toast.load_failed'));
      return false;
    }
    const restoredTheme = snapshot.entries?.['sekai-theme'];
    if (['system', 'light', 'dark'].includes(restoredTheme)) {
      setThemePreference(restoredTheme);
    }
    const restoredLanguage = snapshot.entries?.language;
    if (
      ['ko', 'ja', 'en'].includes(restoredLanguage)
      && restoredLanguage !== language
    ) {
      changeLanguage(restoredLanguage);
    }

    setSurveyDataState(restoredData);
    setLoadVersion((version) => version + 1);
    if (showToast) showToastMessage(t('app.toast.loaded'));
    return true;
  }, [
    changeLanguage,
    language,
    setThemePreference,
    showToastMessage,
    t,
  ]);

  const loadData = useCallback(() => {
    applySavedSnapshot(savedSurveyRef.current);
  }, [applySavedSnapshot]);

  const toggleAutoLoad = (e) => {
    autoLoadSync.setValue(e.target.checked);
  };

  const hasAutoLoadedRef = useRef(false);
  useEffect(() => {
    if (hasAutoLoadedRef.current) return;
    if (savedSurveySync.status !== 'ready') return;
    if (autoLoadEnabled && !localAutoSaveEnabled && !autoSaveEnabled) {
      // Startup fills missing saved settings. Only explicit Load replaces the
      // current local entries with the exact manual snapshot.
      const currentDraft = readSurveyDraftRecord();
      const local = createManualSaveSnapshot(currentDraft?.ownerUserId === ownerUserId ? currentDraft.data : {});
      applySavedSnapshot(mergeManualSaveSnapshots(local, savedSurveySync.value));
    }
    hasAutoLoadedRef.current = true;
  }, [
    applySavedSnapshot,
    autoSaveEnabled,
    autoLoadEnabled,
    ownerUserId,
    localAutoSaveEnabled,
    savedSurveySync.status,
    savedSurveySync.value,
  ]);

  // Update page title and iOS app name based on language
  useEffect(() => {
    document.title = t('app.title');

    // Update iOS web app title
    const metaTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (metaTitle) {
      metaTitle.setAttribute('content', t('app.title'));
    }
  }, [t]);

  const languageOptions = [
    { code: 'ko', label: '한국어' },
    { code: 'ja', label: '日本語' },
    { code: 'en', label: 'English' },
  ];
  const accountText = ACCOUNT_UI_TEXT[normalizeAccountLocale(language)];
  const themeOptions = [
    { value: 'system', label: accountText.themeSystem },
    { value: 'light', label: accountText.themeLight },
    { value: 'dark', label: accountText.themeDark },
  ];

  return (
    <div className={`container relative min-h-screen ${currentTab === 'support' ? 'support-container' : ''}`}>
      <LanguageSwitcher />
      <div className="calc-account-menu" ref={accountMenuRef}>
        <button
          type="button"
          className={`calc-account-toggle ${user ? 'logged-in' : 'logged-out'} ${accountMenuOpen ? 'active' : ''}`}
          aria-label={user ? `${user.username} ${accountText.account}` : accountText.accountButtonLoggedOut}
          aria-expanded={accountMenuOpen}
          title={user ? `${user.username} · ${accountText.accountButtonTitleLoggedIn}` : accountText.accountButtonTitleLoggedOut}
          onClick={() => setAccountMenuOpen((open) => !open)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="8" r="4" />
            <path d="M4.5 21a7.5 7.5 0 0 1 15 0" />
          </svg>
          <div className="calc-account-lang-badge">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10"></circle>
              <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
              <path d="M2 12h20"></path>
            </svg>
            <span className="calc-account-lang-text">{language.toUpperCase()}</span>
          </div>
        </button>
        <span className="calc-account-sub-title">{t('app.title')}</span>
        {accountMenuOpen && (
          <div className="calc-account-popover">
            <div className="calc-account-title">{accountText.language}</div>
            <div className="calc-language-options" role="group" aria-label={accountText.languageSettingsAria}>
              {languageOptions.map(({ code, label }) => (
                <button
                  key={code}
                  type="button"
                  className={language === code ? 'active' : ''}
                  aria-pressed={language === code}
                  onClick={() => changeLanguage(code)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="calc-account-divider" />
            <div className="calc-account-title">{accountText.theme}</div>
            <div className="calc-theme-options" role="group" aria-label={accountText.themeSettingsAria}>
              {themeOptions.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  className={themePreference === value ? 'active' : ''}
                  aria-pressed={themePreference === value}
                  onClick={() => setThemePreference(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="calc-account-divider" />
            <div className="calc-account-title">{accountText.account}</div>
            <div className="calc-account-panel">
              <AccountPanel
                onLogout={() => setAccountMenuOpen(false)}
                autoSavePreference={user ? {
                  enabled: autoSaveEnabled,
                  disabled: autoSavePreferenceStatus !== 'ready',
                  onChange: handleAutoSavePreferenceChange,
                } : undefined}
                beforeActions={<Suspense fallback={null}><AccountImportButton kind={{ deck: 'card', support: 'card', rank: 'rankDetail', challenge: 'character', talks: 'talks' }[currentTab]} /></Suspense>}
              />
            </div>
            <div className="calc-account-divider" />
            <div className="calc-account-title">{accountText.server}</div>
            <CustomSelectDropdown
              value={server}
              options={[{ value: 'jp', label: accountText.serverJP }, { value: 'kr', label: accountText.serverKR }]}
              onChange={setServer}
              ariaLabel={accountText.server}
              className="calc-server-control"
              buttonClassName="calc-server-select"
              menuClassName="calc-server-options"
            />
          </div>
        )}
      </div>
      <ScheduleCalendarHeader key={server} />
      <RecognitionStateSync autoSaveEnabled={autoSaveEnabled} paused={Boolean(accountImport)} checklistActive={currentTab!=='talks'} onProgress={(value,fields,entries)=>{setSurveyData(previous=>applyMissingChallengeProgress(applyRecognizedChallengeProgress(previous,value,fields),value));if(Object.keys(entries).length)handleAutoStorageChange(entries);}}/>
      {accountImport && <Suspense fallback={null}><AccountImportModal preset={accountImport.preset} kind={accountImport.kind} surveyData={surveyData} onCharacterProgress={(value,fields,entries)=>{setSurveyData(previous=>applyRecognizedChallengeProgress(previous,value,fields));handleAutoStorageChange(entries);}} onClose={closeAccountImport} /></Suspense>}

      <Tabs currentTab={currentTab} setCurrentTab={handleTabChange} />
      {isLoading && SONG_DATA_TABS.has(currentTab) ? (
        <div className="flex justify-center items-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-500"></div>
        </div>
      ) : (
        <Suspense fallback={<TabFallback />}>
          <React.Fragment key={`${loadVersion}:${isAdmin}`}>
            {activeTabElement}
          </React.Fragment>
        </Suspense>
      )}

      {currentTab !== 'talks' && (
        <>
          <div className="button-container relative">
            <button className="calc-save-load-button px-6 py-2 bg-indigo-500 hover:bg-indigo-600 text-white font-bold rounded-lg shadow-md transition-all duration-200" onClick={saveData}>{t('app.save')}</button>
            <button className="calc-save-load-button px-6 py-2 bg-indigo-500 hover:bg-indigo-600 text-white font-bold rounded-lg shadow-md transition-all duration-200" onClick={loadData}>{t('app.load')}</button>
          </div>
          <div className="button-container">
            <label className="label">
              <input
                type="checkbox"
                id="auto-load-checkbox"
                onChange={toggleAutoLoad}
                checked={autoLoadEnabled}
              />
              {t('app.auto_load')}
            </label>
          </div>
        </>
      )}
      <div className="button-container">
        <button
          className="link-button"
          onClick={() => window.open(language === 'ko' ? 'https://chart.rilaksekai.com/' : 'https://sdvx.in/prsk.html', '_blank', 'noopener,noreferrer')}
        >
          {t('app.chart_link')}
        </button>
        <button
          className="link-button"
          onClick={() => {
            if (user && user.canAccessModeling) {
              window.open('https://rilakbest.com', '_blank', 'noopener,noreferrer');
            } else {
              window.open('https://docs.google.com/spreadsheets/d/1YXidERD1mm3LPxvqU7ZLfXZz4AyFzsJ0Id9kcWMXsGg/edit?usp=sharing', '_blank', 'noopener,noreferrer');
            }
          }}
        >
          {t('app.summary_button')}
        </button>
      </div>


      {/* Info Button - Positioned in Bottom Right of Container */}
      <div className="absolute bottom-6 right-6 z-50" ref={infoRef}>
        <div className="relative">
          <button
            className={`p-2 rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 ${isInfoLocked ? 'bg-gray-100 text-gray-800' : 'text-gray-400 hover:bg-gray-100 hover:text-gray-600'}`}
            onMouseEnter={handleInfoEnter}
            onMouseLeave={handleInfoLeave}
            onClick={handleInfoClick}
            aria-label="Copyright Info"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="12" y1="16" x2="12" y2="12"></line>
              <line x1="12" y1="8" x2="12.01" y2="8"></line>
            </svg>
          </button>

          {/* Info Tooltip (Opens Upwards) */}
          {showInfo && (
            <div className="absolute bottom-full mb-2 right-0 w-72 bg-white/95 backdrop-blur-sm p-4 rounded-xl shadow-xl border border-gray-100 text-sm text-gray-600 leading-relaxed z-[60] animate-fade-in text-left flex flex-col gap-3">
              {/* Contact Info */}
              <div className="flex items-center gap-2 text-gray-800 font-medium">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-indigo-500" viewBox="0 0 20 20" fill="currentColor">
                  <path d="M2.003 5.884L10 9.882l7.997-3.998A2 2 0 0016 4H4a2 2 0 00-1.997 1.884z" />
                  <path d="M18 8.118l-8 4-8-4V14a2 2 0 002 2h12a2 2 0 002-2V8.118z" />
                </svg>
                <a href="mailto:rilak@rilaksekai.com" className="hover:text-indigo-600 transition-colors">rilak@rilaksekai.com</a>
              </div>

              {/* Reference Links */}
              <div className="space-y-1">
                <span className="text-xs font-bold text-gray-800 block mb-1.5 px-1">{t('app.references') || '참고'}</span>

                <a href="https://sekai.best/" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 p-1.5 -mx-1 rounded-lg hover:bg-gray-50 text-gray-600 hover:text-indigo-600 transition-colors group">
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-gray-400 group-hover:text-indigo-500">
                    <circle cx="12" cy="12" r="10"></circle>
                    <line x1="2" y1="12" x2="22" y2="12"></line>
                    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
                  </svg>
                  <span className="text-xs font-medium border-b border-transparent group-hover:border-indigo-600">sekai.best</span>
                </a>

                <a href="https://github.com/Jiiku831/Jiiku831.github.io/tree/main" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 p-1.5 -mx-1 rounded-lg hover:bg-gray-50 text-gray-600 hover:text-indigo-600 transition-colors group">
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="text-gray-400 group-hover:text-indigo-500">
                    <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
                  </svg>
                  <span className="text-xs font-medium border-b border-transparent group-hover:border-indigo-600 truncate">Jiiku831/Jiiku831.github.io</span>
                </a>

                <a href="https://github.com/xfl03/sekai-calculator" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 p-1.5 -mx-1 rounded-lg hover:bg-gray-50 text-gray-600 hover:text-indigo-600 transition-colors group">
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="text-gray-400 group-hover:text-indigo-500">
                    <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
                  </svg>
                  <span className="text-xs font-medium border-b border-transparent group-hover:border-indigo-600 truncate">xfl03/sekai-calculator</span>
                </a>
              </div>

              {/* Source Code Link */}
              <div className="space-y-1">
                <span className="text-xs font-bold text-gray-800 block mb-1.5 px-1">{t('app.source_code') || '소스 코드'}</span>
                <a href="https://github.com/RilakKuma2/prsk-calc" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 p-1.5 -mx-1 rounded-lg hover:bg-gray-50 text-gray-600 hover:text-indigo-600 transition-colors group">
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="text-gray-400 group-hover:text-indigo-500">
                    <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
                  </svg>
                  <span className="text-xs font-medium border-b border-transparent group-hover:border-indigo-600 truncate">RilakKuma2/prsk-calc</span>
                </a>
              </div>

              {/* Separator */}
              <div className="border-t border-gray-100"></div>

              {/* Disclaimer */}
              <div className="text-[10px] text-gray-400 text-justify leading-snug">
                {t('app.copyright') || "이 웹사이트는 자료를 소유하지 않습니다. 모든 권리는 Sega, Colorful Palette, Crypton을 포함한 자료들의 정당한 소유자에게 있습니다."}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Toast Notification */}
      {toast.show && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-8 left-1/2 transform -translate-x-1/2 ${toast.type === 'error' ? 'bg-red-600 border-red-500' : 'bg-gray-800 border-gray-700'} text-white px-6 py-3 rounded-full shadow-lg border flex items-center gap-2 max-w-[calc(100vw-2rem)] w-max text-sm whitespace-normal ${toast.fadingOut ? 'animate-fade-out' : 'animate-toast-fade-in-up'}`}
          style={{ zIndex: 99999 }}
        >
          <span aria-hidden="true" className={toast.type === 'loading' ? 'animate-spin shrink-0' : toast.type === 'error' ? 'text-white shrink-0' : 'text-green-400 shrink-0'}>{toast.type === 'loading' ? '◌' : toast.type === 'error' ? '!' : '✓'}</span>
          {toast.message}
        </div>
      )}
      <AccountStateConflictDialog
        open={Boolean(savedSurveySync.conflict || autoSettingsSync.conflict)}
        title={
          savedSurveySync.conflict && autoSettingsSync.conflict ? accountText.combinedDataTitle :
            savedSurveySync.conflict ? accountText.savedDataTitle :
              accountText.autoDataTitle
        }
        localSummary={
          savedSurveySync.conflict && autoSettingsSync.conflict ? `${accountText.itemCount(getManualSaveSnapshotStats(savedSurveySync.conflict.local).total)} + Setting ${Object.keys(autoSettingsSync.conflict.local.entries || {}).length}` :
            savedSurveySync.conflict ? accountText.itemCount(getManualSaveSnapshotStats(savedSurveySync.conflict.local).total) :
              accountText.itemCount(Object.keys(autoSettingsSync.conflict?.local.entries || {}).length)
        }
        remoteSummary={
          savedSurveySync.conflict && autoSettingsSync.conflict ? `${accountText.itemCount(getManualSaveSnapshotStats(savedSurveySync.conflict.remote).total)} + Setting ${Object.keys(autoSettingsSync.conflict.remote.entries || {}).length}` :
            savedSurveySync.conflict ? accountText.itemCount(getManualSaveSnapshotStats(savedSurveySync.conflict.remote).total) :
              accountText.itemCount(Object.keys(autoSettingsSync.conflict?.remote.entries || {}).length)
        }
        busy={savedSurveySync.status === 'saving' || autoSettingsSync.status === 'saving'}
        mergeHint={
          savedSurveySync.conflict && autoSettingsSync.conflict ? accountText.combinedMergeHint :
            savedSurveySync.conflict ? accountText.mergeHintSaved :
              accountText.mergeHintAuto
        }
        onChoose={async (choice) => {
          if (savedSurveySync.conflict) await savedSurveySync.resolveConflict(choice);
          if (autoSettingsSync.conflict) await autoSettingsSync.resolveConflict(choice);
        }}
      />
    </div>
  );
}

function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <ServerProvider><LoginScopedApp /></ServerProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}

function AccountSession() {
  const { user } = useAuth();
  return <AppContent key={user ? `account:${user.id}` : 'guest'} />;
}

function LoginScopedApp() {
  const { language } = useTranslation();

  return (
    <LoginProvider
      authBaseUrl={AUTH_BASE_URL}
      storageBaseUrl={STORAGE_BASE_URL}
      googleClientId={GOOGLE_CLIENT_ID}
      cacheKey="sekai-auth-cache-v2"
      locale={language}
      showInviteCode={language === 'ko'}
    >
      <AccountSession />
    </LoginProvider>
  );
}

export default App;
